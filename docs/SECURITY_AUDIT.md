# TokenPilot security audit, 17 December 2026

## Scope and method
Whole repository: static app, domain logic, Node API, catalog, CI file. Baseline before changes: 16 tests, core type-check and browser checks passed.
Method: code reading, adversarial requests against a local server, browser tests, and a second pass by a separate AI reviewer that had not seen the code being written. This is not a certification or a third-party penetration test.

## Findings (all fixed)
CVSS 3.1 scores are estimates for a server exposed to a network.

| ID | Severity | Finding | Fix | Regression test |
|---|---|---|---|---|
| F1 | High 7.5, CWE-248 | A request for `//` or `//[` crashed the server process | URL parsing is inside error handling; returns 400 | api: malformed request target |
| F2 | High 7.5, CWE-770 | Repeated list entries turned a 1 MB request into a response of about 110 MB | Lists capped and de-duplicated; at most 20 errors returned | api: oversized lists |
| F3 | Medium 5.3, CWE-770 | Server listened on all interfaces, had no rate limit and a 300 s request timeout | Local bind by default, 120 requests/minute, 10 s timeout, 100 connections | api: rate limit |
| F4 | Medium, CWE-20 | Maximum allowed request volume broke the Optimizer page, again after each reload | Chart volumes are capped | e2e security |
| F5 | Medium, CWE-20 | Damaged browser storage broke Optimizer, Compare, Models, History or Settings | Each stored field validated on load | security unit, e2e security |
| F6 | Medium, correctness | Batch mode could raise the estimate and change the recommendation when input was mostly cached | Batch used only if not dearer | security unit |
| F7 | Medium, CWE-359 | Prompt text was saved in browser storage and data exports | Prompts are never persisted or exported; older stored prompts are removed at the next load | security unit, e2e security |
| F8 | Medium, integrity | Saved analyses did not keep the prices they were based on | Each save records rates, date and catalog version | one-off browser check |
| F9 | Low 3.7, CWE-172 | UTF-8 split across network chunks was corrupted; size limit counted characters | Bytes are collected, counted, then decoded strictly | api: split and invalid UTF-8 |
| F10 | Low, CWE-20 | Any content type, unknown properties, unknown model ids and invalid Unicode were accepted | 415 or 400 | api: invalid bodies |
| F11 | Low, CWE-693 | Wrong status for unsupported methods; few security headers | 405 with Allow; CSP, frame, referrer and cache headers | api: methods, headers |
| F12 | Info | CI token permissions were not restricted | `contents: read` | none (CI never run) |

Evidence: F1, F2, F4, F5, F6 and F9 were reproduced before fixing. F3, F7, F8, F10, F11 and F12 were found by probing or reading the code.

## Checked, no issue found
- Injection: no raw HTML sinks, eval, child processes, database or user-controlled file paths. A script-like workload name renders as text. CSV cells starting with formula characters are prefixed.
- Secrets: a pattern search for common key formats found none. The app needs no keys.
- Outbound requests from the server: none, so SSRF does not apply.
- Prices and scores cannot be supplied through the API; unknown properties are rejected.
- Required cost case: $0.0006 per request, $0.60 per day, $18 per month, $216 per year.

## Dependencies
react and react-dom 19.2.8, zod 3.25.76, esbuild 0.28.2, tsx 4.23.12, typescript 6.0.3. A web search on esbuild, React and zod advisories found none that applies: the esbuild Windows file-read issue is fixed in 0.28.1, and the React advisories seen concern react-server-dom-* packages, which are not used. tsx and typescript were not searched. **No automated audit (`npm audit`) was possible and there is no lockfile.**
If this moves to Next.js, use patched React Server Components packages (19.2.9 or later for CVE-2026-126187).

## Open items and accepted risks
- Rate limiting is per process and per socket address. Behind a proxy all users share one limit. Use a shared limiter at the edge for production.
- TLS and HSTS must come from the host or proxy.
- The page loads Google Fonts, which reveals the visitor's IP address to Google.
- Duplicate JSON keys take the last value; query strings are ignored.
- CI actions are pinned by tag, not commit. CI has never run.
- No Git repository was present, so history was not scanned. Gitleaks was not available.
- UI files are not type-checked (React type definitions unavailable).
- Catalog prices were checked on 16 December and not rechecked in this audit.
- The hosted app is the static page only. Server fixes apply when you run the Node server.
- The audit instructions received end partway through section 17.

## Readiness
Reasonable for a public static deployment. Not ready to expose the Node API publicly until it sits behind TLS and a shared rate limiter, and dependencies have a lockfile and pass an audit.
