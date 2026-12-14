const teraboxService = require("../../services/download/terabox.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");

/**
 * TeraBox Controller
 */
class TeraboxController {
  /**
   * Handle GET (query) and POST (body) /api/download/terabox
   */
  download = asyncHandler(async (req, res) => {
    const { url } = req.method === "GET" ? req.query : req.body;
    const data = await teraboxService.fetchMedia(url);

    return ApiResponse.success(res, {
      message: "TeraBox media retrieved successfully",
      data,
    });
  });
}

module.exports = new TeraboxController();
