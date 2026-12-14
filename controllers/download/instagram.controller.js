const instagramService = require("../../services/download/instagram.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");

/**
 * Instagram Controller
 */
class InstagramController {
  /**
   * Handle GET (query) and POST (body) /api/download/instagram
   */
  download = asyncHandler(async (req, res) => {
    const { url } = req.method === "GET" ? req.query : req.body;
    const data = await instagramService.fetchMedia(url);

    return ApiResponse.success(res, {
      message: "Instagram media retrieved successfully",
      data,
    });
  });
}

module.exports = new InstagramController();
