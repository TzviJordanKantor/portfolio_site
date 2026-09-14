/* ─────────────────────────────────────────────────────────────────────────
   The featured resume — one reference, one place to swap it.

   "Print my resume" on the homepage points here and nowhere else. To feature
   a different file: drop it in public/ and change `href` below. Nothing else
   references the path.

   The file currently featured has "Plus500" stripped from its public
   filename on purpose. Keep that property when swapping: the public URL is
   visible in the address bar, in the download, and in referrer logs.

   public/Tzvi-Kantor-Resume-New.pdf is an older, unreferenced file. It is
   deliberately not wired here.
   ───────────────────────────────────────────────────────────────────────── */

export const FEATURED_RESUME = {
  /** Path under public/. Opened in a new tab, where the browser's PDF viewer
      gives the visitor print and save without a second control on the page. */
  href: "/Tzvi-Kantor-Resume.pdf",
} as const;
