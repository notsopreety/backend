const express = require("express");
const router = express.Router();

const malnewsController = require("../controllers/malnews.controller");
const validate = require("../middlewares/validate");
const cache = require("../middlewares/cache");
const { strictLimiter } = require("../middlewares/rateLimiter");
const cacheConfig = require("../config/cache.config");
const { malNewsListSchema, malNewsIdSchema } = require("../schemas/malnews.schema");

/**
 * MyAnimeList News Routes
 * Mounted at /api/malnews (not the download category).
 *
 * GET /api/malnews            - news listing, page 1 by default (?page=N for others)
 * GET /api/malnews/:id        - single article (?type=md returns markdown content)
 */

// GET /api/malnews?page=1 (defaults to page 1)
router.get(
  "/",
  strictLimiter,
  validate({ query: malNewsListSchema }),
  cache(cacheConfig.presets.short),
  malnewsController.list
);

// GET /api/malnews/:id  (optionally ?type=md for markdown content)
router.get(
  "/:id",
  strictLimiter,
  validate({ params: malNewsIdSchema }),
  cache(cacheConfig.presets.short),
  malnewsController.article
);

module.exports = router;
