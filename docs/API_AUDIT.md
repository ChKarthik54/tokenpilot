# API inventory

No authentication or authorization: all data is public catalog data or computed from the request. Nothing is stored server-side and no external service is called.

| Route | Method | Purpose | Request | Success response | Errors | Tests |
|---|---|---|---|---|---|---|
| / | GET, HEAD | The app | none | HTML | 405, 429, 500 | page served |
| /api/health | GET, HEAD | Liveness | none | {status, catalogVersion} | 405, 429 | success, methods |
| /api/models | GET, HEAD | Catalog | none | {catalogVersion, models} | 405, 429 | success |
| /api/analyze | POST | Cost and recommendation | Workload (strict) | Analysis | 400, 405, 413, 415, 429, 500 | success, invalid, lists |
| /api/estimate-tokens | POST | Approximate tokens | {text} | TokenEstimate | 400, 405, 413, 415, 429, 500 | success, invalid, UTF-8 |

OPTIONS returns 204 with Allow; no CORS headers are sent, so browsers block cross-origin reads. Unknown routes return 404.
Not present: /api/estimate, /api/recommend, benchmarking, authentication or admin routes.

## Error contract
    { "error": { "code": "...", "message": "...", "details": [ { "field": "...", "message": "..." } ] } }
Codes: bad_request, invalid_request, invalid_json (400), not_found (404), method_not_allowed (405), payload_too_large (413), unsupported_media_type (415), rate_limited (429, with Retry-After), internal_error (500). 422 is not used.

## Limits
Body 1,000,000 bytes; text and prompt 200,000 characters; name 80; input tokens and cached tokens 10,000,000; output tokens 2,000,000; requests per day 100,000,000,000; operating days 1-31; providers 6; capabilities 3; model ids 100.
Required fields and enums are defined in src/lib/validators.ts. Response size is bounded by the catalog. Numeric output is JSON numbers computed from exact integers.
