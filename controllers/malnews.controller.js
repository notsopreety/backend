const malnewsService = require("../services/malnews.service");
const ApiResponse = require("../utils/apiResponse");
const asyncHandler = require("../utils/asyncHandler");

/**
 * MyAnimeList News Controller
 * Mounted at /api/malnews (not the download category).
 *
 * GET /api/malnews        - news listing (?page=N, defaults to page 1)
 * GET /api/malnews/:id    - single article (?type=md returns markdown content)
 */
class MalnewsController {
  /**
   * GET /api/malnews
   * News listing, page 1 by default; ?page=N fetches another page.
   */
  list = asyncHandler(async (req, res) => {
    const { page } = req.validated.query;
    const data = await malnewsService.fetchList(page);

    return ApiResponse.success(res, {
      message: "MyAnimeList news list retrieved successfully",
      data,
    });
  });

  /**
   * GET /api/malnews/:id
   * Single article; ?type=md returns the content as markdown instead of HTML.
   */
  article = asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const markdown = req.query.type === "md";
    const data = await malnewsService.fetchArticle(id, { markdown });

    return ApiResponse.success(res, {
      message: "MyAnimeList news article retrieved successfully",
      data,
    });
  });
}

module.exports = new MalnewsController();
