"use client";

import { useId } from "react";
import { WORK_ALLOCATION, workAllocationSummary } from "@/data/work-allocation";

/* ─────────────────────────────────────────────────────────────────────────
   WorkAllocationChart — native SVG, drawn from data/work-allocation.ts.

   PIE, NOT DONUT. Both read part-to-whole honestly at this size, but the
   donut's hole is dead space in a 320px card: either it sits empty and the
   chart reads as unfinished, or it carries a headline number that the list
   directly beneath already states. A full pie gives each share the most area
   and the sharpest comparison between 20 and 15, which is the one reading
   that is actually hard here.

   NOT COLOUR-ALONE. Every slice carries its own name and percentage next to
   it, so the split is readable with no colour perception at all. Colour only
   reinforces the pairing with the list below. Slices are separated by a
   hairline in the surface colour so adjacent shares stay distinguishable.
   The whole figure is one `role="img"` with a text equivalent in `<desc>`.

   No 3D, no perspective, no exploded slices: every one of those distorts
   area, which is the only thing a pie encodes. The single depth cue is a
   soft drop shadow under the disc, which does not touch the geometry.
   ───────────────────────────────────────────────────────────────────────── */

const VIEW_W = 312;
const VIEW_H = 220;
const CX = 156;
const CY = 110;
const RADIUS = 82;
const LABEL_RADIUS = 98;

/** 12 o'clock. Slices run clockwise from here, largest share first. */
const START_ANGLE = -90;
const DEGREES_PER_PERCENT = 3.6;

/** Above this the label sits to the right of the slice, below it to the left. */
const SIDE_THRESHOLD = 0.15;

const DEFAULT_MAX_WIDTH = 320;

const polar = (angleDeg: number, radius: number) => {
  const radians = (angleDeg * Math.PI) / 180;
  return {
    x: CX + radius * Math.cos(radians),
    y: CY + radius * Math.sin(radians),
  };
};

const slicePath = (startDeg: number, endDeg: number): string => {
  const from = polar(startDeg, RADIUS);
  const to = polar(endDeg, RADIUS);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${CX} ${CY} L ${from.x.toFixed(2)} ${from.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${to.x.toFixed(2)} ${to.y.toFixed(2)} Z`;
};

/** Running start offsets, in percent. offsets[i] is where segment i begins. */
const offsets = WORK_ALLOCATION.reduce<number[]>(
  (acc, segment) => [...acc, acc[acc.length - 1] + segment.value],
  [0]
);

const slices = WORK_ALLOCATION.map((segment, i) => {
  const startDeg = START_ANGLE + offsets[i] * DEGREES_PER_PERCENT;
  const endDeg = START_ANGLE + offsets[i + 1] * DEGREES_PER_PERCENT;
  const midDeg = (startDeg + endDeg) / 2;
  const cosine = Math.cos((midDeg * Math.PI) / 180);

  return {
    segment,
    d: slicePath(startDeg, endDeg),
    anchor: cosine > SIDE_THRESHOLD ? "start" : cosine < -SIDE_THRESHOLD ? "end" : "middle",
    label: polar(midDeg, LABEL_RADIUS),
  } as const;
});

interface WorkAllocationChartProps {
  /** Largest rendered width in px. The chart scales down below this. */
  maxWidth?: number;
  /** Colour of the hairline between slices. Match the surface behind the chart. */
  separatorColor?: string;
}

export default function WorkAllocationChart({
  maxWidth = DEFAULT_MAX_WIDTH,
  separatorColor = "var(--chart-bg)",
}: WorkAllocationChartProps) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const shadowId = `${uid}-shadow`;

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      role="img"
      aria-labelledby={`${titleId} ${descId}`}
      style={{
        display: "block",
        width: "100%",
        maxWidth,
        height: "auto",
        /* Labels sit just outside the disc. Visible overflow means a longer
           segment name bleeds a little rather than being cut off. */
        overflow: "visible",
      }}
    >
      <title id={titleId}>Where my time goes, across a typical project cycle</title>
      <desc id={descId}>{workAllocationSummary()}</desc>

      <defs>
        <filter id={shadowId} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#1A2B1C" floodOpacity="0.14" />
        </filter>
      </defs>

      <g filter={`url(#${shadowId})`}>
        {slices.map(({ segment, d }) => (
          <path
            key={segment.label}
            d={d}
            fill={segment.color}
            stroke={separatorColor}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        ))}
      </g>

      {slices.map(({ segment, anchor, label }) => (
        <g key={segment.label}>
          <text
            x={label.x}
            y={label.y - 5}
            textAnchor={anchor}
            dominantBaseline="middle"
            fontSize={10}
            fontWeight={500}
            fill="var(--text-secondary)"
            fontFamily="var(--font-sans)"
          >
            {segment.label}
          </text>
          <text
            x={label.x}
            y={label.y + 7}
            textAnchor={anchor}
            dominantBaseline="middle"
            fontSize={11.5}
            fontWeight={700}
            fill="var(--text-primary)"
            fontFamily="var(--font-sans)"
          >
            {segment.value}%
          </text>
        </g>
      ))}
    </svg>
  );
}
