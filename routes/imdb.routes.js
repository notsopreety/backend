const express = require("express");
const router = express.Router();

const imdbController = require("../controllers/imdb.controller");
const validate = require("../middlewares/validate");
const cache = require("../middlewares/cache");
const { strictLimiter } = require("../middlewares/rateLimiter");
const cacheConfig = require("../config/cache.config");
const {
  imdbTitleParamsSchema,
  imdbSearchQuerySchema,
  imdbGenreParamsSchema,
  imdbGenreQuerySchema,
  imdbChartQuerySchema,
  imdbTopMeterQuerySchema,
  imdbUpcomingQuerySchema,
} = require("../schemas/imdb.schema");
const ApiResponse = require("../utils/apiResponse");

/**
 * IMDb Routes
 * Base mount point: /api/imdb
 */

const standardCache = cache(cacheConfig.presets.standard);

// GET /api/imdb - Available endpoints
router.get("/", (req, res) => {
  const base = req.baseUrl || "/api/imdb";
  return ApiResponse.success(res, {
    message: "IMDb routes",
    data: {
      endpoints: [
        `${base}/title/:id`,
        `${base}/search?q=...`,
        `${base}/genres`,
        `${base}/genre/:genre`,
        `${base}/top-10`,
        `${base}/fan-favorites`,
        `${base}/top-picks`,
        `${base}/trending-people`,
        `${base}/upcoming`,
      ],
    },
  });
});

// GET /api/imdb/search?q=inception&limit=10&after=<cursor> - Title search
router.get(
  "/search",
  strictLimiter,
  validate({ query: imdbSearchQuerySchema }),
  standardCache,
  imdbController.search
);

// GET /api/imdb/title/:id - Full title details (e.g. /api/imdb/title/tt1375666)
router.get(
  "/title/:id",
  strictLimiter,
  validate({ params: imdbTitleParamsSchema }),
  standardCache,
  imdbController.getTitle
);

// GET /api/imdb/genres - All IMDb genres
router.get("/genres", standardCache, imdbController.getGenres);

// GET /api/imdb/genre/Action?type=movie&q=dune&limit=10&after=<cursor> - Genre search
router.get(
  "/genre/:genre",
  strictLimiter,
  validate({ params: imdbGenreParamsSchema, query: imdbGenreQuerySchema }),
  standardCache,
  imdbController.searchByGenre
);

// GET /api/imdb/top-10?type=all|movie|tv&limit=10&after=<cursor> - Top 10 this week
router.get(
  "/top-10",
  strictLimiter,
  validate({ query: imdbTopMeterQuerySchema }),
  standardCache,
  imdbController.getTop10
);

// GET /api/imdb/fan-favorites&limit=10&after=<cursor> - Fan favorites (movie meter)
router.get(
  "/fan-favorites",
  strictLimiter,
  validate({ query: imdbChartQuerySchema }),
  standardCache,
  imdbController.getFanFavorites
);

// GET /api/imdb/top-picks&limit=10&after=<cursor> - Top picks (top-rated movies)
router.get(
  "/top-picks",
  strictLimiter,
  validate({ query: imdbChartQuerySchema }),
  standardCache,
  imdbController.getTopPicks
);

// GET /api/imdb/trending-people&limit=10&after=<cursor> - Trending people (STARmeter)
router.get(
  "/trending-people",
  strictLimiter,
  validate({ query: imdbChartQuerySchema }),
  standardCache,
  imdbController.getTrendingPeople
);

// GET /api/imdb/upcoming?type=tv|movie&limit=10&after=<cursor> - Current & upcoming
router.get(
  "/upcoming",
  strictLimiter,
  validate({ query: imdbUpcomingQuerySchema }),
  standardCache,
  imdbController.getUpcoming
);

module.exports = router;
