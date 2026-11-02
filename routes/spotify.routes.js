const express = require("express");
const router = express.Router();

const spotifyController = require("../controllers/spotify.controller");
const cache = require("../middlewares/cache");
const cacheConfig = require("../config/cache.config");
const { strictLimiter } = require("../middlewares/rateLimiter");
const ApiResponse = require("../utils/apiResponse");

/**
 * Spotify Profile Routes (Stats.fm)
 * Base mount point: /api/spotify
 */

// GET /api/spotify - Available profile endpoints
router.get("/", (req, res) => {
  const base = req.baseUrl || "/api/spotify";
  return ApiResponse.success(res, {
    message: "Spotify profile routes",
    data: {
      endpoints: [
        `${base}/recent`,
        `${base}/top/tracks`,
        `${base}/top/artists`,
        `${base}/top/genres`,
      ],
    },
  });
});

// GET /api/spotify/recent - Most recent Spotify streams
router.get(
  "/recent",
  strictLimiter,
  cache(cacheConfig.presets.short),
  spotifyController.getRecent
);

// GET /api/spotify/top/tracks - Top tracks this week
router.get(
  "/top/tracks",
  strictLimiter,
  cache(cacheConfig.presets.standard),
  spotifyController.getTopTracks
);

// GET /api/spotify/top/artists - Top artists this week
router.get(
  "/top/artists",
  strictLimiter,
  cache(cacheConfig.presets.standard),
  spotifyController.getTopArtists
);

// GET /api/spotify/top/genres - Top genres this week
router.get(
  "/top/genres",
  strictLimiter,
  cache(cacheConfig.presets.standard),
  spotifyController.getTopGenres
);

module.exports = router;
