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
  - `utils/` -> `apiResponse.js`, `apiError.js`, `httpClient.js`, `retry.js`, `asyncHandler.js`, `cache.js`.
  - `config/` -> `env.js` (Zod-validated env), `rateLimit.config.js`, `cache.config.js`.

## 3. Active Endpoints
| Mount Path | Type | Handlers / Files | Upstream / Provider |
|---|---|---|---|
| `GET /` | Web / Discovery | `index.js`, `public/index.html` | Static / Local Gateway Info |
| `GET /api` | Discovery | `routes/index.js` | Returns route registry |
| `GET /api/download` | Discovery | `routes/index.js` | Lists download provider endpoints |
| `GET /api/health` | Healthcheck | `routes/health.routes.js`, `controllers/health.controller.js` | Local system, memory & cache stats |
| `GET, POST /api/ai/chat` | AI Chat | `routes/ai.routes.js`, `controllers/ai.controller.js`, `services/ai.service.js` | Cloudflare Workers AI / DuckGPT fallback |
| `GET /api/ai/models` | Catalog | `routes/ai.routes.js`, `controllers/ai.controller.js`, `services/ai.service.js` | Static catalog of 9 supported models |
| `GET, POST /api/download/spotify` | Scraper | `routes/download/spotify.routes.js`, `controllers/download/spotify.controller.js`, `services/download/spotify.service.js` | MusicFab API |
| `GET, POST /api/download/pinterest` | Scraper | `routes/download/pinterest.routes.js`, `controllers/download/pinterest.controller.js`, `services/download/pinterest.service.js` | PinsDownload (`pinsdownload.org`) via Cheerio |
| `GET /api/download/pinsearch` | Search / Scraper | `routes/download/pinsearch.routes.js`, `controllers/download/pinsearch.controller.js`, `services/download/pinsearch.service.js` | Pinterest `BaseSearchResource/get` (cookies from `/robots.txt`) + `BoardResource/get` numeric pin-ID resolution |
| `GET, POST /api/download/instagram` | Scraper | `routes/download/instagram.routes.js`, `controllers/download/instagram.controller.js`, `services/download/instagram.service.js` | InstaVideoDL (`instavideodl.com/api/resolve`) JSON API |
| `GET, POST /api/download/soundcloud` | Scraper | `routes/download/soundcloud.routes.js`, `controllers/download/soundcloud.controller.js`, `services/download/soundcloud.service.js` | SoundLoadMate (`soundloadmate.org/api/resolve/`) JSON API |
| `GET, POST /api/download/tiktok` | Scraper | `routes/download/tiktok.routes.js`, `controllers/download/tiktok.controller.js`, `services/download/tiktok.service.js` | ssstik.io (`POST /abc?url=dl`, HTML card) |
| `GET, POST /api/download/facebook` | Scraper | `routes/download/facebook.routes.js`, `controllers/download/facebook.controller.js`, `services/download/facebook.service.js` | fdown.net (`POST /download.php`, Cap-gated HTML panel) |
| `GET, POST /api/download/terabox` | Scraper | `routes/download/terabox.routes.js`, `controllers/download/terabox.controller.js`, `services/download/terabox.service.js` | teraboxdownloaders.com (`admin-ajax.php` `terabox_fetch`, WP nonce) |
| `GET /api/malnews` | Scraper | `routes/malnews.routes.js`, `controllers/malnews.controller.js`, `services/malnews.service.js` | myanimelist.net/news (Cheerio, axios) |
| `GET /api/patro`, `/detailed` | Scraper | `routes/patro.routes.js`, `controllers/patro.controller.js`, `services/patro.service.js` | `nepalicalendar.rat32.com` via Cheerio |
| `GET /api/spotify` | Discovery | `routes/spotify.routes.js` | Lists profile endpoints |
| `GET /api/spotify/recent` | Profile | `routes/spotify.routes.js`, `controllers/spotify.controller.js`, `services/spotify.service.js` | Stats.fm (`api-v2.stats.fm`) |
| `GET /api/spotify/top/{tracks,artists,genres}` | Profile | `routes/spotify.routes.js`, `controllers/spotify.controller.js`, `services/spotify.service.js` | Stats.fm (`api-v2.stats.fm`) |

