import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Lightbulb } from "lucide-react";
import BotHeroObject from "@/components/bot/BotHeroObject";
import BotSignup from "@/components/bot/BotSignup";
import ScrollCue from "@/components/ScrollCue";
import "./bot.css";

/* ─────────────────────────────────────────────────────────────────────────
   /bot — the KantorBot coming-soon page. Launched here 2026-09-14.

   A server component: the metadata below has to be static, and everything on
   this page that needs the browser (the canvas, the signup) is isolated in
   its own client component. Keeping the page itself server-rendered means the
   copy is in the HTML on first byte, before any JavaScript runs.

   STRUCTURE — the sequence IS the explanation.
   There is deliberately no intro paragraph and no capability bullets. An
   earlier version had a paragraph explaining the product followed by bullets
   explaining it again, which read as marketing rather than as a product
   screen. The three steps below now carry the whole explanation, in the order
   the visitor experiences it: what you bring, what it uses, what you get
   back. Reinstating a paragraph above them is a regression, not an addition.
   See docs/human-rewrite-lessons.md §9.

   Copy rules followed here are the portfolio's own:
     - Sentence case. No exclamation marks. No em-dashes: colons introduce.
     - Banned: just, simply, easy/easily, seamlessly, intuitive, AI-powered.
     - CTAs are [verb] [object].
     - Second person in the product explanation. The reader is the subject,
       not the author: this is a product screen, not a case study.
   ───────────────────────────────────────────────────────────────────────── */

export const metadata: Metadata = {
  title: "KantorBot is coming soon — Tzvi Kantor",
  description:
    "KantorBot turns a task, your screens and your context into an editable Figma solution or targeted UX writing. Add your email for launch updates.",

  /* INDEXABLE, deliberately. This page carried `noindex` while it lived at
     the temporary /bot/soon URL, because indexing a throwaway address would
     have left that address as the public result for the product. /bot is the
     durable URL: the real product will replace this page at this same path,
     so the indexing history belongs here and should start now.

     Nothing to do at launch. Removing the robots block was the launch step.
     See docs/bot-route-lifecycle.md. */
};

/* The product explanation, as a sequence. Each step is one thing the visitor
   brings or receives, in order. The titles are the scannable layer: a reader
   who takes in nothing but the three titles and the CTA still understands
   what this is. The lines beneath add specifics, never new claims. */
const STEPS = [
  {
    title: "Start with a task",
    detail:
      "Bring a new idea, an existing screen or flow, or a product problem you need to solve.",
  },
  {
    title: "Add your context",
    detail:
      "Share screenshots, Figma frames, task tickets, and your own design or content guidelines.",
  },
  {
    title: "Get back something usable",
    detail:
      "Get an editable solution in Figma for full UI work, or targeted UX writing for an interface you already have.",
  },
];

export default function BotSoonPage() {
  return (
    <div className="bot-root">
      <div className="bot-atmosphere" aria-hidden="true" />

      {/* Escape navigation, not a call to action. Pinned top-left so it is
          always reachable without taking a slot in the content stack, which
          leaves the lower area with exactly one strong action in it. */}
      <nav className="bot-nav" aria-label="Site">
        {/* A plain anchor, deliberately, where the rest of the site uses Link.

            With <Link href="/"> this lands on whatever URL the visitor last
            had for "/", not on "/". The App Router restores the cached entry
            for the pathname along with its search params, so someone who
            reached the portfolio from a case study (those link back to
            /?exp=<id>) and then came here was sent back to /?exp=cyberark
            with the CyberArk drawer reopened. The link said "/" and the
            router disagreed.

            A real document navigation cannot be overridden that way: the URL
            is "/" and the page renders with no drawer. The cost is a full
            load, which is the right trade here anyway. This page holds a
            three.js context and a 3.1 MB GLB that leaving should release,
            and the destination shares none of its styling. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages --
            the full page load is the point; see the note above. */}
        <a href="/" className="bot-nav-back">
          <ArrowLeft size={14} aria-hidden="true" />
          Back to portfolio
        </a>
      </nav>

      <BotHeroObject label="The KantorBot mark" />

      <div className="bot-sheet">
        <main className="bot-content">
          <h1 className="bot-headline">KantorBot is coming soon</h1>

          {/* An ordered list, because it is genuinely ordered. The numerals
              come from a CSS counter over the list's own semantics, so the
              sequence survives with styles off and is announced as a list. */}
          <ol className="bot-steps">
            {STEPS.map((step) => (
              <li key={step.title} className="bot-step">
                <h2 className="bot-step-title">{step.title}</h2>
                <p className="bot-step-detail">{step.detail}</p>
              </li>
            ))}
          </ol>

          <div className="bot-actions">
            <BotSignup />

            {/* Provenance, deliberately subordinate to the CTA above it. The
                claim is plain text and only "Learn more" is the link, so the
                line reads as a remark rather than as a second button.

                The aria-label exists because "Learn more" on its own is
                meaningless to anyone listing the page's links out of context.
                It contains the visible text verbatim, so voice control still
                matches on "Learn more". */}
            <p className="bot-proof">
              <Lightbulb size={13} aria-hidden="true" className="bot-proof-icon" />
              I built a similar system at CyberArk.{" "}
              <Link
                href="/work/cyberark"
                className="bot-proof-link"
                aria-label="Learn more about the similar system I built at CyberArk"
              >
                Learn more
              </Link>
            </p>
          </div>
        </main>
      </div>

      {/* The scroll affordance. Last child of `.bot-root`, which is this
          page's scroll container: the cue sticks to the bottom of that
          container, not to the document.

          It renders itself only when `.bot-root` actually overflows, which
          it measures rather than assumes. On a tall desktop viewport the
          whole page fits and no cue appears; on a short phone, and on a
          short laptop, the actions block sits below the fold and the cue is
          what says so.

          It scrolls to `.bot-actions` by name. That block is the
          destination because it holds the CTA and the proof line: the thing
          a visitor who scrolls is looking for. `.bot-actions` carries a
          `scroll-margin-bottom` so it lands with air under it. */}
      <ScrollCue targetSelector=".bot-actions" />
    </div>
  );
}
