# Decisions, deviations and open items

## Deviations from the specification
The build environment could not install packages, so:
- React single-page app bundled with esbuild, not Next.js App Router. Hash routes replace /optimizer and so on.
- API routes are a small Node server, not Route Handlers.
- Plain CSS, not Tailwind / shadcn / Radix. Text icons, not Lucide. Hand-written SVG and CSS charts, not Recharts.
- Native form state with Zod, not React Hook Form. Theme handled in-app, not next-themes.
- node:test, not Vitest or React Testing Library. Playwright is driven from Python.
- No ESLint or Prettier. No package lockfile.
The domain logic in src/lib and src/services has no React dependency and can move into Next.js unchanged.

## Unverified
- UI files were not type-checked (React type definitions were unavailable). src/lib, services, server and tests pass strict tsc.
- The CI workflow has never run. `npm install` from a clean checkout has not been tried.
- No formal accessibility audit and no Vercel deployment.

## Data
- Checked 2026-12-16 against the provider pages linked in each record, mostly retrieved through stored copies.
- Gemini 3.8 Flash figures came from a copy that may lag the live page. Its price doubles on 2027-01-01 (modelled).
- A newer Google model that replaces Gemini 4 Argon appears to exist and is not in the catalog.
- Unknown limits and capabilities are null and excluded by default.
- No quality or speed scores are included; users may enter their own.
- Mistral 14B and several older models were left out of this catalog.

## Specification
The received document ends partway through section 16. Anything after that was not built.
