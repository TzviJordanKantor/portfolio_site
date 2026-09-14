import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "img.youtube.com",
        pathname: "/vi/**",
      },
    ],
  },

  /* ── /bot URL lifecycle ──────────────────────────────────────────────
     LAUNCHED 2026-09-14. /bot now renders the KantorBot page directly.

     Before:  /bot  →  307  →  /bot/soon   (pre-launch holding pattern)
     Now:     /bot/soon  →  308  →  /bot   (the temporary URL is retired)

     `permanent: true` is correct HERE, where `permanent: false` was correct
     before. /bot/soon is being retired for good and is never coming back, so
     a cached 308 is exactly the outcome we want. The earlier redirect had to
     stay a 307 precisely because /bot was going to change meaning; this one
     will not.

     /bot/soon was noindex for its whole life, so it should not be in anyone's
     index. The redirect exists for links already shared and for anyone's
     history, not for search engines.
     ─────────────────────────────────────────────────────────────────── */
  async redirects() {
    return [
      {
        source: "/bot/soon",
        destination: "/bot",
        permanent: true, // 308 — /bot/soon is retired, not paused.
      },
    ];
  },
};

export default nextConfig;
