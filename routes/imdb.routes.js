const express = require("express");
const router = express.Router();

const imdbController = require("../controllers/imdb.controller");
const validate = require("../middlewares/validate");
const cache = require("../middlewares/cache");
const { strictLimiter } = require("../middlewares/rateLimiter");
const cacheConfig = require("../config/cache.config");
const { imdbTitleParamsSchema, imdbSearchQuerySchema } = require("../schemas/imdb.schema");
const ApiResponse = require("../utils/apiResponse");

/**
 * IMDb Routes
 * Base mount point: /api/imdb
 */

// GET /api/imdb - Available endpoints
router.get("/", (req, res) => {
  const base = req.baseUrl || "/api/imdb";
  return ApiResponse.success(res, {
    message: "IMDb routes",
    data: {
      endpoints: [`${base}/title/:id`, `${base}/search?q=...`],
    },
  });
});

// GET /api/imdb/search?q=inception&limit=10&after=<cursor> - Title search
router.get(
  "/search",
  strictLimiter,
  validate({ query: imdbSearchQuerySchema }),
  cache(cacheConfig.presets.standard),
  imdbController.search
);

// GET /api/imdb/title/:id - Full title details (e.g. /api/imdb/title/tt1375666)
router.get(
  "/title/:id",
  strictLimiter,
  validate({ params: imdbTitleParamsSchema }),
  cache(cacheConfig.presets.standard),
  imdbController.getTitle
);

module.exports = router;
