const imdbService = require("../services/imdb");
const ApiResponse = require("../utils/apiResponse");
const asyncHandler = require("../utils/asyncHandler");

/**
 * IMDb Controller
 */
class ImdbController {
  /**
   * GET /api/imdb/title/:id - Full IMDb title details
   */
  getTitle = asyncHandler(async (req, res) => {
    const data = await imdbService.getTitle(req.params.id);

    return ApiResponse.success(res, {
      message: "IMDb title retrieved successfully",
      data,
    });
  });

  /**
   * GET /api/imdb/search?q=... - Search IMDb titles
   */
  search = asyncHandler(async (req, res) => {
    const data = await imdbService.search(req.query);

    return ApiResponse.success(res, {
      message: "IMDb search completed successfully",
      data,
    });
  });

  /**
   * GET /api/imdb/genres - All IMDb genres
   */
  getGenres = asyncHandler(async (req, res) => {
    return ApiResponse.success(res, {
      message: "IMDb genres retrieved successfully",
      data: imdbService.getGenres(),
    });
  });

  /**
   * GET /api/imdb/genre/:genre - Genre-filtered title search
   */
  searchByGenre = asyncHandler(async (req, res) => {
    const data = await imdbService.searchByGenre({ ...req.query, genre: req.params.genre });

    return ApiResponse.success(res, {
      message: "IMDb genre search completed successfully",
      data,
    });
  });

  /**
   * GET /api/imdb/top-10 - Top 10 on IMDb this week (meter chart)
   */
  getTop10 = asyncHandler(async (req, res) => {
    const data = await imdbService.getTopMeter({
      ...req.query,
      type: req.query.type.toUpperCase(),
    });

    return ApiResponse.success(res, {
      message: "IMDb Top 10 retrieved successfully",
      data,
    });
  });

  /**
   * GET /api/imdb/fan-favorites - Fan favorites (movie meter chart stand-in)
   */
  getFanFavorites = asyncHandler(async (req, res) => {
    const data = await imdbService.getTopMeter({ ...req.query, type: "MOVIE" });

    return ApiResponse.success(res, {
      message: "IMDb fan favorites retrieved successfully",
      data,
    });
  });

  /**
   * GET /api/imdb/top-picks - Top picks (top-rated movies chart stand-in)
   */
  getTopPicks = asyncHandler(async (req, res) => {
    const data = await imdbService.getTopPicks(req.query);

    return ApiResponse.success(res, {
      message: "IMDb top picks retrieved successfully",
      data,
    });
  });

  /**
   * GET /api/imdb/trending-people - Trending people (STARmeter)
   */
  getTrendingPeople = asyncHandler(async (req, res) => {
    const data = await imdbService.getTrendingPeople(req.query);

    return ApiResponse.success(res, {
      message: "IMDb trending people retrieved successfully",
      data,
    });
  });

  /**
   * GET /api/imdb/upcoming - Current & upcoming TV shows / movies
   */
  getUpcoming = asyncHandler(async (req, res) => {
    const data = await imdbService.getUpcoming({
      ...req.query,
      type: req.query.type.toUpperCase(),
    });

    return ApiResponse.success(res, {
      message: "IMDb upcoming titles retrieved successfully",
      data,
    });
  });
}

module.exports = new ImdbController();
