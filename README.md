# TokenPilot: LLM Cost Optimizer

The smarter way to optimize AI costs. Describe a workload and TokenPilot finds the cheapest model that meets its requirements, and shows why.

## Features
- Cost per request, day, month and year, with budget use and savings against a baseline
- Recommendation with the reason every other model was excluded
- Model catalog and side-by-side comparison across six providers
- Approximate token estimate, saved history, CSV and JSON export, light and dark themes

Prices are a snapshot checked on 16 December 2026. Confirm them on the provider's page before committing spend.

## Requirements
- Node.js 22 or later; packages are listed in `package.json`
- Python 3 and `requirements.txt`, only for the browser tests
- No API keys or database

## Run locally
    npm install
    npm run build     # writes dist/index.html
    npm start         # app and API on http://127.0.0.1:3000

## Test
    npm test                              # unit and API tests
    npm run typecheck
    pip install -r requirements.txt
    playwright install chromium
    npm run test:e2e                      # build first

## Deploy to Vercel
1. In Vercel choose **Add New > Project** and import this repository.
2. Keep the settings from `vercel.json` (build `npm run build`, output `dist`).
3. Select **Deploy**.

This deploys the web app, which does all calculations in the browser. The Node API in `server/` is **not** deployed: it needs a shared rate limiter before it is exposed publicly.

## API (local server)
- `GET /api/health`
- `GET /api/models`
- `POST /api/analyze` (JSON workload, see `src/types`)
- `POST /api/estimate-tokens` (JSON `{"text": "..."}`)

## Layout
    src/lib        cost, recommendation, token and storage logic
    src/app        React pages
    src/data       model catalog
    server         local API
    tests          unit, API and browser tests
    docs           security audit, threat model, API inventory, decisions

## Known limits
This is a React single-page app bundled with esbuild, not Next.js. There is no lockfile yet: run `npm install` and commit `package-lock.json`. See `docs/DECISIONS.md` and `docs/SECURITY_AUDIT.md`.
