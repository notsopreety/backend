const express = require("express");
const router = express.Router();

const pinterestController = require("../../controllers/download/pinterest.controller");
const validate = require("../../middlewares/validate");
const cache = require("../../middlewares/cache");
const { strictLimiter } = require("../../middlewares/rateLimiter");
const cacheConfig = require("../../config/cache.config");
const { pinterestDownloadSchema } = require("../../schemas/download/pinterest.schema");

/**
 * Pinterest Download Routes
 * Base mount point: /api/download/pinterest
 */

// GET /api/download/pinterest?url=...
router.get(
  "/",
  strictLimiter,
  validate({ query: pinterestDownloadSchema }),
  cache(cacheConfig.presets.standard),
  pinterestController.getDownload
);

// GET /api/download/pinterest/download?url=... (Alias)
router.get(
  "/download",
  strictLimiter,
  validate({ query: pinterestDownloadSchema }),
  cache(cacheConfig.presets.standard),
  pinterestController.getDownload
);

// POST /api/download/pinterest
router.post(
  "/",
  strictLimiter,
  validate({ body: pinterestDownloadSchema }),
  cache(cacheConfig.presets.standard),
  pinterestController.postDownload
);

// POST /api/download/pinterest/download (Alias)
router.post(
  "/download",
  strictLimiter,
  validate({ body: pinterestDownloadSchema }),
  cache(cacheConfig.presets.standard),
  pinterestController.postDownload
);

module.exports = router;