## 4. Current State & Memory
- Initial codebase analysis completed by Antigravity.
- Baseline structure and dependencies verified.
- Codebase is functional and modular.
- OpenCode ran 3 parallel read-only audits and applied security/correctness fixes (see `CHANGES.md`).
- `npm test` now runs 20 assert-based checks across `test/selfcheck.test.js` (units) and `test/routes.test.js` (all HTTP routes), all passing.
- Added `GET /api/spotify/recent` (Stats.fm, `STATSFM_USER_ID` required only for `/api/spotify/*`; missing = 503, not a boot failure. `STATSFM_TOKEN` optional).

## 5. Task Log

### 2026-11-02 - OpenCode - audit + fixes
- Fixed Express 5 query validation: `validate` now actually replaces `req.query`/`req.params`, so trims/defaults/coercions reach controllers.
- Fixed provider allowlist bypasses: Spotify/Pinterest schemas now parse the URL host (blocks lookalike domains and non-HTTP schemes).
- Fixed AI model path injection: only `SUPPORTED_MODELS` IDs may reach the Cloudflare URL; response normalization no longer assumes a string.
- AI history strings are now item-validated; malformed JSON stays lenient.
- Cache now runs after validation, keys on sanitized data, and ignores stripped query junk; `has()` no longer corrupts hit/miss metrics.
- Rate-limit `retryAfterSeconds` now uses the real reset time; global limiter runs before body parsing.
- Production errors hide upstream 5xx details; discovery paths respect `API_PREFIX`; documented cache/Cloudflare env vars; README route instructions match the explicit registry.
- Left as-is: `patro?lang` is still ignored (single upstream source), `trust proxy` stays `1` for Vercel, cache remains per-instance/in-memory, scrapers remain selector-coupled, unused barrels/common schemas remain (removed in the later scalability pass).

### 2026-11-02 - OpenCode - Spotify recent streams
- Added `GET /api/spotify/recent` -> `routes/spotify.routes.js` -> `controllers/spotify.controller.js` -> `services/spotify.service.js`.
- Calls Stats.fm `users/{STATSFM_USER_ID}/streams/recent`; auth header only when `STATSFM_TOKEN` is set.
- Response is normalized: `userId`, `total`, and `streams[]` with `playedAt`, `platform`, clean `track` (duration formatted, Spotify URL/preview/image), `artists[]`, `album`, and parsed Spotify `context`.
- Cached for 60s with `strictLimiter`. No request params yet.
- Added a stubbed route test; `npm test` is now 7/7 passing.
- Added weekly top endpoints: `GET /api/spotify/top/tracks`, `/top/artists`, `/top/genres` (hardcoded `range=weeks`, no query params, cached 5m, same Stats.fm service/mappers). Now 8/8 tests passing.
- Added `GET /api/spotify` and `/api/spotify/` index so the mount root returns the available profile endpoints instead of 404.

### 2026-11-02 - OpenCode - Stats.fm user ID via env
- Removed the hardcoded `STATSFM_USER_ID` default; it now lives in `.env`/deployment env only.

### 2026-11-02 - OpenCode - scalability/stability/code-reuse pass
- Cache is now LRU-bounded by `CACHE_MAX_ENTRIES` (default 500), coalesces identical concurrent misses into one upstream call, sends `Cache-Control`, and honors client `Cache-Control: no-cache`.
- Production/test responses use compact JSON; static assets and CORS preflights get `max-age`; `/api/health` reports cache stats.
- Deleted dead code: `schemas/index.js`, `services/index.js`, `common.schema.js`, `patro.schema.js`, `createRateLimiter`, `ApiResponse.created`, unused `ApiError` factories, `MemoryCache.del`, and the unused `long` cache preset.
- Reused `withRetry` for both download services, one `getSection` for Stats.fm endpoints, one `download` controller handler per provider, and shared rank mapping for top entries.
- Hardened shutdown with a force-exit timeout and added `unhandledRejection`/`uncaughtException` logging.
- `npm test` = 11/11 (added bounded-cache, retry, and request-coalescing checks).

