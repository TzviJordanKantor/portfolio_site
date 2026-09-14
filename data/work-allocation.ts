/* ─────────────────────────────────────────────────────────────────────────
   Work allocation — the single source of truth for "Where my time goes".

   This file is the ONLY place the focus split is written down. The donut/pie
   drawing, the on-chart labels, the percentages and the explanatory copy in
   the modal all derive from the array below. Changing a number here changes
   every surface; there is nothing else to edit and no image to redraw.

   It replaces two forked copies that had already drifted apart:
     - FOCUS_LEGEND in app/page.tsx           (label "Automation")
     - SEGMENTS in components/FocusModal.tsx  (label "Admin & Automation")
   The fuller label won: it is the one that ships with a description defining
   its scope, and the short one existed only to fit a 300px legend that no
   longer exists.

   `value` is a percentage of a typical project or release cycle. The values
   must total 100. The assertion at the bottom of this file is deliberate: a
   bad edit fails loudly at module load (dev overlay, and `next build`)
   instead of silently drawing a chart that does not add up.
   ───────────────────────────────────────────────────────────────────────── */

export type WorkAllocationSegment = {
  /** Display name. Rendered on the chart and in the modal list. */
  readonly label: string;
  /** Share of a typical cycle, in percent. All values must total 100. */
  readonly value: number;
  /** Slice fill. Reinforces the label; never the only carrier of meaning. */
  readonly color: string;
  /** One or two sentences explaining what the segment covers. */
  readonly description: string;
};

export const WORK_ALLOCATION_TOTAL = 100;

export const WORK_ALLOCATION: readonly WorkAllocationSegment[] = [
  {
    label: "Writing",
    value: 35,
    color: "#6C5DA6",
    description:
      "The core of my work in recent years. Microcopy, UX flows, product narratives, and conversation design.",
  },
  {
    label: "Research",
    value: 20,
    color: "#5B8C7A",
    description:
      "User interviews, competitive audits, heuristic reviews. Good words come from understanding real-life data and experience.",
  },
  {
    label: "Collaboration",
    value: 20,
    color: "#9DB5A0",
    description:
      "Content design is a team sport that spans design, product, engineering, and localization.",
  },
  {
    label: "Prototyping",
    value: 15,
    color: "#8B7DB8",
    description:
      "Actively providing content-first design solutions and testing iterations.",
  },
  {
    label: "Admin & Automation",
    value: 10,
    color: "#8A8FA8",
    description:
      "Agentic workflows, evaluation protocols, and prompt engineering. These systems (plus the human in the loop) allow for my creativity to shine.",
  },
];

/** Text equivalent of the chart, for screen readers and `<desc>`. */
export const workAllocationSummary = (): string =>
  WORK_ALLOCATION.map((segment) => `${segment.label} ${segment.value} percent`).join(". ");

const total = WORK_ALLOCATION.reduce((sum, segment) => sum + segment.value, 0);

if (total !== WORK_ALLOCATION_TOTAL) {
  throw new Error(
    `data/work-allocation.ts: the values must total ${WORK_ALLOCATION_TOTAL}, but they total ${total}. ` +
      `Current values: ${WORK_ALLOCATION.map((s) => `${s.label} ${s.value}`).join(", ")}.`
  );
}
