# Threat model (STRIDE)

**Assets:** correct prices and recommendations, service availability, users' prompts and saved analyses.
**Entry points:** five HTTP routes, form fields, browser storage, URL hash, the catalog file.
**Trust boundaries:** network to Node server; browser storage to app; repository and build to published page; page to Google Fonts.

| Category | Threat | Mitigation | Residual risk |
|---|---|---|---|
| Spoofing | Forged client identity to evade limits | Forwarding headers ignored | Many addresses can still spread load |
| Tampering | Client supplies prices or scores to the API | Strict schema; catalog is server-side | Users can edit their own local scores |
| Tampering | Damaged or edited browser storage | Per-field validation | A user can alter their own history |
| Tampering | Wrong catalog data | Integrity test, source links, dates | Prices go stale |
| Tampering | Export used for formula injection | CSV cells neutralised | Low |
| Repudiation | No audit trail | Nothing billable or administrative exists; failures are logged without bodies | No access log |
| Information disclosure | Prompts retained | Not stored, not sent | Held in page memory while open |
| Information disclosure | Error details or stack traces | Fixed error messages | Low |
| Information disclosure | Third-party font requests | Accepted | IP visible to Google |
| Denial of service | Large bodies, lists, floods, slow requests | Size and list caps, rate limit, timeouts, connection cap | Needs edge protection |
| Elevation of privilege | Admin or cross-user access | No accounts, admin functions or shared data | Revisit if authentication is added |

## OWASP API Top 10 (2023)
1, 2, 5: N/A, no user resources, login or privileged functions. 3: strict schema, public fields only. 4: fixed (F2, F3). 6: N/A, no billable flow. 7, 10: N/A, no outbound calls. 8: fixed (F11). 9: inventory in API_AUDIT.md.

## Authentication and AI risks
Authentication is unnecessary: the optimizer is public, stores nothing on the server and cannot spend money. No model is executed, so prompt injection, excessive agency and unsafe model output do not apply.
