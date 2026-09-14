"use client";

/* ─────────────────────────────────────────────────────────────────────────
   BotHeroObject — the hero integration boundary.

   This component is the ONLY thing on /bot that knows the mark is a GLB
   rendered with three.js. The page above it knows one thing: "put the mark in
   this box." That separation is the point — when the Logo Lab re-exports, the
   asset changes and this file changes; the page does not.

   THREE LAYERS, in the order the visitor gets them:

     1. The static SVG (26 KB). Painted immediately, always. It is the real
        approved geometry, not a placeholder, so a visitor who never loads the
        canvas still sees the actual mark. Per the lab's own instruction:
        "3.1 MB is not a first-paint asset."

     2. The canvas (3.1 MB GLB + three.js). Imported inside an effect, so it is
        never in the first bundle and never runs during SSR — there is no WebGL
        context on the server. It fades over the SVG when it is genuinely ready.

     3. Neither, if WebGL is unavailable or the load fails. The SVG stays. The
        page loses nothing it needs.

   MOTION VALUES ARE NOT INVENTED HERE. They are the approved presentation
   `LOOK` from the lab's tools/loopvideo.py — the settings used to render the
   approved 20-second loop — not the module's own defaults, which differ.
   See APPROVED_LOOK below.
   ───────────────────────────────────────────────────────────────────────── */

import { useEffect, useRef, useState } from "react";

/* The approved look, taken verbatim from the Logo Lab's own
   docs/WEB_EMBED.md, section "The settings that produce the approved look".
   That document is written against THIS module's `mark.set()` API, so it is
   the authoritative mapping. (An earlier draft here derived these from
   tools/loopvideo.py, whose slider amounts are a different parameterisation:
   it reads `colour: 1`, which is 0.60 through this API.)

   These are not the module's `state` defaults, which are the author's dev
   defaults and differ on three values:

     approved        module default   why the approved value
     ─────────────   ──────────────   ────────────────────────────────────
     rotate  false   true             "a spinning mark reads as a loading
                                      spinner". The brief wants alive, not
                                      restless.
     ripple  0.75    0.0              the travelling wave IS the identity.
     pulse   0.70    true (= 0.22)    `pulse` is a fullness in 0..1, the same
                                      number the lab's Fullness slider shows.
                                      `true` gives a much subtler 0.22.

   ATTITUDE IS DELIBERATELY NOT SET. Leaving `attitude` off uses the canonical
   resting pose from the GLB manifest: face on, top point tipped 8.6 degrees
   toward the viewer. The lab's WEB_EMBED.md suggests `{ lean: 0 }` (flat) for
   a landing-page centrepiece, but this brief asks for the opposite in as many
   words: the mark should "feel like it is looking toward the user from above
   rather than simply pinned front-on". The brief wins. Flipping to flat is
   one line if that judgement changes. */
const APPROVED_LOOK = {
  hover: true,      // rise + tilt, 5.0 s
  pulse: 0.7,       // fullness — the breathe, 3.2 s
  ripple: 0.75,     // travelling wave, 4.0 s
  colour: 0.6,      // ramp travel
  highlight: 0.9,   // crossing bloom
  rotate: false,    // NO SPIN
  speed: 1.0,
} as const;

/* The approved render's camera distance (tools/loopvideo.py LOOK), rather
   than the module default of 3.95. Closer framing: the mark is the subject
   here, and the scene is composed around this distance.

   It is also the CLOSEST the camera may ever come. Zoom is out-only: the
   resting frame is the composed one, and letting a visitor push past it
   would crop the mark against a light pool and contact shadow that were both
   sized to this distance. Scrolling out sends the mark away into the room,
   which the dark falloff already supports. */
const APPROVED_DISTANCE = 3.1;
const MAX_DISTANCE = 7.2; // a little over 2x: small and far, never lost

/* Release behaviour (brief §25): let go and the mark stays where you put it,
   then gathers itself and returns. The pause is the whole effect — return too
   soon and it feels like the page is correcting you. */
const IDLE_BEFORE_RETURN_MS = 2200;
const RETURN_DURATION_MS = 1600;

/* Asset paths. Copied from the Logo Lab; see docs/bot-hero-contract.md. */
const GLB_URL = "/brand/kantorbot-mark.glb";
const MANIFEST_URL = "/brand/kb-manifest.json";
const PALETTE_URL = "/brand/kb-palette.json";
const STATIC_SVG_URL = "/brand/kb-mark.svg";

