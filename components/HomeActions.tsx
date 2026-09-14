"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, ChartPie, ChevronRight, Printer } from "lucide-react";
import { FEATURED_RESUME } from "@/data/featured-resume";

/* ─────────────────────────────────────────────────────────────────────────
   HomeActions — the three-action cluster that replaces the pie card.

   One unit, three rows, in the slot the Focus card used to hold. Stacked
   rather than in a row: the slot is 300px wide beside the bio, and "See how
   I spend my time" cannot sit in a third of that without being truncated or
   set at a size that fights the bio.

   Each row borrows the language the experience cards already use: white
   surface, 1px border, soft card shadow, a 2px lift on hover. Only the
   KantorBot row is tinted, and only in the icon tile: it carries the mark's
   own purple, which is the same value as the site's `--accent`, so the hint
   of product identity costs the composition nothing.

   The labels are fixed. Do not reword them.
   ───────────────────────────────────────────────────────────────────────── */

const ICON_SIZE = 17;
const TRAILING_SIZE = 15;
const TILE = 32;

const ROW: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "var(--space-3)",
  width: "100%",
  padding: "10px 12px",
  background: "var(--card-bg)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius-md)",
  cursor: "pointer",
  textAlign: "left",
  textDecoration: "none",
  color: "inherit",
  font: "inherit",
};

const TILE_BASE: CSSProperties = {
  width: TILE,
  height: TILE,
  flexShrink: 0,
  borderRadius: 10,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const LABEL: CSSProperties = {
  fontSize: "0.8125rem",
  fontWeight: 600,
  lineHeight: 1.3,
  color: "var(--text-primary)",
};

const META: CSSProperties = {
  fontSize: "0.6875rem",
  lineHeight: 1.35,
  color: "var(--text-muted)",
};

/** Hover lift + shadow, shared by all three rows so they animate as one set. */
function ActionShell({ children }: { children: ReactNode }) {
  return (
    <motion.div
      whileHover={{ y: -2, boxShadow: "var(--shadow-hover)" }}
      whileTap={{ scale: 0.99 }}
      initial={{ boxShadow: "var(--shadow-card)" }}
      style={{ borderRadius: "var(--radius-md)" }}
    >
      {children}
    </motion.div>
  );
}

function RowBody({
  tile,
  label,
  meta,
  trailing,
}: {
  tile: ReactNode;
  label: string;
  meta: string;
  trailing: ReactNode;
}) {
  return (
    <>
      {tile}
      <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
        <span style={LABEL}>{label}</span>
        <span style={META}>{meta}</span>
      </span>
      <span style={{ display: "flex", color: "var(--text-muted)", flexShrink: 0 }} aria-hidden="true">
        {trailing}
      </span>
    </>
  );
}

interface HomeActionsProps {
  /** Opens the "Where my time goes" dialog. */
  onOpenAllocation: () => void;
}

export default function HomeActions({ onOpenAllocation }: HomeActionsProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", width: "100%" }}>

      {/* 1 — KantorBot. Internal route. /bot/soon is retired and 308s here. */}
      <ActionShell>
        {/* `border: undefined` hands the border to .kantorbot-flash, so the
            keyframes own it outright and the reduced-motion fallback is a
            plain purple outline rather than a silently inherited grey one. */}
        <Link href="/bot" className="kantorbot-flash" style={{ ...ROW, border: undefined }}>
          <RowBody
            tile={
              <span style={{ ...TILE_BASE, background: "var(--accent-light)", border: "1px solid var(--accent-border)" }}>
                {/* The Logo Lab UI-glyph tier, the one drawn for 16-48px beside
                    an icon set exactly like this one. Its single colour is
                    #6C5DA6, which is --accent. next/image cannot optimise SVG
                    without `dangerouslyAllowSVG`, and there is nothing to
                    optimise in a 15KB vector, so this is a plain img. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/kb-glyph-mono.svg" alt="" width={19} height={19} aria-hidden="true" />
              </span>
            }
            label="KantorBot"
            meta="See what's in store"
            trailing={<ChevronRight size={TRAILING_SIZE} />}
          />
        </Link>
      </ActionShell>

      {/* 2 — the work allocation breakdown, where the pie now lives. */}
      <ActionShell>
        <button type="button" onClick={onOpenAllocation} style={ROW}>
          <RowBody
            tile={
              <span style={{ ...TILE_BASE, background: "var(--chart-bg)", border: "1px solid var(--border)" }}>
                <ChartPie size={ICON_SIZE} color="var(--text-secondary)" aria-hidden="true" />
              </span>
            }
            label="See how I spend my time"
            meta="Typical project cycle"
            trailing={<ChevronRight size={TRAILING_SIZE} />}
          />
        </button>
      </ActionShell>

      {/* 3 — the resume. New tab: the PDF viewer already offers print and save. */}
      <ActionShell>
        <a
          href={FEATURED_RESUME.href}
          target="_blank"
          rel="noopener noreferrer"
          style={ROW}
        >
          <RowBody
            tile={
              <span style={{ ...TILE_BASE, background: "var(--chart-bg)", border: "1px solid var(--border)" }}>
                <Printer size={ICON_SIZE} color="var(--text-secondary)" aria-hidden="true" />
              </span>
            }
            label="Print my resume"
            meta="PDF, opens in a new tab"
            trailing={<ArrowUpRight size={TRAILING_SIZE} />}
          />
        </a>
      </ActionShell>

    </div>
  );
}
