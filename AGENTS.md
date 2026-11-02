# Project Agents Memory & Collaboration Log

Shared memory between **Antigravity** and **Opencode**.

## 1. Operating Rules
- Follow `SKILL.md` (Ponytail: lazy senior dev mode, smallest working diff, no over-engineering).
- Update this file (`AGENTS.md`) with a concise summary after every new task/feature/fix.
- Track git checkpoints and modified files in `CHANGES.md` after changes.
- End responses with what was skipped/not checked and any critical risks.

## 2. Architecture Overview
- **Runtime**: Node.js CommonJS with Express 5 (`index.js`).
- **Deployment**: Serverless-ready on Vercel (`vercel.json`) via exported `app`. Explicit route imports in `routes/index.js` (no dynamic filesystem scanning).
- **Layering Pattern**:
  - `routes/` -> Mounts route modules, applies rate limits (`middlewares/rateLimiter.js`), cache (`middlewares/cache.js`), and schema validation (`middlewares/validate.js`).
  - `schemas/` -> Zod schemas validating `query`, `body`, and `params`.
  - `controllers/` -> Uses `asyncHandler` and returns standardized JSON via `ApiResponse.success` / `ApiResponse.error`.
  - `services/` -> Business logic, scrapers (Cheerio), and external API clients (`httpClient`). Throws operational `ApiError`.
  - `utils/` -> `apiResponse.js`, `apiError.js`, `httpClient.js`, `asyncHandler.js`, `cache.js`.
  - `config/` -> `env.js` (Zod-validated env), `rateLimit.config.js`, `cache.config.js`.

## 3. Active Endpoints
| Mount Path | Type | Handlers / Files | Upstream / Provider |
|---|---|---|---|
| `GET /` | Web / Discovery | `index.js`, `public/index.html` | Static / Local Gateway Info |
| `GET /api` | Discovery | `routes/index.js` | Returns route registry |
| `GET /api/health` | Healthcheck | `routes/health.routes.js`, `controllers/health.controller.js` | Local system & memory stats |
| `GET, POST /api/ai/chat` | AI Chat | `routes/ai.routes.js`, `controllers/ai.controller.js`, `services/ai.service.js` | Cloudflare Workers AI / DuckGPT fallback |
| `GET /api/ai/models` | Catalog | `routes/ai.routes.js`, `controllers/ai.controller.js`, `services/ai.service.js` | Static catalog of 9 supported models |
| `GET, POST /api/download/spotify` | Scraper | `routes/download/spotify.routes.js`, `controllers/download/spotify.controller.js`, `services/download/spotify.service.js` | MusicFab API |
| `GET, POST /api/download/pinterest` | Scraper | `routes/download/pinterest.routes.js`, `controllers/download/pinterest.controller.js`, `services/download/pinterest.service.js` | PinsDownload (`pinsdownload.org`) via Cheerio |
| `GET /api/patro`, `/detailed` | Scraper | `routes/patro.routes.js`, `controllers/patro.controller.js`, `services/patro.service.js` | `nepalicalendar.rat32.com` via Cheerio |

## 4. Current State & Memory
- Initial codebase analysis completed by Antigravity.
- Baseline structure and dependencies verified.
- Codebase is functional and modular.
