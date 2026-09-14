"use client";

import { useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import WorkAllocationChart from "@/components/WorkAllocationChart";
import { WORK_ALLOCATION } from "@/data/work-allocation";

/* ─────────────────────────────────────────────────────────────────────────
   "Where my time goes" — the dialog behind the "See how I spend my time"
   action. It no longer owns its data: every label, percentage, colour and
   description comes from data/work-allocation.ts, and the chart is drawn
   from the same array rather than loaded as an image.

   The dialog keeps keyboard focus inside itself while it is open and hands
   focus back to whatever opened it on close.
   ───────────────────────────────────────────────────────────────────────── */

const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Wide enough for the chart's own labels to stay legible. */
const MODAL_MAX_WIDTH = 420;

interface FocusModalProps {
  open: boolean;
  onClose: () => void;
}

export default function FocusModal({ open, onClose }: FocusModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;

      const root = dialogRef.current;
      if (!root) return;

      const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      // Wrap at both ends, and pull focus back in if it has escaped the dialog.
      if (!e.shiftKey && (active === last || !root.contains(active))) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && (active === first || !root.contains(active))) {
        e.preventDefault();
        last.focus();
      }
    },
    [onClose]
  );

  useEffect(() => {
    if (!open) return;

    openerRef.current = document.activeElement as HTMLElement | null;
    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";

    // After the entrance transition has put the dialog on screen.
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 60);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
      openerRef.current?.focus?.();
    };
  }, [open, handleKeyDown]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40"
            style={{ background: "rgba(20,35,22,0.50)", backdropFilter: "blur(4px)" }}
            aria-hidden="true"
          />

          {/* Modal */}
          <motion.div
            key="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Where my time goes"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ type: "spring", damping: 26, stiffness: 280 }}
            className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none"
            style={{ padding: "var(--space-5)" }}
          >
            <div
              ref={dialogRef}
              className="pointer-events-auto"
              style={{
                position: "relative",
                width: "100%",
                maxWidth: MODAL_MAX_WIDTH,
                maxHeight: "calc(100vh - var(--space-7))",
                overflowY: "auto",
                borderRadius: "var(--radius-xl)",
                background: "var(--card-bg)",
                boxShadow: "0 24px 60px rgba(0,0,0,0.16)",
              }}
            >
              {/* Close */}
              <button
                ref={closeRef}
                onClick={onClose}
                style={{
                  position: "absolute",
                  top: "var(--space-4)",
                  right: "var(--space-4)",
                  zIndex: 10,
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text-muted)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  transition: "background 0.15s",
                }}
                className="hover:bg-gray-100"
                aria-label="Close"
              >
                <X size={16} />
              </button>

              <div style={{
                padding: "var(--space-6)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-5)",
              }}>

                {/* Header */}
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)", paddingRight: "var(--space-7)" }}>
                  <h2 style={{ fontSize: "1.0625rem", fontWeight: 700, fontFamily: "var(--font-display)", color: "var(--text-primary)" }}>
                    Where my time goes
                  </h2>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    Approximate focus breakdown across a typical project or release cycle
                  </p>
                </div>

                {/* Chart */}
                <div style={{
                  display: "flex",
                  justifyContent: "center",
                  background: "var(--chart-bg)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--space-5) var(--space-4)",
                }}>
                  <WorkAllocationChart maxWidth={324} />
                </div>

                {/* Segments */}
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
                  {WORK_ALLOCATION.map((segment, i) => (
                    <motion.div
                      key={segment.label}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.04 * i }}
                      style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-3)" }}
                    >
                      <div style={{
                        width: 10,
                        height: 10,
                        borderRadius: "50%",
                        flexShrink: 0,
                        marginTop: 3,
                        background: segment.color,
                      }} />
                      <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                          <span style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--text-primary)" }}>
                            {segment.label}
                          </span>
                          <span style={{ fontSize: "0.6875rem", color: "var(--text-muted)" }}>
                            {segment.value}%
                          </span>
                        </div>
                        <p style={{ fontSize: "0.75rem", lineHeight: 1.6, color: "var(--text-secondary)" }}>
                          {segment.description}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>

              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
