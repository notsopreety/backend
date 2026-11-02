const pinterestService = require("../../services/download/pinterest.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");

/**
 * Pinterest Controller
 */
class PinterestController {
  /**
   * Handle GET (query) and POST (body) /api/download/pinterest
   */
  download = asyncHandler(async (req, res) => {
    const { url } = req.method === "GET" ? req.query : req.body;
    const data = await pinterestService.fetchPin(url);

    return ApiResponse.success(res, {
      message: "Pinterest media retrieved successfully",
      data,
    });
  });
}

module.exports = new PinterestController();