type MarkHandle = {
  load: () => Promise<unknown>;
  start: () => void;
  stop: () => void;
  set: (next: Record<string, unknown>) => void;
  view: { theta: number; phi: number; dist: number };
  home: { theta: number; phi: number; dist: number };
  setView: (next: Partial<{ theta: number; phi: number; dist: number }>) => void;
  resize: () => void;
  dispose: () => void;
};

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export default function BotHeroObject({ label }: { label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let mark: MarkHandle | null = null;
    let cancelled = false;
    let returnRaf = 0;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    /* Ease the view home from wherever the visitor left it. Reads the live
       view each time it starts, so interrupting mid-return and dragging again
       resumes from the real position rather than from a stale snapshot. */
    const easeHome = () => {
      if (!mark) return;
      const from = mark.view;
      const to = mark.home;
      const startedAt = performance.now();

      /* Note `to.dist` is NOT `home.dist`. The module's HOME carries its own
         default of 3.95; the composed frame is 3.10. Easing toward HOME would
         leave the mark slightly further away than it started, every time. */
      const step = (now: number) => {
        if (cancelled || !mark) return;
        const t = Math.min(1, (now - startedAt) / RETURN_DURATION_MS);
        const e = easeInOutCubic(t);
        mark.setView({
          theta: from.theta + (to.theta - from.theta) * e,
          phi: from.phi + (to.phi - from.phi) * e,
          dist: from.dist + (APPROVED_DISTANCE - from.dist) * e,
        });
        if (t < 1) returnRaf = requestAnimationFrame(step);
      };
      returnRaf = requestAnimationFrame(step);
    };

    /* The module owns the drag itself (it sets its own grab cursor and
       pointer capture). We only listen alongside it to time the return. */
    const cancelReturn = () => {
      cancelAnimationFrame(returnRaf);
      clearTimeout(idleTimer);
    };
    const scheduleReturn = () => {
      cancelReturn();
      // Under reduced motion the mark stays exactly where it was left. An
      // unrequested 1.6s animation is the thing that setting rules out.
      if (reduceMotion) return;
      idleTimer = setTimeout(easeHome, IDLE_BEFORE_RETURN_MS);
    };

    const onPointerDown = () => cancelReturn();
    const onPointerUp = () => scheduleReturn();

    /* A dolly is a manipulation like a drag, so it composes itself back the
       same way. Without this, zooming out would be a one-way door: the return
       is only ever scheduled on pointerup, and a wheel fires no pointer
       events. Passive, because the module's own handler owns preventDefault
       and we are only here to watch. Each tick pushes the timer out, so the
       countdown starts when the visitor stops scrolling, not when they
       start. */
    const onWheel = () => scheduleReturn();

    (async () => {
      try {
        const [THREE, { createMark }] = await Promise.all([
          import("three"),
          import("@/lib/kb-mark"),
        ]);
        if (cancelled || !canvasRef.current) return;

        mark = createMark(THREE, {
          canvas: canvasRef.current,
          glbUrl: GLB_URL,
          manifestUrl: MANIFEST_URL,
          paletteUrl: PALETTE_URL,
          background: null, // transparent — the CSS scene provides the room
          interactive: true,
          // Out-only dolly. See MAX_DISTANCE above.
          zoom: true,
          zoomMin: APPROVED_DISTANCE,
          zoomMax: MAX_DISTANCE,
        }) as MarkHandle;

        await mark.load();
        if (cancelled) return;

        mark.set(
          reduceMotion
            ? { ...APPROVED_LOOK, hover: false, pulse: 0, ripple: 0, colour: 0 }
            : APPROVED_LOOK,
        );
        mark.setView({ dist: APPROVED_DISTANCE });
        mark.start();

        /* TOUCH: let the page scroll past the mark.
           --------------------------------------------------------------
           The module sets `touch-action: none` on the canvas, which is right
           for the lab's full-screen viewer: it stops the browser claiming a
           touch-drag as a page scroll so the mark can be turned with a
           finger. Here it is wrong, and the lab's own docs say why in a
           different context: "a logo that swallows drags is a logo that
           breaks scrolling on touch."

           On a phone this canvas covers roughly the top third of the first
           screen. That is exactly where a thumb lands to scroll. With
           `none`, every one of those swipes turns the mark and the page does
           not move, so the reader is stuck above the copy with no way to
           tell why.

           `pan-y` splits the gesture by axis: the browser keeps vertical
           panning (the page scrolls, and the drag is cancelled cleanly via
           pointercancel, which the module already handles), while horizontal
           movement still raises pointer events, so the mark still turns.

           The cost is that touch can only orbit theta, not phi. That is the
           right trade: on a figure symmetric about its vertical axis the
           horizontal turn is the one that shows the weave, and reading the
           page matters more than the second axis.

           Set here rather than in CSS because the module writes an inline
           style, which a stylesheet cannot override without `!important`. */
        canvasRef.current.style.touchAction = "pan-y";

        canvasRef.current.addEventListener("pointerdown", onPointerDown);
        canvasRef.current.addEventListener("wheel", onWheel, { passive: true });
        window.addEventListener("pointerup", onPointerUp);

        setCanvasReady(true);
      } catch {
        /* No WebGL, a failed fetch, a GPU that refuses the context — all land
           here and all have the same correct answer: keep the SVG. The hero is
           still the real mark; it just does not move. Nothing is logged to the
           visitor's console because nothing has gone wrong for them. */
        if (!cancelled) setCanvasReady(false);
      }
    })();

    return () => {
      cancelled = true;
      cancelReturn();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointerup", onPointerUp);
      mark?.dispose();
    };
  }, []);

  return (
    <div className="bot-stage">
      {/* The room: an overhead cone of light, a pool on the floor beneath the
          object, and the object's own soft contact shadow. All CSS — no extra
          bytes and no GPU cost beyond compositing. */}
      <div className="bot-stage-spill" aria-hidden="true" />
      <div className="bot-stage-pool" aria-hidden="true" />

      <div className="bot-stage-object">
        {/* Layer 1 — always painted. The real geometry, 26 KB. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={STATIC_SVG_URL}
          alt={label}
          className="bot-mark-static"
          data-hidden={canvasReady || undefined}
          draggable={false}
        />

        {/* Layer 2 — fades over layer 1 only once it genuinely renders. */}
        <canvas
          ref={canvasRef}
          className="bot-mark-canvas"
          data-ready={canvasReady || undefined}
          aria-hidden="true"
        />

        <div className="bot-stage-contact" aria-hidden="true" />
      </div>
    </div>
  );
}
