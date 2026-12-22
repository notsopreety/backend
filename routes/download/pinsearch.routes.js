const express = require("express");
const router = express.Router();

const pinsearchController = require("../../controllers/download/pinsearch.controller");
const validate = require("../../middlewares/validate");
const cache = require("../../middlewares/cache");
const { strictLimiter } = require("../../middlewares/rateLimiter");
const cacheConfig = require("../../config/cache.config");
const { pinsearchQuerySchema } = require("../../schemas/download/pinsearch.schema");

/**
 * Pinterest Image Search Routes
 * Base mount point: /api/download/pinsearch
 */

// GET /api/download/pinsearch?keywords=...&limit=...
router.get(
  "/",
  strictLimiter,
  validate({ query: pinsearchQuerySchema }),
  cache(cacheConfig.presets.standard),
  pinsearchController.search
);

module.exports = router;
