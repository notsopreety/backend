const express = require("express");
const router = express.Router();

const tiktokController = require("../../controllers/download/tiktok.controller");
const validate = require("../../middlewares/validate");
const cache = require("../../middlewares/cache");
const { strictLimiter } = require("../../middlewares/rateLimiter");
const cacheConfig = require("../../config/cache.config");
const { tiktokDownloadSchema } = require("../../schemas/download/tiktok.schema");

/**
 * TikTok Download Routes
 * Base mount point: /api/download/tiktok
 */

// GET /api/download/tiktok?url=...
router.get(
  "/",
  strictLimiter,
  validate({ query: tiktokDownloadSchema }),
  cache(cacheConfig.presets.standard),
  tiktokController.download
);

// GET /api/download/tiktok/download?url=... (Alias)
router.get(
  "/download",
  strictLimiter,
  validate({ query: tiktokDownloadSchema }),
  cache(cacheConfig.presets.standard),
  tiktokController.download
);

// POST /api/download/tiktok
router.post(
  "/",
  strictLimiter,
  validate({ body: tiktokDownloadSchema }),
  cache(cacheConfig.presets.standard),
  tiktokController.download
);

// POST /api/download/tiktok/download (Alias)
router.post(
  "/download",
  strictLimiter,
  validate({ body: tiktokDownloadSchema }),
  cache(cacheConfig.presets.standard),
  tiktokController.download
);

module.exports = router;
