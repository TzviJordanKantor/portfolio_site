/* ─────────────────────────────────────────────────────────────────────────
   POST /api/bot-signup

   browser → here → Google Apps Script → the "KantorBot launch signups" Sheet
                                       → notification to the owner

   WHY APPS SCRIPT, and not the Google APIs directly.

   The portfolio has no backend today: no database, no secrets, no server
   dependencies, and no paid services. Writing to a Sheet with googleapis
   would mean a service-account key in the environment, a new npm dependency,
   and a second mechanism for the owner email, because a service account on a
   personal Gmail cannot send mail without domain-wide delegation.

   An Apps Script web app collapses all of that. It runs as the Sheet's owner,
   so it can both append the row and send the notification with MailApp, and
   it costs nothing. This route holds the only secret: the endpoint URL and a
   shared token, neither of which is ever sent to the browser.

   Deployment steps for the script live in docs/bot-signup-pipeline.md. Until
   the two environment variables below are set, this route returns 503 and the
   page shows a real failure. It never reports a save that did not happen.
   ───────────────────────────────────────────────────────────────────────── */

/* Two bounded 12s attempts, so the worst case is ~24s. The platform default
   cuts a function off at 10s, which would abort a call that was going to
   succeed and, worse, abort it AFTER the row had already been written. */
export const maxDuration = 30;

const ENDPOINT = process.env.KB_SIGNUP_ENDPOINT;
const TOKEN = process.env.KB_SIGNUP_TOKEN;

/* Matches the client's check. The client's exists to save a round trip; this
   one is the one that counts, because the client's can be skipped entirely. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const MAX_EMAIL_LENGTH = 254; // RFC 5321 limit on a forward path.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 5;

/* A deliberately small in-process limiter. On serverless this is per-instance,
   so it is a speed bump for a naive script rather than a real control: it
   costs nothing and stops the obvious case. The durable protection is on the
   Apps Script side, which deduplicates by address. If this page ever draws
   real abuse, the answer is an edge rate limit, not a bigger Map. */
const hits = new Map<string, number[]>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);

  // Keep the map from growing without bound on a long-lived instance.
  if (hits.size > 500) {
    for (const [k, times] of hits) {
      if (times.every((t) => now - t >= RATE_LIMIT_WINDOW_MS)) hits.delete(k);
    }
  }
  return recent.length > RATE_LIMIT_MAX;
}

function fail(error: string, status: number) {
  return Response.json({ ok: false, error }, { status });
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return fail("That didn't save. Try again in a moment.", 400);
  }

  const body = (payload ?? {}) as Record<string, unknown>;

  /* Honeypot. A filled "company" field means a script, not a person. Answer
     200 so the bot learns nothing from the response, and write nothing. */
  if (typeof body.company === "string" && body.company.trim() !== "") {
    return Response.json({ ok: true });
  }

  const raw = typeof body.email === "string" ? body.email : "";
  const email = raw.trim().toLowerCase();

  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL.test(email)) {
    return fail("Enter a full email address", 400);
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  if (isRateLimited(ip)) {
    return fail("Too many tries. Give it a minute, then try again.", 429);
  }

  /* Not configured yet. This is the honest state during local development and
     it must stay honest: the visitor is told it did not save, because it did
     not. Do NOT replace this with a 200. */
  if (!ENDPOINT || !TOKEN) {
    console.warn(
      "[bot-signup] KB_SIGNUP_ENDPOINT / KB_SIGNUP_TOKEN are unset. " +
        "The signup pipeline is not connected, so nothing was stored. " +
        "See docs/bot-signup-pipeline.md.",
    );
    return fail("Launch updates aren't switched on yet. Try again shortly.", 503);
  }

  const source = typeof body.source === "string" ? body.source.slice(0, 120) : "/bot";

  const stored = await store({ token: TOKEN, email, source });
  if (!stored) return fail("That didn't save. Try again in a moment.", 502);

  return Response.json({ ok: true });
}

