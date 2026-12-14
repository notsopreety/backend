const facebookService = require("../../services/download/facebook.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");

/**
 * Facebook Controller
 */
class FacebookController {
  /**
   * Handle GET (query) and POST (body) /api/download/facebook
   */
  download = asyncHandler(async (req, res) => {
    const { url } = req.method === "GET" ? req.query : req.body;
    const data = await facebookService.fetchMedia(url);

    return ApiResponse.success(res, {
      message: "Facebook media retrieved successfully",
      data,
    });
  });
}

module.exports = new FacebookController();
