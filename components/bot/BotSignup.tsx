"use client";

/* ─────────────────────────────────────────────────────────────────────────
   Launch-updates signup.

   Three states in one place: a resting CTA, the revealed field, and the
   confirmation. The field opens underneath the button rather than in a modal,
   so the visitor never leaves the scene.

   TRUTHFULNESS RULE (brief §34): this component shows success only when the
   server says the address was actually stored. It has no optimistic path and
   no local-only "thanks" state. If the backend is not configured, the route
   handler says so and the visitor sees an honest failure, not a fake
   confirmation.
   ───────────────────────────────────────────────────────────────────────── */

import { useState, useRef, useEffect, useId } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";

type Phase = "resting" | "open" | "sending" | "done";

/* Deliberately permissive. The server does the real validation; this only
   catches the obvious typo before a round trip, and a client-side regex that
   tries to be clever rejects valid addresses. */
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function BotSignup() {
  const [phase, setPhase] = useState<Phase>("resting");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const errorId = useId();

  // Focus the field the moment it appears, so the CTA click flows straight
  // into typing. Only on the transition into "open": re-focusing on every
  // render would steal the caret back mid-edit.
  //
  // Revealing the field makes the page taller than the viewport, and the
  // field opens below the old fold. Focus alone does not reliably scroll it
  // back, because the scroll container is `.bot-root` rather than the
  // document, so bring it in explicitly. `block: "end"` keeps the mark in
  // frame instead of jumping past it.
  useEffect(() => {
    if (phase !== "open") return;
    const input = inputRef.current;
    if (!input) return;

    input.focus({ preventScroll: true });

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    /* Scroll the whole action group, not the panel alone. The case-study
       link sits below the panel, and bringing only the panel to the bottom
       edge pushed that link off-screen at the exact moment the page is
       asking the visitor to commit to something. */
    (input.closest(".bot-actions") ?? input.closest(".bot-panel"))?.scrollIntoView({
      block: "end",
      behavior: reduce ? "auto" : "smooth",
    });
  }, [phase]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = email.trim();

    if (!LOOKS_LIKE_EMAIL.test(value)) {
      // No period: this names the gap rather than making a statement.
      setError("Enter a full email address");
      inputRef.current?.focus();
      return;
    }

    const form = e.currentTarget;
    const honeypot = (form.elements.namedItem("company") as HTMLInputElement)?.value;

    setError(null);
    setPhase("sending");

    try {
      const res = await fetch("/api/bot-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value, company: honeypot, source: "/bot" }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(
          typeof body.error === "string"
            ? body.error
            : "That didn't save. Try again in a moment.",
        );
        setPhase("open");
        return;
      }

      setPhase("done");
    } catch {
      // Offline, DNS, a dropped connection. The address is still in the box,
      // so "try again" is a real instruction and not a dead end.
      setError("That didn't save. Check your connection, then try again.");
      setPhase("open");
    }
  }

  return (
    <div className="bot-signup">
      {/* No AnimatePresence, and that is deliberate.

          An earlier version wrapped these three states in
          `<AnimatePresence mode="wait">`, which holds the next state back
          until the previous one's EXIT animation finishes. That makes
          mounting the email field depend on an animation completing, and
          animations run on rAF: in a background tab, or any time the browser
          throttles rendering, the exit never finishes and the field never
          appears. Testing caught exactly that — the form failed to mount for
          9+ seconds with the pane hidden.

          Gating the page's primary action on a decorative fade is a bad
          trade. The outgoing state now unmounts immediately and only the
          INCOMING state animates, which looks the same to a visitor and
          cannot deadlock. */}

      {phase === "resting" && (
        <button
          type="button"
          className="bot-cta"
          onClick={() => setPhase("open")}
          aria-expanded={false}
        >
          Get launch updates
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}

      {(phase === "open" || phase === "sending") && (
        <motion.form
          onSubmit={onSubmit}
          className="bot-panel"
          initial={{ opacity: 0, y: -8, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          noValidate
        >
          <label className="bot-field-label" htmlFor={fieldId}>
            Email address
          </label>

          <div className="bot-row">
            <input
              ref={inputRef}
              id={fieldId}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              className="bot-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              disabled={phase === "sending"}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
            <button type="submit" className="bot-submit" disabled={phase === "sending"}>
              {phase === "sending" ? "Adding..." : "Add me to the list"}
            </button>
          </div>

          {/* Honeypot. A real person never sees this, so anything in it is
              a bot. Named "company" because that is a field name scripts
              recognise and fill. */}
          <div className="bot-hp" aria-hidden="true">
            <label htmlFor={`${fieldId}-company`}>Company</label>
            <input
              id={`${fieldId}-company`}
              name="company"
              type="text"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>

          {error && (
            <p className="bot-error" id={errorId} role="alert">
              {error}
            </p>
          )}

          {/* States what the address is actually used for. Deliberately
              says nothing about what the finished product will do with
              uploaded work: that behaviour does not exist yet and is not
              this page's to promise.

              Keep this and the success state below in agreement. They are
              the same promise said twice, and if one of them narrows (an
              earlier draft said "use it once"), the other is now wrong. */}
          <p className="bot-help">
            I&apos;ll use this address to send KantorBot updates and talk about
            employment opportunities.
          </p>
        </motion.form>
      )}

      {phase === "done" && (
        <motion.div
          className="bot-panel"
          initial={{ opacity: 0, y: -8, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          role="status"
        >
          <p className="bot-success-title">
            <Check
              size={15}
              aria-hidden="true"
              style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }}
            />
            You&apos;re on the list
          </p>
          <p className="bot-success-body">
            I&apos;ll email you when KantorBot is live.
          </p>
        </motion.div>
      )}
    </div>
  );
}
