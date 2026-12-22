const pinsearchService = require("../../services/download/pinsearch.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");

/**
 * Pinterest Image Search Controller
 */
class PinsearchController {
  /**
   * Handle GET /api/download/pinsearch?keywords=...&limit=...
   */
  search = asyncHandler(async (req, res) => {
    const { keywords, limit } = req.validated.query;
    const data = await pinsearchService.search(keywords, limit);

    return ApiResponse.success(res, {
      message: "Pinterest images retrieved successfully",
      data,
    });
  });
}

module.exports = new PinsearchController();