### 2026-11-02 - OpenCode - Vercel 500 fix
- Outage cause: Vercel had zero env vars; required `STATSFM_USER_ID` failed at module load → `500 FUNCTION_INVOCATION_FAILED`.
- Added `STATSFM_USER_ID` (Config) to Vercel Production, Preview, and Development.
- Made `STATSFM_USER_ID` optional at boot; Spotify service now throws a clear 503 when unset, so other routes stay up.
- Added a test-time default user id so CI without `.env` still runs; `.env.example` notes scope.
- Redeployed prod and verified `/api/health` and `/api/spotify/recent` (200, 49 streams). Commit `cd5c364`; docs `f2b0b84`.

### 2026-12-14 - OpenCode - /api/download discovery
- Added `GET /api/download` so the mount root no longer returns 404; it lists `/api/download/spotify` and `/api/download/pinterest`.
- Added a route assertion to the HTTP contract test; `npm test` = 11/11.
- Commit `3cc3552`.

### 2026-12-14 - OpenCode - full route coverage + Patro retry
- Added `test/routes.test.js`: covers static root, `/api`, `/api/download`, health, AI models/chat (GET+POST), Spotify/Pinterest downloads (GET+POST+aliases), Patro, Spotify profile, 404, malformed JSON, and upstream 502 masking.
- Added a registry check asserting every `registeredRoutes` mount is reachable (not 404/5xx).
- Patro upstream fetch now uses `withRetry` like the other scrapers.
- Route tests disable cache and raise rate limits for isolation; service stubs prevent outbound calls.
- `npm test` = 19/19. Commit `fc40e3e`.

### 2026-12-14 - OpenCode - Spotify download absolute URL fix
- MusicFab returns `download` as a relative path (`/api/spotify/audio/<id>`), so the API was returning a self-referencing URL that 404'd.
- Spotify download service now resolves provider paths against `https://musicfab.io` and only allows HTTP(S); absolute URLs pass through.
- Also switched the upstream call to the canonical trailing-slash endpoint (`/api/spotify/`), avoiding a 308 redirect.
- Added a unit test for relative, absolute, and unsafe (`javascript:`) URLs. `npm test` = 20/20. Commit `403f199`.

### 2026-12-14 - OpenCode - Instagram downloader
- Reverse engineered `instavideodl.com` in Chrome: the form calls `GET https://instavideodl.com/api/resolve?url=<instagram link>` and returns JSON (`type`, `shortcode`, `author`, `caption`, `items[]` with `kind`/`previewUrl`/`downloadUrl`, plus a `fallback` map to its own `/api/proxy`).
- No auth/cookies; `referer` header is enough. Direct `downloadUrl` CDN links return 200 for video and images (no proxy needed).
- Added `schemas/download/instagram.schema.js` (instagram.com / instagr.am + own subdomains, HTTP(S) only), `services/download/instagram.service.js` (GET resolve with `withRetry`, normalizes to `medias[]`, resolves URLs absolute, rejects empty items with 404), controller, and GET/POST + `/download` alias routes mounted at `/api/download/instagram`.
- Response shape: `platform`, `originalUrl`, `type` (primary image|video), `postType` (reel|carousel...), `shortcode`, `title`/`caption`, `author`, `thumbnail`, `downloadUrl`, `medias[]` (`type`, `width`, `height`, `duration`, `audioAvailable`, `filename`, `thumbnail`, `downloadUrl`, `coverUrl`).
- `GET /api/download` discovery now lists the Instagram endpoint. Cache 5m, strict limiter.
- Live verified reel `DgLq1WmtcAO` (1 video) and image post `Dg4Yz4CEuXT` (8-image carousel); `npm test` = 23/23.

