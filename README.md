# Scalable Modular Express Backend Architecture

A production-ready, highly maintainable, and scalable REST API architecture built with **Express 5**, **Zod**, **Morgan**, and **Express-Rate-Limit**.

Designed specifically for modular expansion: **each file handles its own route**, with isolated validation schemas, controllers, services, utilities, and rate limiting.

---

## 📁 Project Architecture

```text
backend/
├── config/
│   ├── env.js                 # Zod-validated environment variables with defaults
│   ├── rateLimit.config.js    # Rate limiting presets (global, strict, custom)
│   └── cache.config.js        # Response caching config & TTL presets
├── controllers/
│   ├── download/
│   │   ├── pinterest.controller.js # Pinterest download controller
│   │   ├── pinsearch.controller.js # Pinterest image search controller
│   │   ├── soundcloud.controller.js # SoundCloud download controller
│   │   ├── tiktok.controller.js # TikTok download controller
│   │   ├── facebook.controller.js # Facebook download controller
│   │   ├── terabox.controller.js # TeraBox download controller
│   │   └── spotify.controller.js # Spotify download controller
│   ├── ai.controller.js       # AI chat controller (GET & POST) and models catalog
│   ├── malnews.controller.js  # MyAnimeList news controller (GET list/article)
│   ├── health.controller.js   # Health and system monitoring controller
│   ├── patro.controller.js    # Nepali calendar (Patro) controller
│   └── spotify.controller.js  # Stats.fm Spotify profile controller
├── middlewares/
│   ├── cache.js               # In-memory caching middleware (X-Cache: HIT/MISS)
│   ├── errorHandler.js        # Centralized operational and exception error handler
│   ├── notFound.js            # 404 Not Found route handler
│   ├── rateLimiter.js         # Rate limiting middlewares (globalLimiter, strictLimiter)
│   └── validate.js            # Universal Zod schema validator (query, body, params)
├── routes/
│   ├── download/              # Nested route directory!
│   │   ├── instagram.routes.js # Mounts at /api/download/instagram
│   │   ├── pinterest.routes.js # Mounts at /api/download/pinterest
│   │   ├── pinsearch.routes.js # Mounts at /api/download/pinsearch
│   │   ├── soundcloud.routes.js # Mounts at /api/download/soundcloud
│   │   ├── tiktok.routes.js # Mounts at /api/download/tiktok
│   │   ├── facebook.routes.js # Mounts at /api/download/facebook
│   │   ├── terabox.routes.js # Mounts at /api/download/terabox
│   │   └── spotify.routes.js  # Mounts at /api/download/spotify
│   ├── index.js               # Central routes registry
│   ├── ai.routes.js           # AI chat and models endpoints (/api/ai)
│   ├── malnews.routes.js      # MyAnimeList news endpoints (/api/malnews)
│   ├── health.routes.js       # Healthcheck routes (/api/health)
│   ├── patro.routes.js        # Nepali calendar route (/api/patro)
│   └── spotify.routes.js      # Stats.fm profile routes (/api/spotify)
├── schemas/
│   ├── download/
│   │   ├── instagram.schema.js # Instagram URL schema
│   │   ├── pinterest.schema.js # Pinterest URL schema
│   │   ├── pinsearch.schema.js # Pinterest search keywords/limit schema
│   │   ├── soundcloud.schema.js # SoundCloud URL schema
│   │   ├── tiktok.schema.js # TikTok URL schema
│   │   ├── facebook.schema.js # Facebook URL schema
│   │   ├── terabox.schema.js # TeraBox URL schema
│   │   └── spotify.schema.js  # Spotify URL schema
│   ├── malnews.schema.js      # MyAnimeList page/id validation schemas
│   └── ai.schema.js           # AI chat validation schemas
├── services/
│   ├── download/
│   │   ├── pinterest.service.js # PinsDownload scraper & media parser
│   │   ├── pinsearch.service.js # Pinterest BaseSearchResource + BoardResource pin-ID resolver
│   │   ├── soundcloud.service.js # SoundLoadMate SoundCloud API client
│   │   ├── tiktok.service.js # ssstik.io TikTok resolve client & card parser
│   │   ├── facebook.service.js # fdown.net Facebook resolve client (Cap solver) & panel parser
│   │   ├── terabox.service.js # teraboxdownloaders.com TeraBox resolve client (admin-ajax + nonce)
│   │   └── spotify.service.js # MusicFab Spotify API client & retry logic
│   ├── ai.service.js          # DuckGPT / Workers AI service logic
│   ├── malnews.service.js     # myanimelist.net news scraper (list + article)
│   ├── patro.service.js       # Daily Nepali calendar scraping and parsing
│   └── spotify.service.js     # Stats.fm recent streams + weekly top data
├── utils/
│   ├── cache.js               # Bounded LRU memory cache with TTL, stats & auto-pruning
│   ├── retry.js               # One-retry helper for transient upstream failures
│   ├── apiError.js            # Custom operational ApiError class with HTTP status codes
│   ├── apiResponse.js         # Standardized JSON response envelope
│   ├── asyncHandler.js        # Async controller wrapper removing try/catch boilerplate
│   ├── formatDuration.js      # Milliseconds -> m:ss formatter
│   └── httpClient.js          # Preconfigured Axios instance with timeouts and headers
├── .env                       # Local environment variables
├── .env.example               # Environment variables template
├── index.js                   # Application entry point (Express setup & Vercel export)
├── package.json               # Dependencies and scripts
└── vercel.json                # Vercel serverless deployment config
```

