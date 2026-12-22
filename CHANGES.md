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


## 2026-11-02 - OpenCode - audit + security/correctness fixes

Checkpoint: `0d0652a` (fixes committed here; this log entry is the follow-up docs commit)
Files touched: `AGENTS.md`, `.env.example`, `README.md`, `index.js`, `config/{env,cache.config,rateLimit.config}.js`, `middlewares/{validate,cache,errorHandler}.js`, `routes/index.js`, `routes/patro.routes.js`, `routes/download/{spotify,pinterest}.routes.js`, `schemas/{ai.schema.js,download/spotify.schema.js,download/pinterest.schema.js}`, `services/{ai.service.js,download/spotify.service.js}`, `utils/cache.js`, `package.json`, `test/selfcheck.test.js`

### Fixed
1. Express 5 validation: `validate` now uses `Object.defineProperty` for `query`/`params`, so sanitized/coerced values actually reach controllers (trim/defaults were previously lost).
2. Provider allowlists: Spotify and Pinterest schemas parse `new URL()` and check HTTP(S) + exact/known hosts, blocking `open.spotify.com.evil.com`, `pinterest.com.evil.com`, `pinterest.evil.com`, `ftp://`, and brand-in-query tricks.
3. AI SSRF/path injection: `model` must match `SUPPORTED_MODELS` before it is interpolated into the Cloudflare `/ai/run/{model}` URL.
4. AI robustness: history strings are parsed then item-validated via `pipe`; malformed JSON stays lenient; response text is coerced to string before regex.
5. Cache: runs after validation, keys on sanitized data (junk query params no longer fragment it), reads `noCache` from the raw URL, and `X-No-Cache` is CORS-allowed. `MemoryCache.has()` no longer moves hit/miss counters.
6. Rate limit: `retryAfterSeconds` uses the actual reset time; global limiter now runs before JSON/urlencoded parsing.
7. Errors: production hides upstream 5xx `details` and non-operational error codes. Removed unused `ApiError` import.
8. Config/docs: added `CACHE_ENABLED`, `CACHE_DEFAULT_TTL_SECONDS`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` to `env.js`/.env.example; discovery paths honor `API_PREFIX`; README now documents the explicit route registry and correct file paths.
9. Tests: added `test/selfcheck.test.js` (6 checks) and `npm test` now runs `node --test`; all pass.

### Left as-is
- `patro?lang` is still ignored (only one upstream source; no translation implemented).
- `trust proxy` remains hardcoded to `1` (correct for Vercel; direct/bare deployments can still spoof `X-Forwarded-For`).
- In-memory cache is per-instance and lost on cold start.
- Scrapers remain coupled to upstream HTML selectors.
- Unused barrels (`schemas/index.js`, `services/index.js`) and unused `common.schema.js`/`patroDetailedResponseSchema`/`createRateLimiter` remain.

## 2026-11-02 - OpenCode - Spotify recent streams

Checkpoint: `1fe51d9` (feature commit; this log entry is the follow-up docs commit)
Files touched: `routes/spotify.routes.js`, `controllers/spotify.controller.js`, `services/spotify.service.js`, `routes/index.js`, `config/env.js`, `.env.example`, `README.md`, `AGENTS.md`, `test/selfcheck.test.js`

### Added
- `GET /api/spotify/recent`: calls Stats.fm `users/{STATSFM_USER_ID}/streams/recent`, sends `Authorization: Bearer <STATSFM_TOKEN>` only when the token is configured, cached 60s, strict rate limit.
- Response is normalized, no Stats.fm payload leakage:
  `{ userId, total, streams: [{ playedAt, platform, track: { id, name, durationMs, duration, explicit, spotifyId, spotifyUrl, previewUrl, image }, artists: [{ id, name, image }], album: { id, name, image } | null, context: { type, id, spotifyUrl } | null }] }`
- Env: `STATSFM_USER_ID` (defaults to the given user) and optional `STATSFM_TOKEN`.
- Test: stubbed Stats.fm response verifies the route and mapping without outbound calls. `npm test` = 7/7.

### Verified
- Live service call returned 49 recent streams; first mapped item has formatted duration (`2:50`), track Spotify URL, artists, album, and artist context URL.
- No pagination/query params yet; `limit` is ignored by Stats.fm's recent endpoint.

## 2026-11-02 - OpenCode - Spotify weekly top

Checkpoint: `751fb16` (feature commit; this log entry is the follow-up docs commit)
Files touched: `routes/spotify.routes.js`, `controllers/spotify.controller.js`, `services/spotify.service.js`, `README.md`, `AGENTS.md`, `test/selfcheck.test.js`

### Added
- `GET /api/spotify/top/tracks` - top weekly tracks
- `GET /api/spotify/top/artists` - top weekly artists
- `GET /api/spotify/top/genres` - top weekly genres (includes preview artists)
- No range query: Stats.fm is always called with `range=weeks`; response has no `range` field.
- Cached 5m, strict rate limit, same optional `STATSFM_TOKEN` auth as `/recent`.

### Response shapes
- Tracks: `{ userId, total, tracks: [{ position, streams, indicator, track, artists, album }] }`
- Artists: `{ userId, total, artists: [{ position, streams, indicator, id, name, image, followers, genres, popularity, spotifyId, spotifyUrl }] }`
- Genres: `{ userId, total, genres: [{ position, streams, indicator, genre, artistCount, artists: [...] }] }`
- Shared mappers (`mapTrack`, `mapArtist`, `mapAlbum`) keep `/recent` and top output consistent; raw Stats.fm fields are not leaked.

### Verified
- Live calls: tracks 50, artists 5, genres 8.
- Stubbed tests cover all three routes and assert every upstream URL uses `?range=weeks`. `npm test` = 8/8.

## 2026-11-02 - OpenCode - Spotify route index

Checkpoint: `42bf266` (fix commit; this log entry is the follow-up docs commit)
Files touched: `routes/spotify.routes.js`, `test/selfcheck.test.js`, `README.md`, `AGENTS.md`

### Fixed
- `GET /api/spotify/` (and `/api/spotify`) no longer returns 404. The mount root now returns `data.endpoints` with `/recent`, `/top/tracks`, `/top/artists`, `/top/genres`.
- Added assertions for both `/api/spotify/` and `/api/spotify`; `npm test` = 8/8.

## 2026-11-02 - OpenCode - Stats.fm user ID via env

Checkpoint: `4331af8` (feature commit; this log entry is the follow-up docs commit)
Files touched: `config/env.js`, `.env` (gitignored), `AGENTS.md`

### Changed
- `STATSFM_USER_ID` no longer has a hardcoded default in code; it is required and read from `.env` / deployment env.
- Added `STATSFM_USER_ID=31rwpif76pzrubo24c2imywnyisu` and empty `STATSFM_TOKEN=` to the local `.env`.
- `.env.example` already documents both keys.
- `npm test` = 8/8.

## 2026-11-02 - OpenCode - deploy fix + Vercel env
Checkpoint: `cd5c364` (fix commit; this log entry documents env/config + prod verification)
Files touched: `config/env.js`, `services/spotify.service.js`, `test/selfcheck.test.js`, `.env.example`

### Fixed
- Env: `STATSFM_USER_ID` is now optional at boot (Zod `.optional()`); missing value does not crash module load on serverless cold starts.
- Guard: `SpotifyService.getItems` throws `ApiError(503, "Spotify profile is not configured (STATSFM_USER_ID missing)")` when unset; production error handler masks upstream details while returning a clear operational message.
- Tests: `test/selfcheck.test.js` sets `process.env.STATSFM_USER_ID ||= "test-user"` before requiring the app so CI without `.env` stays self-contained.
- Docs: `.env.example` clarifies `STATSFM_USER_ID` is required for `/api/spotify/*` and `STATSFM_TOKEN` optional.

### Vercel
- Added `STATSFM_USER_ID` (Config) to Vercel environments: Production, Preview, Development via `vercel env add`.
- Redeployed production (`vercel --prod`) as `backend-5fszsllqg-notsopreetys-projects.vercel.app`, aliased to `https://api.samirbadaila.com.np` (Deployment Protection enabled; checked via `vercel curl`).
- Verified: `GET /api/health` → 200 with cache stats; `GET /api/spotify/recent` → 200 normalized (49 streams). `GET /api/spotify/top/tracks|artists|genres` → 200 (50/5/8 items) via `vercel curl`.

## 2026-12-14 - OpenCode - /api/download discovery
Checkpoint: `3cc3552`
Files touched: `routes/index.js`, `test/selfcheck.test.js`, `AGENTS.md`, `CHANGES.md`

### Added
- `GET /api/download` returns the available download provider endpoints instead of `404 Route not found`.
- Response: `{ endpoints: ["/api/download/spotify", "/api/download/pinterest"] }` (uses `API_PREFIX`).
- HTTP contract test asserts the index returns 200 and includes the Spotify download endpoint.

### Verified
- `npm test` = 11/11.

## 2026-12-14 - OpenCode - full route coverage + Patro retry
Checkpoint: `fc40e3e`
Files touched: `test/routes.test.js` (new), `services/patro.service.js`, `AGENTS.md`, `CHANGES.md`

### Added
- `test/routes.test.js` exercises every HTTP route:
  - static `/` (HTML + `?json=true`), `/api`, `/api/download`, `/api/health`
  - `/api/ai`, `/api/ai/models`, `/api/ai/chat` (GET + POST)
  - Spotify and Pinterest downloads (GET + POST + `/download` aliases)
  - `/api/patro` and `/api/patro/detailed`
  - `/api/spotify` index, `/recent`, `/top/tracks`, `/top/artists`, `/top/genres`
  - 404 envelope, malformed JSON (`INVALID_JSON`), and masked upstream `502`
- A registry assertion proves every `registeredRoutes` mount is reachable.
- Service stubs prevent real upstream calls; cache is disabled and rate limits raised for test isolation.

### Changed
- Patro scraper now uses the shared `withRetry` helper, matching the Spotify/Pinterest download services.

### Verified
- `npm test` = 19/19 (8 new route tests + 11 existing unit/contract tests).

## 2026-12-14 - OpenCode - Spotify download absolute URL fix
Checkpoint: `403f199`
Files touched: `services/download/spotify.service.js`, `test/selfcheck.test.js`, `AGENTS.md`, `CHANGES.md`

### Fixed
- MusicFab returns `metadata.download` as a provider-relative path like `/api/spotify/audio/<id>`. The API echoed it verbatim, so clients requested `/api/spotify/audio/<id>` on this API and got 404.
- `downloadUrl` is now resolved against `https://musicfab.io`; absolute HTTP(S) URLs pass through, unsafe schemes become `null`.
- Upstream call switched to the canonical `/api/spotify/` endpoint to skip a 308 redirect.

### Verified
- Live call returns `https://musicfab.io/api/spotify/audio/<id>`; following it yields `200 audio/mpeg` (one upstream 308 to the trailing-slash path).
- `npm test` = 20/20 (added relative/absolute/unsafe URL assertions).

## 2026-12-14 - OpenCode - Instagram downloader
Checkpoint: `2a0f3d5`
Files touched: `schemas/download/instagram.schema.js`, `services/download/instagram.service.js`, `controllers/download/instagram.controller.js`, `routes/download/instagram.routes.js` (all new), `routes/index.js`, `test/selfcheck.test.js`, `test/routes.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Added
- `GET|POST /api/download/instagram` (+ `/download` aliases) backed by `https://instavideodl.com/api/resolve?url=...`.
- Supports reels/videos and single or carousel image posts; returns normalized `medias[]` plus a primary `downloadUrl`.
- Response: `{ platform, originalUrl, type, postType, shortcode, title, caption, author: { username, name, avatar }, thumbnail, downloadUrl, medias: [{ type, width, height, duration, audioAvailable, filename, thumbnail, downloadUrl, coverUrl }] }`.
- URLs are resolved absolute and restricted to HTTP(S); empty `items` returns 404.
- Schema allowlists `instagram.com` / `instagr.am` and their subdomains, blocking lookalikes and non-HTTP schemes.
- Discovery endpoint now lists `/api/download/instagram`; cache 5m; strict limiter; `withRetry` for transient upstream errors.
- Tests: schema allow/deny, service normalization (video carousel item with unsafe URL, empty items), and HTTP routes GET/POST + aliases + lookalike rejection.

### Verified
- Live: reel `DgLq1WmtcAO` → 1 video media; carousel post `Dg4Yz4CEuXT` → 8 image medias; direct CDN URL returned `200 video/mp4`.
- `npm test` = 23/23.

### Notes / risks
- Provider JSON may change without notice; only `items[]`, `type`, `shortcode`, `author`, `caption` are relied on.
- Direct Instagram CDN URLs are time-limited (`oe=`), so downloaded/cached links expire (cache is only 5m).

## 2026-12-14 - OpenCode - security audit + dependency patch
Checkpoint: `d70a5bf`
Files touched: `package-lock.json`, `AGENTS.md`, `CHANGES.md`

### Fixed
- `npm audit fix` (non-breaking) patched: `body-parser` DoS via compressed trailing bytes, `follow-redirects` cross-origin credential leak (axios dependency), `undici` (multiple), `zod` memory exhaustion, `qs`, `ip-address`.
- High-severity audit findings: 4 -> 0. `npm test` = 23/23.

### Audit result (no server-takeover path found)
- No `eval`, `child_process`, file upload/write, SQL, or unsafe deserialization in the app.
- Outbound HTTP goes to fixed provider hosts; user URLs are host-allowlisted (Spotify/Pinterest/Instagram), so no user-controlled SSRF.
- No secrets tracked: `.env*` is gitignored and was never committed; `.env.example` has placeholders only.
- Prototype-pollution probes via query string, urlencoded body, and JSON body did not affect `Object.prototype`.
- Validation runs before cache; cache keys use the validated payload; cached routes expose only public provider data.
- Production error handler masks 5xx details and stacks (development only).

### Not fixed (risk accepted or product decision)
- `GET|POST /api/ai/chat` is unauthenticated and forwards prompts of up to 1 MB; anyone can use it as a free LLM proxy and burn Cloudflare/DuckGPT quota. Recommend an API key and max prompt/history lengths.
- Download scrapers are unauthenticated and can be driven at will; Vercel IP reputation and upstream rate limits are the only brakes. Rate limits/cache are in-memory per instance, so they multiply across instances and reset on cold starts.
- CORS is `*`, so any website can trigger those requests from a visitor's browser.
- `/api/spotify/*` publishes the configured user's listening history by design.
- `/api/health` exposes environment, Node version, memory and cache stats (fingerprinting).
- `GET /api/ai/chat` puts prompts/history in the URL, which morgan/Vercel logs record (privacy).
- `trust proxy 1` lets a directly exposed origin spoof `X-Forwarded-For` and bypass rate limits; fine behind Vercel.
- `NODE_ENV` defaults to `development`; a deployment that forgets to set it would leak stack traces/upstream details.
- Provider-returned media URLs are echoed. Spotify/Instagram enforce HTTP(S); Pinterest returns raw `href`/`src` and could pass `javascript:` through if that provider is compromised.
- Remaining audit moderates are unreachable (hardcoded Cheerio selectors, dev-only nodemon); the suggested fix is a breaking downgrade, so it was skipped.

## 2026-12-14 - OpenCode - SoundCloud downloader
Checkpoint: `c7f0959`
Files touched: `schemas/download/soundcloud.schema.js`, `services/download/soundcloud.service.js`, `controllers/download/soundcloud.controller.js`, `routes/download/soundcloud.routes.js`, `utils/formatDuration.js` (all new), `services/spotify.service.js`, `routes/index.js`, `test/selfcheck.test.js`, `test/routes.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Added
- `GET|POST /api/download/soundcloud` (+ `/download` aliases) backed by `https://soundloadmate.org/api/resolve/` (JSON API, no auth).
- Response: `platform`, `originalUrl`, `title`, `artist`, `durationMs`, `duration` (`m:ss`), `thumbnail`, `quality`, `formats[]`, `has320Kbps`, `downloadUrl`, `thumbnailUrl`.
- Schema allowlists `soundcloud.com` and its subdomains plus `snd.sc`; rejects lookalikes and non-HTTP(S) schemes.
- Discovery endpoint now lists `/api/download/soundcloud`; cache 5m; strict limiter; `withRetry` for transient upstream errors.

### Changed
- Extracted `formatDuration` into `utils/formatDuration.js`; `services/spotify.service.js` now imports it.

### Notes
- `downloadUrl` is a provider-relative path (`/api/download?url=...`); resolved against `https://soundloadmate.org` and the trailing slash added to skip the provider's 308. It streams `audio/mp4` (`.m4a`) directly.
- Profiles/sets return provider `502 UPSTREAM_UNAVAILABLE`; surfaced as a 502 (retryable), not silently mapped to a track.
- Live verified `https://soundcloud.com/boljani/cryoncueplease` -> `cry on cue please` / JANI / 3:38; media URL returned 200 `audio/mp4`.
- `npm test` = 26/26.

## 2026-12-14 - OpenCode - IMDb title details API
Checkpoint: `f151e36`
Files touched: `schemas/imdb.schema.js`, `services/imdb.service.js`, `controllers/imdb.controller.js`, `routes/imdb.routes.js` (all new), `routes/index.js`, `test/selfcheck.test.js`, `test/routes.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Added
- `GET /api/imdb/title/:id` (`tt\d{7,10}` only) -> schema -> controller -> `services/imdb.service.js`.
- Mirrors the IMDb web app's own GraphQL call (`https://api.graphql.imdb.com/`) with `x-imdb-client-name: imdb-web-next` plus origin/referer/locale headers. One query fetches everything in a single round trip.
- Response sections: `source`/`id`/`url`, `title`/`originalTitle`, `type` (flags), `isAdult`, `year`/`endYear`/`releaseDate`, `runtime`, `certificate`, `rating` (score, votes, rank, popularity, rank change), `genres`, `plot`, `poster`, `images`, `posters` (localized), `countries`, `languages`, `keywords`, `credits` (30 with characters), `principalCredits`, `companies`, `technical` (aspect ratios/color/sound), `boxOffice` (budget, domestic, worldwide, opening weekend), `awards`, `similarTitles` (12), `trivia`, `goofs`, `quotes`, `faqs`, `soundtrack`, `akas`, `filmingLocations`, `episodes` (seasons + first 100 episodes).
- Discovery `GET /api/imdb` lists the title endpoint; cache 5m, strict limiter, `withRetry`; GraphQL errors -> 502, unknown/missing title -> 404.

### Notes
- IMDb's HTML and `_next/data` endpoints sit behind an AWS WAF challenge from the server; the documented public GraphQL endpoint is the only stable server-side path.
- Live verified `tt1375666` (Inception, 30 cast, 533 images, ~39 KB) and `tt0903747` (Breaking Bad, 5 seasons, 62 episodes, ~44 KB).
- Limits: cast/companies capped at 30, images/posters 24, keywords 50, trivia/goofs/quotes/FAQs/soundtrack 10 each (totals returned), series episodes first 100. Full pages would need extra paged endpoints.
- Legal: IMDb's API response states public/commercial use of its data is not allowed; shipping this on a public movie site is the operator's risk. TMDB is the licensed alternative.
- `npm test` = 29/29.

## 2026-12-14 - OpenCode - IMDb genre + chart routes
Checkpoint: `664713e`
Files touched: `services/imdb/{queries,mappers,service,genres}.js`, `schemas/imdb.schema.js`, `controllers/imdb.controller.js`, `routes/imdb.routes.js`, `test/routes.test.js`, `test/selfcheck.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Added
- `GET /api/imdb/genres` — static 23-genre list (exact IMDb display texts).
- `GET /api/imdb/genre/:genre?type=movie|tvSeries&q=...&limit=10&after=<cursor>` — genre-filtered search via `advancedTitleSearch` constraints; genre input normalized case-insensitively (`action`, `sci fi` -> `Action`, `Sci-Fi`); unknown genre -> 400.
- `GET /api/imdb/top-10?type=all|movie|tv` — Top 10 on IMDb this week (`topMeterTitles`, with per-title rank + rank change).
- `GET /api/imdb/fan-favorites` — movie meter chart (stand-in; real `fanPicksTitles` needs an Amazon session header).
- `GET /api/imdb/top-picks` — top-rated movies chart (stand-in; real `titleRecommendations` is likewise session-gated).
- `GET /api/imdb/trending-people` — STARmeter (`topMeterNames`, with rank/change/birth date).
- `GET /api/imdb/upcoming?type=tv|movie` — current & upcoming titles from today (`comingSoon`, with release dates).

### Notes
- "Featured today" is an editorial carousel on imdb.com with no GraphQL title query — skipped.
- All chart/genre routes: 5m cache, strict limiter, cursor pagination where supported; invalid type filters -> 400.
- Live verified: genres (23), genre action+dune (14 total), bogus genre (400), top-10 (Bad Day #1, +446), top-picks (Shawshank #1), trending people (Emma Corrin #1), upcoming TV (Rockford Files 2027-01-02).
- `npm test` = 36/36.

## 2026-12-14 - OpenCode - Remove IMDb API
Checkpoint: `04366d1`
Files touched: `routes/imdb.routes.js`, `controllers/imdb.controller.js`, `schemas/imdb.schema.js`, `services/imdb/` (deleted), `routes/index.js`, `test/selfcheck.test.js`, `test/routes.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Removed
- Entire IMDb feature (title details, search, genre search, chart routes) at operator request.
- Route mount removed from `routes/index.js`; all IMDb tests and stubs removed; docs cleaned.
- `npm test` = 26/26 (pre-IMDb baseline).

## 2026-12-14 - OpenCode - TikTok downloader (ssstik.io)
Checkpoint: `64e3976`
Files touched: `schemas/download/tiktok.schema.js`, `services/download/tiktok.service.js`, `controllers/download/tiktok.controller.js`, `routes/download/tiktok.routes.js` (all new), `routes/index.js`, `test/selfcheck.test.js`, `test/routes.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Added
- `GET|POST /api/download/tiktok` (+ `/download` aliases) backed by ssstik.io: reads `s_furl`/`s_tt` from the homepage inline config, POSTs `id`/`locale`/`tt` to `/<s_furl>?url=dl`, and parses the returned HTML card with Cheerio.
- Video response: `id`, `type: video`, caption, author + avatar, poster thumbnail, duration, `downloadUrl` (no-watermark signed tikcdn URL), `mp3Url`, `previewUrl`, `stats` (display strings), `medias[]`.
- Photo response: `type: photo`, `medias[]` from base64 `slides_data` (per-slide url/width/height, direct TikTok CDN URLs), `mp3Url` from `slides_data.music`.
- Schema allowlists `tiktok.com` and subdomains (incl. `vt.`/`vm.` short links); rejects lookalikes and non-HTTP(S).
- Discovery lists `/api/download/tiktok`; cache 5m; strict limiter.

### Notes
- ssstik rate-limits rapid resolves: repeat POSTs within ~5-8s return EMPTY bodies. Empty responses are retried (3 attempts, 4s apart); rendered error pages (private/bogus) 404 immediately.
- Signed tikcdn download URLs expire (~24h) — inside the 5m cache window they stay valid.
- HD button (`data-directurl`) needs a JS POST flow returning an interstitial — skipped; the plain no-watermark link is returned instead.
- Live verified video `7715698835703745799` and photo post `7717309680585805078` (3 slides); media URLs returned 200.
- `npm test` = 29/29.

## 2026-12-14 - OpenCode - Facebook downloader (fdown.net + Cap solver)
Files touched: `schemas/download/facebook.schema.js`, `services/download/facebook.service.js`, `controllers/download/facebook.controller.js`, `routes/download/facebook.routes.js` (all new), `routes/index.js`, `test/selfcheck.test.js`, `test/routes.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Added
- `GET|POST /api/download/facebook` (+ `/download` aliases) backed by fdown.net: solves fdown's Cap gate in Node (`challenge?wasm=0` → 80× sha256-pow + instrumentation blob; seed segment executed in a `vm` fake-DOM, `state` recomputed from per-blob constants over a captured clean-browser fingerprint with `wa: 0`), redeems for `cap-token`, POSTs `URLz` + token to `/download.php`, parses the result panel (`#sdlink`/`#hdlink`) with Cheerio.
- Response: `type: video`, `title`, `description`/`caption`, `duration`, `thumbnail`, `downloadUrl` (HD first), `medias[]` with quality from the fbcdn `tag` param (`720p`/`360p`).
- Schema allowlists `facebook.com` subdomains + `fb.watch`; rejects lookalikes and non-HTTP(S). Discovery lists `/api/download/facebook`; cache 5m; strict limiter; exhausted Cap/CF failures → 502.

### Notes
- All fdown calls use global fetch with an explicit `new Agent({ allowH2: true })` dispatcher: cheerio's npm undici default Agent doesn't offer `h2` in ALPN and Cloudflare bot-fight 403s a Chrome UA without it (verified by ClientHello capture). Axios also always 403s here.
- Endpoint path is hardcoded (`challenge.fdown.net/1b04fd1acf/`) with fallback to parsing fdown's cap script if the challenge call fails.
- Fingerprint template is a captured clean-browser instrumentation result; re-capture if redeem starts rejecting with `instr_*` errors.
- Live verified share link `19Y4N7JM44` ("Iraq Lobster", 00:59, HD+SD); `npm test` = 32/32.

### Production fix (same day)
- First prod deploy 502'd: Vercel ran Node 24, whose OpenSSL ClientHello lacks Chrome-like MLKEM768 groups/sigalgs and trips fdown's Cloudflare bot fight under every fetch/Agent combination tested (built-in fetch, npm fetch, explicit/global dispatchers with/without h2).
- Fix: pin `"engines": {"node": "26.x"}` in `package.json` (prod = v26.15.0, same as verified local runtime) and switch the service to npm undici's own `fetch` + `Agent({ allowH2: true })` pair (looked up per call for test stubbing).
- Verified on `https://api.samirbadaila.com.np/api/download/facebook` with the share link: success, HD 720p + SD 360p, media range-GET 206. `npm test` = 32/32.

## 2026-12-14 - OpenCode - TeraBox downloader (teraboxdownloaders.com)
Files touched: `schemas/download/terabox.schema.js`, `services/download/terabox.service.js`, `controllers/download/terabox.controller.js`, `routes/download/terabox.routes.js` (all new), `routes/index.js`, `test/selfcheck.test.js`, `test/routes.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Added
- `GET|POST /api/download/terabox` (+ `/download` aliases) backed by teraboxdownloaders.com: reads the `terabox_ajax` WordPress nonce from the homepage, POSTs `action=terabox_fetch` to `wp-admin/admin-ajax.php`, normalizes the file listing (`files[]` + `folders[]`, first-file convenience fields `title`/`thumbnail`/`duration`/`downloadUrl`).
- Nonce rotation handling mirrors the site JS: on a "security check" failure, refetch the homepage cache-busted (`td_nonce_ref`), extract the fresh nonce, retry once.
- Schema allowlists TeraBox share domains (`terabox.com`, `terabox.app`, `1024terabox.com`, `freeterabox.com`, `mirrobox.com`, `nephobox.com`, `tibibox.com` + subdomains); rejects lookalikes and non-HTTP(S). Discovery lists `/api/download/terabox`; cache 5m; strict limiter; provider error payload -> 404, exhausted transient failures -> 502.

### Notes
- Root listing only — `terabox_browse`/`terabox_scan` (folder paging/recursive scan) not exposed; `hasMore`/`nextPage`/`folders` are surfaced for clients.
- Live verified share link `1aoeT4RfIF0ARrYLHjFL0nA` (27.85 MB, 720, 4:09; download range-GET 206 `video/mp4`); `npm test` = 35/35.

### Production verification (same day)
- Deployed commit `2a08d6e` via `vercel --prod`; verified `GET https://api.samirbadaila.com.np/api/download/terabox?url=https://1024terabox.com/s/1aoeT4RfIF0ARrYLHjFL0nA` -> 200 (27.85 MB, 720, 4:09), download range-GET 206 `video/mp4`. `npm test` = 35/35.

## 2026-12-21 - OpenCode - MyAnimeList news (`/api/malnews`, not download category)
Files touched: `schemas/malnews.schema.js`, `services/malnews.service.js`, `controllers/malnews.controller.js`, `routes/malnews.routes.js` (all new), `routes/index.js`, `test/selfcheck.test.js`, `test/routes.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Added
- Ported `notsopreety/malnews-scraper` for `https://myanimelist.net/news`, mounted like `/api/ai` (NOT `/api/download`).
- `GET /api/malnews` (`?page=N`, defaults to 1) → paginated listing (`items[]`, `pagination`).
- `GET /api/malnews/:id` → single article (`title`, `author`, `time`, `image`, `content`).
- `GET /api/malnews/:id?type=md` → article content as markdown (`content_type: markdown`) via dependency-free HTML→markdown converter.
- Schema: `malNewsListSchema` (page coerced >=1, default 1), `malNewsIdSchema` (positive numeric id). Cache 1m (short preset), strict limiter.
- Time parsing handles both layouts: list `"TIME by AUTHOR"` and article `"by AUTHORTIME | COMMENTS"`.

### Notes
- Live verified against real myanimelist.net: page 2 (20 items, time "Dec 18, 2:06 AM"), article time no longer null, markdown variant works; `npm test` = 38/38.

## 2026-12-22 - OpenCode - Pinterest image search (`/api/download/pinsearch`)
Checkpoint: uncommitted (based on `84bcf6e`)
Files touched: `schemas/download/pinsearch.schema.js`, `services/download/pinsearch.service.js`, `controllers/download/pinsearch.controller.js`, `routes/download/pinsearch.routes.js` (all new), `routes/index.js`, `test/selfcheck.test.js`, `test/routes.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Added
- `GET /api/download/pinsearch?keywords=...&limit=...`: keyword required (trimmed, 1–200 chars), `limit` optional 1–100 default 30, strict limiter, 5m cache; added to `/api/download` discovery.
- Backed by Pinterest's `BaseSearchResource/get` resource API: prime `csrftoken`/session cookies via `/robots.txt`, then POST form `source_url` + JSON `data` with `x-csrftoken` and cookie headers.
- Response: `{ platform: "pinterest", keywords, limit, total, images: [{ id, title, description, image, thumbnail, width, height, pinUrl, link, author: { username, fullName, avatar } | null }] }`; uses `orig`/`236x` image sizes, falls back to `auto_alt_text` for untitled pins, drops image-less results, and restricts all URLs to HTTP(S).

### Notes
- Initially single page only; superseded by the valid-pin-URL fix below. Large page sizes can return 1–2 fewer upstream items than requested (returned `total` reflects actual results).
- Live verified `keywords=ceramics` -> 200, 30 images, image HEAD 200 `image/jpeg`; `npm test` = 41/41.

## 2026-12-22 - OpenCode - Pinterest search valid pin URLs (`/api/download/pinsearch`)
Files touched: `services/download/pinsearch.service.js`, `test/selfcheck.test.js`, `README.md`, `AGENTS.md`, `CHANGES.md`

### Fixed
- Anonymous `BaseSearchResource` results carry opaque `e1_*` pin IDs; `/pin/e1_.../` returns `PinNotFound` / login error. Service now resolves each opaque result via Google-free `BoardResource/get` options `add_fields: board.pins(limit:N),pin.{id,image_signature}` using the result's board ID and `image_signature`.
- Board pin fetch capped at 500 (board `pin_count` if smaller), concurrency 16, errors treated as unresolved; numeric IDs pass through; image-less/unresolved results are dropped so no invalid `pinUrl` is returned.
- `id` and `pinUrl` now use the resolved numeric pin ID. Search paginates bookmarks (max 3 pages) to refill dropped results up to `limit`; first page requests 1.35× (capped 100) to usually satisfy `limit` in one search call.
- Tests updated for board resolution + numeric URL output; added bookmark refill/numeric pass-through test. `npm test` = 42/42.

### Verified
- Live `ceramics`, `cats`, `home decor`: all returned IDs numeric/unique; sample `/pin/<id>/` pages return 200 with real pin SSR titles (no `PinNotFound`).
- Trade-off: can take ~3–8s for 30 results because each result usually needs one board lookup; very large boards (>500 pins) may miss and re-fetch next page; limit 100 can be slow.
