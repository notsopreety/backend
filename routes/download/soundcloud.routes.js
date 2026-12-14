const express = require("express");
const router = express.Router();

const soundcloudController = require("../../controllers/download/soundcloud.controller");
const validate = require("../../middlewares/validate");
const cache = require("../../middlewares/cache");
const { strictLimiter } = require("../../middlewares/rateLimiter");
const cacheConfig = require("../../config/cache.config");
const { soundcloudDownloadSchema } = require("../../schemas/download/soundcloud.schema");

/**
 * SoundCloud Download Routes
 * Base mount point: /api/download/soundcloud
 */

// GET /api/download/soundcloud?url=...
router.get(
  "/",
  strictLimiter,
  validate({ query: soundcloudDownloadSchema }),
  cache(cacheConfig.presets.standard),
  soundcloudController.download
);

// GET /api/download/soundcloud/download?url=... (Alias)
router.get(
  "/download",
  strictLimiter,
  validate({ query: soundcloudDownloadSchema }),
  cache(cacheConfig.presets.standard),
  soundcloudController.download
);

// POST /api/download/soundcloud
router.post(
  "/",
  strictLimiter,
  validate({ body: soundcloudDownloadSchema }),
  cache(cacheConfig.presets.standard),
  soundcloudController.download
);

// POST /api/download/soundcloud/download (Alias)
router.post(
  "/download",
  strictLimiter,
  validate({ body: soundcloudDownloadSchema }),
  cache(cacheConfig.presets.standard),
  soundcloudController.download
);

module.exports = router;
