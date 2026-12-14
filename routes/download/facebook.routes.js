const express = require("express");
const router = express.Router();

const facebookController = require("../../controllers/download/facebook.controller");
const validate = require("../../middlewares/validate");
const cache = require("../../middlewares/cache");
const { strictLimiter } = require("../../middlewares/rateLimiter");
const cacheConfig = require("../../config/cache.config");
const { facebookDownloadSchema } = require("../../schemas/download/facebook.schema");

/**
 * Facebook Download Routes
 * Base mount point: /api/download/facebook
 */

// GET /api/download/facebook?url=...
router.get(
  "/",
  strictLimiter,
  validate({ query: facebookDownloadSchema }),
  cache(cacheConfig.presets.standard),
  facebookController.download
);

// GET /api/download/facebook/download?url=... (Alias)
router.get(
  "/download",
  strictLimiter,
  validate({ query: facebookDownloadSchema }),
  cache(cacheConfig.presets.standard),
  facebookController.download
);

// POST /api/download/facebook
router.post(
  "/",
  strictLimiter,
  validate({ body: facebookDownloadSchema }),
  cache(cacheConfig.presets.standard),
  facebookController.download
);

// POST /api/download/facebook/download (Alias)
router.post(
  "/download",
  strictLimiter,
  validate({ body: facebookDownloadSchema }),
  cache(cacheConfig.presets.standard),
  facebookController.download
);

module.exports = router;
