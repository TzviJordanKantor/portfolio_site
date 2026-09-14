"use client";

/* ─────────────────────────────────────────────────────────────────────────
   ScrollCue — the portfolio's circular down-chevron affordance.

   The shape, size and motion come from the homepage, where this pattern was
   established inline in `app/page.tsx`: a 36px circle, a hairline border, a
   lucide ChevronDown that rotates 180 degrees once you are at the bottom,
   and a sticky wrapper that floats it over the last 44px of the scroll
   container. This file is that pattern extracted so a second surface cannot
   drift from it. `app/page.tsx` still holds its own copy and is owned by
   another stream; adopting this is that stream's call, not a side effect of
   this extraction.

   TWO THINGS ARE DELIBERATELY NOT PROPS.

   1. The scroll container. The component walks up from its own wrapper to
      the nearest scrollable ancestor. Passing a ref would have forced every
      host to be a client component, and `/bot` is a server component on
      purpose: its copy is in the HTML on first byte. Walking up also means
      the cue is correct on the homepage (an inner <main> scrolls) and on
      `/bot` (`.bot-root` scrolls) with no per-surface configuration.

   2. The colours. They are read from `--scroll-cue-*` custom properties with
      the portfolio's light tokens as the fallback, so a dark surface retunes
      them by scoping four variables rather than by branching in here. See
      the `--scroll-cue-*` block in `app/bot/bot.css`.
   ───────────────────────────────────────────────────────────────────────── */

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";

/* The homepage's numbers, not new ones. */
const SIZE = 36;
const WRAPPER_HEIGHT = 44;
const STICKY_BOTTOM = 20;

/* Below this much remaining scroll, the cue flips to "back to top". Matching
   the homepage so the two surfaces change state at the same moment. */
const AT_BOTTOM_SLOP = 40;

/* Ignore sub-pixel overflow. A container is "scrollable" only if there is
   something actually worth scrolling to. */
const OVERFLOW_SLOP = 4;

function findScrollContainer(from: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = from.parentElement;
  while (node) {
    const overflowY = getComputedStyle(node).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return node;
    node = node.parentElement;
  }
  // No scrolling ancestor: the document itself is the scroller.
  return (document.scrollingElement as HTMLElement | null) ?? null;
}

type ScrollCueProps = {
  /** A selector for the element to scroll to, resolved inside the scroll
   *  container. A semantic destination, never a pixel offset: give the
   *  target a `scroll-margin-bottom` so it lands with air under it rather
   *  than flush against the viewport edge. */
  targetSelector: string;
  /** Optional extra classes, so a host can add its own focus treatment when
   *  it does not already style `:focus-visible` within the container. */
  className?: string;
};

export default function ScrollCue({ targetSelector, className }: ScrollCueProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLElement | null>(null);
  const [isScrollable, setIsScrollable] = useState(false);
  const [isAtBottom, setIsAtBottom] = useState(false);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const container = findScrollContainer(wrapper);
    containerRef.current = container;
    if (!container) return;

    const measure = () => {
      const { scrollHeight, scrollTop, clientHeight } = container;
      setIsScrollable(scrollHeight > clientHeight + OVERFLOW_SLOP);
      setIsAtBottom(scrollHeight - scrollTop - clientHeight < AT_BOTTOM_SLOP);
    };

    container.addEventListener("scroll", measure, { passive: true });

    /* Measure, never assume. The page grows after first paint in at least
       three ways that no scroll event announces: the signup panel opens, a
       web font swaps in and reflows the steps, and the device rotates. A
       ResizeObserver on the container catches the viewport changing; the
       same observer on its children catches the content changing. */
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    for (const child of Array.from(container.children)) observer.observe(child);

    measure();

    return () => {
      container.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);

  const handleClick = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const behavior: ScrollBehavior = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? "auto"
      : "smooth";

    if (isAtBottom) {
      container.scrollTo({ top: 0, behavior });
      return;
    }

    const target = container.querySelector(targetSelector);
    if (target) {
      target.scrollIntoView({ block: "end", behavior });
      return;
    }

    /* The target is missing. Rather than do nothing, fall back to the
       homepage's nudge, which is still a truthful answer to "there is more
       below". */
    container.scrollBy({ top: 220, behavior });
  }, [isAtBottom, targetSelector]);

  /* The wrapper always renders so the effect above has an anchor to find the
     scroll container from. Only the button is conditional, and the wrapper
     is zero-net-height, so an unneeded cue costs no layout. */
  return (
    <div
      ref={wrapperRef}
      style={{
        position: "sticky",
        bottom: STICKY_BOTTOM,
        height: WRAPPER_HEIGHT,
        marginTop: -WRAPPER_HEIGHT,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 11,
      }}
    >
      {isScrollable && (
        <motion.button
          type="button"
          onClick={handleClick}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          whileHover={{ scale: 1.1, boxShadow: "0 6px 20px rgba(0,0,0,0.18)" }}
          whileTap={{ scale: 0.92 }}
          className={className}
          style={{
            width: SIZE,
            height: SIZE,
            borderRadius: "50%",
            border: "1px solid var(--scroll-cue-border, var(--border))",
            background: "var(--scroll-cue-bg, var(--card-bg))",
            boxShadow: "var(--scroll-cue-shadow, 0 2px 10px rgba(0,0,0,0.10))",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            pointerEvents: "auto",
            color: "var(--scroll-cue-fg, var(--text-muted))",
            transition: "color 0.15s",
            alignSelf: "center",
          }}
          aria-label={isAtBottom ? "Back to top" : "Scroll down"}
        >
          <motion.span
            animate={{ rotate: isAtBottom ? 180 : 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            style={{ display: "flex" }}
          >
            <ChevronDown size={15} />
          </motion.span>
        </motion.button>
      )}
    </div>
  );
}
