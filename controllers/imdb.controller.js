const imdbService = require("../services/imdb.service");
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
}

module.exports = new ImdbController();
