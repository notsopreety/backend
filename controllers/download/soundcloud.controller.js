const soundcloudService = require("../../services/download/soundcloud.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");

/**
 * SoundCloud Controller
 */
class SoundCloudController {
  /**
   * Handle GET (query) and POST (body) /api/download/soundcloud
   */
  download = asyncHandler(async (req, res) => {
    const { url } = req.method === "GET" ? req.query : req.body;
    const data = await soundcloudService.fetchTrack(url);

    return ApiResponse.success(res, {
      message: "SoundCloud track retrieved successfully",
      data,
    });
  });
}

module.exports = new SoundCloudController();
