const express = require("express");
const router = express.Router();

const spotifyController = require("../controllers/spotify.controller");
const cache = require("../middlewares/cache");
const cacheConfig = require("../config/cache.config");
const { strictLimiter } = require("../middlewares/rateLimiter");

/**
 * Spotify Profile Routes (Stats.fm)
 * Base mount point: /api/spotify
 */

// GET /api/spotify/recent - Most recent Spotify streams
router.get(
  "/recent",
  strictLimiter,
  cache(cacheConfig.presets.short),
  spotifyController.getRecent
);

module.exports = router;
