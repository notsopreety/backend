const express = require("express");
const router = express.Router();

const patroController = require("../controllers/patro.controller");
const cache = require("../middlewares/cache");
const cacheConfig = require("../config/cache.config");
const { strictLimiter } = require("../middlewares/rateLimiter");

/**
 * Patro Routes
 * Base mount point: /api/patro
 */

// GET /api/patro/detailed
router.get(
  "/detailed",
  strictLimiter,
  cache(cacheConfig.presets.calendar),
  patroController.getDetailed
);

// GET /api/patro (Default alias to detailed)
router.get(
  "/",
  strictLimiter,
  cache(cacheConfig.presets.calendar),
  patroController.getDetailed
);

module.exports = router;