/* ─── Talking to Apps Script ───────────────────────────────────────────────

   MEASURED BEHAVIOUR, 2026-09-14, 20 calls from this machine.

   A POST to /exec answers 302 with a single-use
   script.googleusercontent.com URL that carries the result. End to end that
   round trip took a median of ~4s, but the spread is enormous: the fastest
   was 2.1s and the slowest 26.8s. Nothing about the request predicts which
   you get. A User-Agent header was suspected and ruled out by an alternating
   trial: 10 of 10 succeeded with one and 10 of 10 without, and the 26.8s
   outlier was a call that HAD one.

   So the upstream is not broken, it is slow and erratic, and the old 8s
   timeout was simply shorter than the upstream's tail. That produced the
   worst possible failure: `doPost` had already appended the row and sent the
   notification, then our fetch aborted, and the visitor was told "that
   didn't save" about an address that was saved. Verified in the Sheet.

   THE RETRY IS SAFE, AND IT IS WHAT MAKES THIS CORRECT.

   The script deduplicates by address. If attempt one wrote the row and we
   never saw the answer, attempt two returns {ok:true,duplicate:true}, which
   is positive confirmation that the address IS stored. If attempt one never
   landed, attempt two stores it. Either way the answer we give the visitor
   is true. Two bounded attempts also cap the wait below `maxDuration`,
   which one long timeout could not do as safely.
   ────────────────────────────────────────────────────────────────────────── */

const ATTEMPT_TIMEOUT_MS = 12_000;
const ATTEMPTS = 2;

type SignupPayload = { token: string; email: string; source: string };

async function store(payload: SignupPayload): Promise<boolean> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const outcome = await attemptStore(payload, attempt);

    // A definite answer either way. Never retry a refusal: a bad token or a
    // rejected address is not going to become valid on a second try.
    if (outcome !== "retry") return outcome === "stored";
  }
  return false;
}

type Outcome = "stored" | "refused" | "retry";

async function attemptStore(payload: SignupPayload, attempt: number): Promise<Outcome> {
  let raw: string;
  let status: number;

  try {
    const upstream = await fetch(ENDPOINT as string, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Identifies this caller in the script's execution log. Not a fix
        // for anything: see the measurement note above.
        "User-Agent": "kantor.work-signup/1.0 (+https://www.kantor.work/bot)",
      },
      body: JSON.stringify({ ...payload, timestamp: new Date().toISOString() }),
      signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
      cache: "no-store",
    });
    status = upstream.status;
    raw = await upstream.text();
  } catch (err) {
    // Timeout, DNS, a dropped connection. The row may or may not have been
    // written, which is exactly the case the retry exists to resolve.
    console.error(`[bot-signup] attempt ${attempt} did not complete:`, err);
    return "retry";
  }

  if (status < 200 || status >= 300) {
    console.error(`[bot-signup] attempt ${attempt} rejected:`, status, raw.slice(0, 400));
    return "retry";
  }

  /* An HTTP 200 from Apps Script does NOT mean the row was written. Apps
     Script answers 200 with an HTML error page when the deployed version has
     no doPost, and our own script answers 200 with
     {ok:false,"error":"unauthorized"} on a bad token. Trusting the status
     alone would show a success state for a signup that was never stored,
     which is the one thing this page must never do. Parse the body, and
     treat anything that is not an explicit {ok:true} as a failure. */
  let parsed: { ok?: unknown; error?: unknown };
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.error(
      `[bot-signup] attempt ${attempt} returned ${status} but not JSON. Either ` +
        "the redirect target failed, or the deployed Apps Script version has no " +
        "doPost, or KB_SIGNUP_ENDPOINT points at the wrong deployment. First " +
        "400 chars:",
      raw.slice(0, 400),
    );
    return "retry";
  }

  if (parsed.ok === true) return "stored";

  /* An explicit refusal from our own script: a bad token, or an address it
     would not accept. Retrying cannot change the answer, and the visitor
     needs the failure now rather than after a second 12s wait. */
  console.error(`[bot-signup] attempt ${attempt} declined:`, parsed.error ?? parsed);
  return "refused";
}
