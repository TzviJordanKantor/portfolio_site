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

  try {
    const upstream = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: TOKEN,
        email,
        source,
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });

    if (!upstream.ok) {
      // Log the detail server-side; show the visitor something they can act on.
      console.error("[bot-signup] upstream rejected:", upstream.status, await upstream.text());
      return fail("That didn't save. Try again in a moment.", 502);
    }

    return Response.json({ ok: true });
  } catch (err) {
    console.error("[bot-signup] upstream unreachable:", err);
    return fail("That didn't save. Try again in a moment.", 502);
  }
}
