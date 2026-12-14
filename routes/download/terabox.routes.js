const express = require("express");
const router = express.Router();

const teraboxController = require("../../controllers/download/terabox.controller");
const validate = require("../../middlewares/validate");
const cache = require("../../middlewares/cache");
const { strictLimiter } = require("../../middlewares/rateLimiter");
const cacheConfig = require("../../config/cache.config");
const { teraboxDownloadSchema } = require("../../schemas/download/terabox.schema");

/**
 * TeraBox Download Routes
 * Base mount point: /api/download/terabox
 */

// GET /api/download/terabox?url=...
router.get(
  "/",
  strictLimiter,
  validate({ query: teraboxDownloadSchema }),
  cache(cacheConfig.presets.standard),
  teraboxController.download
);

// GET /api/download/terabox/download?url=... (Alias)
router.get(
  "/download",
  strictLimiter,
  validate({ query: teraboxDownloadSchema }),
  cache(cacheConfig.presets.standard),
  teraboxController.download
);

// POST /api/download/terabox
router.post(
  "/",
  strictLimiter,
  validate({ body: teraboxDownloadSchema }),
  cache(cacheConfig.presets.standard),
  teraboxController.download
);

// POST /api/download/terabox/download (Alias)
router.post(
  "/download",
  strictLimiter,
  validate({ body: teraboxDownloadSchema }),
  cache(cacheConfig.presets.standard),
  teraboxController.download
);

module.exports = router;