---

## ⚡ Key Highlights

### 1. Explicit Route Registry
Routes are imported and mounted explicitly in `routes/index.js` (required for Vercel/serverless static bundling). No filesystem scanning.
- `routes/ai.routes.js` ➡️ Mounted at `/api/ai`
- `routes/patro.routes.js` ➡️ Mounted at `/api/patro`
- `routes/health.routes.js` ➡️ Mounted at `/api/health`
- Adding a new route requires an import plus a `routeDefinitions` entry in `routes/index.js`.

### 2. Multi-Tier Rate Limiting
- **Global Limiter**: Protects the entire application against DDoS and brute force (`100 req / 15 min` by default).
- **Strict Limiter**: Applied to heavy scraping / parsing endpoints (`30 req / 15 min`).
- Returns standardized JSON with HTTP `429` and `retryAfterSeconds` details.

### 3. Bounded, Coalesced Response Cache
- Cached GET/POST responses honor `X-Cache: HIT/MISS/COALESCED/BYPASS` and `X-Cache-TTL`.
- Identical concurrent misses share one upstream call, so a cold cache cannot stampede a scraper.
- The in-memory store is LRU-bounded by `CACHE_MAX_ENTRIES` (default 500) to cap memory.
- Clients can bypass with `?noCache=true`, `X-No-Cache: true`, or `Cache-Control: no-cache`.

### 4. Zod-Powered Request Schema Validation
Incoming parameters (`query`, `body`, `params`) are validated and sanitized before reaching the controller:
```javascript
router.get(
  "/",
  strictLimiter,
  validate({ query: spotifyDownloadSchema }),
  spotifyController.download
);
```

### 5. Standardized Response & Error Contracts
All API responses follow a uniform structure:

**Success (200 / 201):**
```json
{
  "success": true,
  "message": "Resource fetched successfully",
  "data": { ... },
  "meta": {
    "timestamp": "2026-09-27T10:00:00.000Z"
  }
}
```

**Error (400 / 404 / 429 / 500):**
```json
{
  "success": false,
  "error": {
    "message": "Validation error",
    "code": "HTTP_400",
    "details": [
      {
        "target": "query",
        "field": "url",
        "message": "Please provide a valid URL"
      }
    ]
  },
  "meta": {
    "timestamp": "2026-09-27T10:00:00.000Z"
  }
}
```

---

## 🛠️ Step-by-Step: How to Add a New Route (e.g. Spotify)

### Step 1: Define Validation Schema (`schemas/download/spotify.schema.js`)
```javascript
const { z } = require("zod");

const spotifyDownloadSchema = z.object({
  url: z.string().url("Must be a valid URL").refine(
    (val) => ["open.spotify.com", "spotify.com", "spotify.link"].includes(new URL(val).hostname),
    "Must be a Spotify link"
  ),
});

module.exports = { spotifyDownloadSchema };
```

### Step 2: Create Service (`services/download/spotify.service.js`)
```javascript
const httpClient = require("../../utils/httpClient");
const ApiError = require("../../utils/apiError");

class SpotifyService {
  async fetchTrack(url) {
    try {
      // Upstream API call using httpClient
      const response = await httpClient.post("https://api.example.com/spotify", { url });
      return response.data;
    } catch (error) {
      throw httpClient.handleAxiosError(error, "Spotify Service");
    }
  }
}

module.exports = new SpotifyService();
```