### 2026-12-14 - OpenCode - security audit + dependency patch
- Audited for takeover/RCE paths: no `eval`, shell, file upload/write, SQL, or unsafe deserialization. Every provider URL is host-allowlisted; outbound requests go to fixed hosts; no secrets are tracked (`.env*` ignored); prototype-pollution probes (query, urlencoded, JSON) did not pollute `Object.prototype`.
- Patched 6 CVEs with non-breaking `npm audit fix`: body-parser (DoS via compressed trailing bytes), follow-redirects (credential leak on cross-origin redirect), undici, zod (memory exhaustion), qs, ip-address. `npm test` = 23/23.
- Remaining 6 moderate findings are not reachable: css-what/cheerio-select only parse our hardcoded selectors, and minimatch/nodemon are a dev tool. `--force` would downgrade cheerio to 0.22 / nodemon to 3.1.11, so it was not applied.
- Residual abuse risks (by design, not takeover): public unauthenticated AI proxy and scrapers, CORS `*`, in-memory per-instance rate limits/cache, public Stats.fm history, `/api/health` fingerprinting, AI prompts/history logged in GET URLs.
- See `CHANGES.md` for the full findings list and recommended hardening.

### 2026-12-14 - OpenCode - SoundCloud downloader
- Reverse engineered `soundloadmate.org`: form calls `POST /api/resolve/` with `{ url }` and returns JSON (`title`, `artist`, `artwork`, `duration` ms, `resourceType`, `formats[]`, `qualityLabel`, `has320Kbps`, relative `downloadUrl`, `thumbnailUrl`).
- No auth/cookies; `origin` + `referer` headers suffice. `downloadUrl` streams the real audio (`audio/mp4`, m4a) from the provider (Cloudflare worker), no proxy needed.
- Added schema (soundcloud.com subdomains + `snd.sc`, HTTP(S) only), service (`POST` with `withRetry`, maps errors, resolves provider-relative URLs), controller, and GET/POST + `/download` aliases at `/api/download/soundcloud`.
- Moved millisecond formatting to shared `utils/formatDuration.js` (also used by `services/spotify.service.js`).
- Added schema/service/route tests; live verified the user's track (`cry on cue please`, 3:38, audio/mp4 200); `npm test` = 26/26.


### 2026-12-14 - OpenCode - Remove IMDb API
- Removed the entire IMDb feature at operator request: `routes/imdb.routes.js`, `controllers/imdb.controller.js`, `schemas/imdb.schema.js`, `services/imdb/`, the `/imdb` mount in `routes/index.js`, and all IMDb tests/stubs in `test/selfcheck.test.js` + `test/routes.test.js`.
- Docs cleaned (`README.md`, this file). `npm test` = 26/26 (pre-IMDb baseline).

### 2026-12-14 - OpenCode - TikTok downloader
- Reverse engineered `ssstik.io` in Chrome: homepage inline config exposes `s_furl`/`s_tt`; the form POSTs `id`+`locale`+`tt` to `POST /<s_furl>?url=dl` (htmx, `HX-Request`) and returns an HTML result card. Tokens read fresh from the homepage per resolve.
- Video card: poster, `ssrPreview` preview URL, duration, caption, author/avatar, stats (likes/comments/shares display strings), no-watermark href (`a.without_watermark`, tikcdn signed), MP3 href (`a.music`). Photo posts: base64 `slides_data` JSON with per-slide `url`/`width`/`height`, `music`, `item_id`.
- Added schema (tiktok.com + subdomains incl. `vt.`/`vm.`, HTTP(S) only), service (Cheerio card parser, video + photo shapes, `withRetry` 3×4s), controller, and GET/POST + `/download` aliases at `/api/download/tiktok`.
- ssstik rate-limits rapid resolves with EMPTY bodies (~5-8s cooldown); empty responses are retryable plain errors while rendered error pages 404 immediately (bogus/private -> 404).
- Response: `platform`, `originalUrl`, `id`, `type` (video|photo), `title`/`caption`, `author{username,avatar}`, `thumbnail`, `duration`, `downloadUrl` (no-watermark / first slide), `mp3Url`, `previewUrl`, `stats`, `medias[]`.
- Discovery lists the TikTok endpoint. Cache 5m, strict limiter.
- Live verified video `7715698835703745799` (@Only_editz1, 00:21, no-watermark + MP3 200) and photo post `7717309680585805078` (3 slides); `npm test` = 29/29.

