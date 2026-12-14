const express = require("express");
const router = express.Router();

const instagramController = require("../../controllers/download/instagram.controller");
const validate = require("../../middlewares/validate");
const cache = require("../../middlewares/cache");
const { strictLimiter } = require("../../middlewares/rateLimiter");
const cacheConfig = require("../../config/cache.config");
const { instagramDownloadSchema } = require("../../schemas/download/instagram.schema");

/**
 * Instagram Download Routes
 * Base mount point: /api/download/instagram
 */

// GET /api/download/instagram?url=...
router.get(
  "/",
  strictLimiter,
  validate({ query: instagramDownloadSchema }),
  cache(cacheConfig.presets.standard),
  instagramController.download
);

// GET /api/download/instagram/download?url=... (Alias)
router.get(
  "/download",
  strictLimiter,
  validate({ query: instagramDownloadSchema }),
  cache(cacheConfig.presets.standard),
  instagramController.download
);

// POST /api/download/instagram
router.post(
  "/",
  strictLimiter,
  validate({ body: instagramDownloadSchema }),
  cache(cacheConfig.presets.standard),
  instagramController.download
);

// POST /api/download/instagram/download (Alias)
router.post(
  "/download",
  strictLimiter,
  validate({ body: instagramDownloadSchema }),
  cache(cacheConfig.presets.standard),
  instagramController.download
);

module.exports = router;
