import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",

    /* Agent worktrees. Each is a full checkout of this repo, and any that has
       been built carries its own .next. The patterns above are anchored to
       the project root, so a nested .next is not covered by ".next/**" and
       gets linted as source: 268 build-output files at the last count, which
       buried the real findings under tens of thousands of problems and turned
       `npm run lint` into a ten-minute run. Nothing in here is ours to lint. */
    ".claude/worktrees/**",
  ]),
]);

export default eslintConfig;