### 2026-12-14 - OpenCode - Facebook downloader
- Reverse engineered `fdown.net`: form POSTs `URLz` + `cap-token` to `POST /download.php`; the token comes from fdown's Cap instance (`challenge.fdown.net/1b04fd1acf/`): `challenge?wasm=0` returns 80× `sha256-pow` + 1× `instrumentation` (base64 raw-deflate JS blob), `redeem` exchanges solutions for the token.
- Solver (Node, no browser): PoW = find nonce with `SHA256(salt+nonce)` matching target bits; instrumentation `state` recomputed per challenge by executing the blob's seed segment in a `vm` fake-DOM and applying its hash/XOR constants over a captured clean-browser fingerprint (`wa: 0` for the `?wasm=0` variant — `wa: 1`/missing fails redeem with `instr_wasm_available`).
- Cloudflare trap found by wire capture: cheerio requires npm undici, whose default Agent lacks `h2` in ALPN; fdown's CF bot fight 403s a Chrome UA without h2. Fix: pass an explicit `new Agent({ allowH2: true })` dispatcher on every fdown fetch (also why axios never works here).
- Added schema (facebook.com subdomains + `fb.watch`, HTTP(S) only), service (Cap solve + Cheerio ``#sdlink`/`#hdlink` panel parser, `withRetry` 2×3s, exhausted failures → 502), controller, GET/POST + `/download` aliases at `/api/download/facebook`.
- Response: `platform`, `originalUrl`, `type: video`, `title`, `description`/`caption`, `duration`, `thumbnail`, `downloadUrl` (HD first), `medias[]` (`type`, `quality` from fbcdn `tag`, `downloadUrl`, `thumbnail`).
- Discovery lists the Facebook endpoint. Cache 5m, strict limiter.
- Live verified share link `19Y4N7JM44` ("Iraq Lobster", 00:59, HD+SD fbcdn MP4s); `npm test` = 32/32.
- Production note: endpoint 502'd on Vercel's Node 24 runtime even with correct code — Node 24's OpenSSL ClientHello (no MLKEM768 groups, different sigalgs/extension order) trips fdown's Cloudflare bot fight regardless of fetch/Agent pairing. Fix: `engines.node: 26.x` in `package.json` (prod now v26.15.0, matches local) + service uses npm undici `fetch`+`Agent({allowH2:true})` as a consistent pair. Verified live on `api.samirbadaila.com.np` (title/duration/HD+SD, media range-GET 206).

### 2026-12-14 - OpenCode - TeraBox downloader
- Reverse engineered `teraboxdownloaders.com` in Chrome + server-side: homepage embeds `terabox_ajax` WP nonce; widget POSTs `action=terabox_fetch` (+`nonce`, `url`) to `wp-admin/admin-ajax.php` and renders `files[]` (`name`, `size`, `quality`, `duration` seconds, `download_url`, `zip_url`, `thumbnail_url`, `stream_urls`, `subtitle_url`, `path`), `folders[]`, `has_more`/`next_page`. Other actions (`terabox_browse`/`terabox_scan`) intentionally not exposed.
- Added schema (`terabox.com`/`terabox.app`/`1024terabox.com`/`freeterabox.com`/`mirrobox.com`/`nephobox.com`/`tibibox.com` + subdomains, HTTP(S) only), service (fresh nonce per resolve, one cache-busted nonce refresh+retry on "security check" like the site JS, `withRetry` 2×1s, provider error payload -> 404, exhausted transient -> 502), controller, GET/POST + `/download` aliases at `/api/download/terabox`.
- Response: `platform`, `originalUrl`, `type` (first file), `title`, `totalFiles`, `totalSize`, `thumbnail`, `duration`, `downloadUrl` (first file), `files[]` (`name`, `type`, `extension`, `size`, `quality`, `duration`/`durationSeconds`, `thumbnail`, `downloadUrl`, `streamUrls`, `subtitleUrl`, `zipUrl`, `path`, `folder`), `folders[]`, `hasMore`, `nextPage`.
- Discovery lists the TeraBox endpoint. Cache 5m, strict limiter.
- Live verified `1024terabox.com/s/1aoeT4RfIF0ARrYLHjFL0nA` ("...gas ngentot.mp4.mp4", 27.85 MB, 720, 4:09; download_url range-GET 206 video/mp4, stream is HLS m3u8); `npm test` = 35/35.
- Root listing only: no folder browse/scan or pagination following (`hasMore`/`nextPage`/`folders` surfaced). Bogus shares return the provider's misleading "all API keys reached their limit" error payload, mapped to 404.
- Production verified live on `api.samirbadaila.com.np` (Node 26): sample link returns 200 in ~2s, download range-GET 206 `video/mp4`. Commit `2a08d6e`.

### 2026-12-21 - OpenCode - MyAnimeList news (`/api/malnews`, not download category)
- Ported `notsopreety/malnews-scraper` scraper for `https://myanimelist.net/news` into the API, mounted like `/api/ai` (not `/api/download`).
- `GET /api/malnews` (`?page=N`, defaults to 1) → paginated news listing (`items[]`, `pagination`).
- `GET /api/malnews/:id` → single article (`title`, `author`, `time`, `image`, `content`).
- `GET /api/malnews/:id?type=md` → article content converted to markdown (`content_type: markdown`) via a small dependency-free HTML→markdown converter.
- Schema: `malNewsListSchema` (page coerced to >=1, default 1), `malNewsIdSchema` (positive numeric id). Cache 1m (short preset), strict limiter.
- Time parsing handles both layouts: list `"TIME by AUTHOR"` and article `"by AUTHORTIME | COMMENTS"`.
- Live verified page 2 (20 items, time "Dec 18, 2:06 AM") + article (time no longer null) + markdown variant against real myanimelist.net; `npm test` = 38/38.

### 2026-12-22 - OpenCode - Pinterest image search (`/api/download/pinsearch`)
- Reverse engineered Pinterest search in Chrome: page primes session cookies, then `POST https://www.pinterest.com/resource/BaseSearchResource/get/` with form `source_url` + JSON `data` (`options.query`, `scope: "pins"`, `page_size`, `bookmarks: []`) and `x-csrftoken` / cookie headers.
- Added `GET /api/download/pinsearch?keywords=...&limit=...`: `keywords` required (trimmed, 1–200 chars), `limit` optional int 1–100 default `30`; strict limiter, cache 5m; discovery lists the endpoint.
- Service primes cookies from `https://www.pinterest.com/robots.txt` (cheap small response) per resolve, retries transient failures via `withRetry`, and normalizes results to `{ platform, keywords, limit, total, images[] }` with `id`, `title` (fallback `auto_alt_text`), `description`, `image` (orig), `thumbnail` (236x), dimensions, `pinUrl`, HTTP(S) `link`, and `author { username, fullName, avatar }`; invalid/non-image results are dropped and URLs restricted to HTTP(S).
- Tests: schema validation, service request/cookie/normalization/empty/malformed handling, route success + validation, discovery list. `npm test` = 41/41.
- Live verified default `keywords=ceramics`: 200, 30 images, first image HEAD 200 `image/jpeg`; missing keywords -> 400. Initially single page only (no bookmark pagination).
- Fixed `pinUrl`: anonymous search returns opaque `e1_*` IDs which 404 on `/pin/<id>/`; each opaque result's `image_signature` is now resolved to its numeric pin ID via `BoardResource/get` (`board.pins(limit:N),pin.{id,image_signature}`, capped at 500 pins, 16 concurrent board lookups). Numeric IDs pass through; `id` + `pinUrl` are the resolved numeric ID. Unresolved/image-less pins are dropped; bookmark pagination (max 3 pages, first page over-fetches 1.35×) refills up to `limit`; board lookup errors don't fail the search. `npm test` = 42/42.
- Live verified `ceramics`/`cats`/`home decor`: all returned IDs numeric/unique, sample numeric `/pin/<id>/` pages 200 with real SSR titles (no `PinNotFound`); bypasses logged-out lockdown since board lookup exposes numeric pins.
