# Dependency verification

Verified during the 2026-10-22 foundation session:
- Existing installed Next.js 16.4.2 is aligned with the manifest and eslint config.
- React/React DOM 19.3.0 are retained.
- Tailwind 4 uses its documented PostCSS integration.
- The initial Vitest 3 dependency had security advisories; upgraded to Vitest
  5.0.5 with Node 22 typings. Tests pass on Node 22.22.0.
- `npm audit --omit=dev` reported **zero production vulnerabilities**.

The full audit still reports **five high development-only advisories** in the
Next.js lint chain: `eslint-config-next` → `@next/eslint-plugin-next` →
`fast-glob` → `micromatch` → `braces`. The root advisory is
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm).
The audit currently suggests downgrading Next's lint configuration to 14.2.35;
that incompatible downgrade was not applied. Do not feed attacker-supplied glob
patterns into developer tooling; recheck for an upstream patch during upgrades.

The tested Python environment is locked in `Finquest_backend/requirements-lock.txt`.
Pytest passes with one upstream Starlette deprecation warning for its httpx test
client integration. This is test tooling, not a failed API request.

The Supabase SDK and psycopg are included for the requested backend/database
integration. Monaco, Recharts, GSAP, Pandas, NumPy and queue clients remain
deferred until the phases that use them. PGlite is development-only
and validates SQL without installing a database server; it is not used by the app.