### Step 3: Create Controller (`controllers/download/spotify.controller.js`)
```javascript
const spotifyService = require("../../services/download/spotify.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");

class SpotifyController {
  download = asyncHandler(async (req, res) => {
    const { url } = req.method === "GET" ? req.query : req.body;
    const data = await spotifyService.fetchTrack(url);
    return ApiResponse.success(res, {
      message: "Spotify track fetched successfully",
      data,
    });
  });
}

module.exports = new SpotifyController();
```

### Step 4: Create Route File (`routes/download/spotify.routes.js`)
```javascript
const express = require("express");
const router = express.Router();

const spotifyController = require("../../controllers/download/spotify.controller");
const validate = require("../../middlewares/validate");
const { strictLimiter } = require("../../middlewares/rateLimiter");
const { spotifyDownloadSchema } = require("../../schemas/download/spotify.schema");

// GET /api/download/spotify?url=...
router.get("/", strictLimiter, validate({ query: spotifyDownloadSchema }), spotifyController.download);

module.exports = router;
```

### Step 5: Register it in `routes/index.js`
```javascript
const spotifyRoutes = require("./download/spotify.routes");

routeDefinitions.push({
  name: "download/spotify",
  mountPath: "/download/spotify",
  routeModule: spotifyRoutes,
  file: "download/spotify.routes.js",
});
```
That's it! It is immediately active at `http://localhost:3000/api/download/spotify`.

---

## 🚀 Running the Project

### Development (Live Reloading)
```bash
npm run dev
```

### Production
```bash
npm start
```

### Available Default Endpoints
- `GET /` — API Gateway Welcome & Live Route Directory
- `GET /api` — Route Listing & System Metadata
- `GET /api/health` — System Health, Uptime & Memory Metrics
- `GET /api/patro/detailed` — Daily Nepali Calendar (Patro) Details (Cached 24h)
- `GET /api/ai/chat?prompt=...` — DuckGPT AI Chat (GET)
- `POST /api/ai/chat` — DuckGPT AI Chat with History (POST)
- `GET /api/ai/models` — Supported AI Models Catalog
- `GET /api/spotify` — Spotify profile route index
- `GET /api/spotify/recent` — Latest Spotify streams from Stats.fm (Cached 1m)
- `GET /api/spotify/top/tracks` — Top weekly Spotify tracks (Cached 5m)
- `GET /api/spotify/top/artists` — Top weekly Spotify artists (Cached 5m)
- `GET /api/spotify/top/genres` — Top weekly Spotify genres (Cached 5m)
- `GET /api/download/spotify?url=...` — Spotify Media & Download Extractor (Cached 5m)
- `POST /api/download/spotify` — Spotify Media & Download Extractor JSON (Cached 5m)
- `GET /api/download/pinterest?url=...` — Pinterest Image & Video Media Extractor (Cached 5m)
- `POST /api/download/pinterest` — Pinterest Image & Video Media Extractor JSON (Cached 5m)
- `GET /api/download/pinsearch?keywords=...&limit=30` — Pinterest Image Search with numeric pin URLs (limit 1–100, default 30; Cached 5m)
- `GET /api/download/instagram?url=...` — Instagram Video, Reel, Photo & Carousel Media Extractor (Cached 5m)
- `POST /api/download/instagram` — Instagram Media Extractor JSON (Cached 5m)
- `GET /api/download/soundcloud?url=...` — SoundCloud Track & MP3 Download Extractor (Cached 5m)
- `POST /api/download/soundcloud` — SoundCloud Track Extractor JSON (Cached 5m)
- `GET /api/download/tiktok?url=...` — TikTok Video/Photo Downloader without Watermark (Cached 5m)
- `POST /api/download/tiktok` — TikTok Downloader JSON (Cached 5m)
- `GET /api/download/facebook?url=...` — Facebook Video/Reel Downloader (Cached 5m)
- `POST /api/download/facebook` — Facebook Video Downloader JSON (Cached 5m)
- `GET /api/download/terabox?url=...` — TeraBox Video/File Downloader (Cached 5m)
- `POST /api/download/terabox` — TeraBox Downloader JSON (Cached 5m)

### MyAnimeList News (`/api/malnews` — not a download endpoint)
- `GET /api/malnews` — MyAnimeList news listing, page 1 by default (`?page=N` for others, Cached 1m)
- `GET /api/malnews/:id` — Single MyAnimeList news article by numeric ID (Cached 1m)
- `GET /api/malnews/:id?type=md` — Article content returned as markdown instead of HTML (Cached 1m)

