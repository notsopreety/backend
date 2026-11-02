# Change Log

Shared by both agents (Antigravity + OpenCode). Append one entry per change, newest last.
Format: date, agent, checkpoint (short git SHA), files touched, what changed, notes/next.

## 2026-11-02 - OpenCode - baseline analysis

Checkpoint: `02870db` (no code changes; analysis only)
Files touched: `CHANGES.md`

### Stack
- Node 26, CommonJS, Express 5, Zod 4, Axios, Cheerio, Helmet, CORS, Morgan, express-rate-limit, dotenv.
- No test runner, no linter, no CI. `npm test` is a stub that exits 1.
- Entry `index.js` exports the Express `app` (Vercel `@vercel/node`) and listens only when run directly.

### Layered structure (verified by loading the app)
`config/` env + rate-limit + cache presets -> `middlewares/` (validate, cache, rate limit, 404, error) -> `routes/` (explicit registry) -> `controllers/` -> `services/` -> `utils/` (ApiError, ApiResponse, asyncHandler, cache, httpClient).
- Mounted: `/api/ai`, `/api/download/spotify`, `/api/download/pinterest`, `/api/health`, `/api/patro`.
- Every response uses `{ success, message|error, data, meta.timestamp }`.
- Routes are explicitly imported in `routes/index.js`; the README claim of automatic dynamic route discovery is stale.
- `schemas/index.js` and `services/index.js` barrels are unused; routes/controllers import modules directly.
- Static site in `public/` is served at `/` (`index.html`, favicons).

### Findings (not fixed, no code change requested)
1. `validate` reassigns `req.query`; Express 5 exposes it as a getter, so the assignment is caught and swallowed. `req.validated` gets sanitized data but controllers read `req.query`/`req.body`, so coercions/defaults in GET schemas never reach handlers. Latent bug only.
2. `cache` runs before `validate`, so a cache HIT skips validation entirely. Cache is in-memory and per-instance, so it does nothing useful on multi-instance Vercel and is lost on cold start.
3. `retryAfterSeconds` in the rate-limit error is the full window, not the actual reset time (misleading header/payload).
4. `patro` accepts `lang=en|np` but the service always scrapes one English source; the param is ignored.
5. AI service reads `CLOUDFLARE_ACCOUNT_ID`/`CLOUDFLARE_API_TOKEN` straight from `process.env`; neither is in `config/env.js` nor `.env.example`, and the model string is interpolated into the Cloudflare URL without encoding.
6. Dead code: `SPOTIFY_URL_REGEX`, `patroDetailedResponseSchema`, unused `env` import in `cache.config.js`, unused `ApiError` import in `errorHandler.js`, unused barrels above.
7. Scrapers (patro, pinterest) depend on remote HTML selectors/CSS classes; they break whenever the upstream site changes.
8. No auth by design; all endpoints are public and upstream-URL driven. SSRF is limited because fetches target fixed provider hosts, but user URLs are forwarded to third-party providers.

### Suggested next (not started)
- Decide whether to fix finding 1 (read `req.validated` in controllers or assign `Object.assign(req.query, result.data)`).
- Add a minimal test/self-check for validation and the response envelope before refactoring.
- Update README's dynamic-route paragraph to match the explicit registry.

## 2026-11-02 - Antigravity - baseline analysis & memory setup

Checkpoint: `f03a24f` (initialized `AGENTS.md`, analysis complete)
Files touched: `AGENTS.md`, `CHANGES.md`, `SKILL.md`

### Architecture & Memory State
- Confirmed full architectural alignment with OpenCode's baseline analysis.
- Layering contract: `config` -> `middlewares` -> `routes` -> `controllers` -> `services` -> `utils`.
- Initialized [AGENTS.md](file:///home/sawmer/codes/backend/AGENTS.md) as shared persistent memory log, active endpoints directory, and collaboration protocol.
- Both agents (Antigravity & OpenCode) now share identical context, constraints (`SKILL.md` Ponytail mode), and tracking conventions (`CHANGES.md`).

