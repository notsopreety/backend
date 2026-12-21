const malnewsService = require("../../services/download/malnews.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");
const { malnewsPageSchema } = require("../../schemas/malnews.schema");
const { malnewsIdSchema } = require("../../schemas/malnews.schema");

/**
 * MyAnimeList News Controller
 */
class MalnewsController {
  /**
   * Handle GET /api/malnews?page=<n> (defaults to page 1)
   */
  getNews = asyncHandler(async (req, res) => {
    // Default to page 1 when no page query param provided
    const pageParam = req.query.page ? String(req.query.page) : "";
    const pageNum = malnewsPageSchema.safeParse({ page: pageParam }).success
      ? Math.max(1, parseInt(pageParam, 10))
      : 1;

    const data = await malnewsService.fetchNews(pageNum);

    return ApiResponse.success(res, {
      message: "MyAnimeLIST news retrieved successfully",
      data,
    });
  });

  /**
   * Handle GET /api/malnews/:id
   */
  getArticle = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const validation = malnewsIdSchema.safeParse({ id });

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_ID",
          message: validation.error.errors[0].message,
        },
      });
    }

    const data = await malnewsService.fetchArticle(id);

    if (!data.title) {
      return res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "News article not found",
        },
      });
    }

    return ApiResponse.success(res, {
      message: "MyAnimeLIST news article retrieved successfully",
      data,
    });
  });
}

module.exports = new MalnewsController();
