const express = require("express");
const router = express.Router();

const malnewsController = require("../../controllers/download/malnews.controller");
const validate = require("../../middlewares/validate");
const cache = require("../../middlewares/cache");
const { malnewsPageSchema } = require("../../schemas/malnews.schema");
const { strictLimiter } = require("../../middlewares/rateLimiter");
const cacheConfig = require("../../config/cache.config");

/**
 * MyAnimeLIST News Routes
 * Base mount point: /api/malnews
 */

// GET /api/malnews?page=<n> (with strict rate limit, cached 5m)
router.get(
  "/",
  strictLimiter,
  validate({ query: malnewsPageSchema }),
  cache(cacheConfig.presets.standard),
  malnewsController.getNews
);

// GET /api/malnews/:id - Single news article (no cache, stricter rate limit)
router.get(
  "/:id",
  strictLimiter,
  malnewsController.getArticle
);

module.exports = router;
