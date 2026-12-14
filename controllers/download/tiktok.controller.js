const tiktokService = require("../../services/download/tiktok.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");

/**
 * TikTok Controller
 */
class TiktokController {
  /**
   * Handle GET (query) and POST (body) /api/download/tiktok
   */
  download = asyncHandler(async (req, res) => {
    const { url } = req.method === "GET" ? req.query : req.body;
    const data = await tiktokService.fetchMedia(url);

    return ApiResponse.success(res, {
      message: "TikTok media retrieved successfully",
      data,
    });
  });
}

module.exports = new TiktokController();
