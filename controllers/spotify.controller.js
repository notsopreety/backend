const spotifyService = require("../services/spotify.service");
const ApiResponse = require("../utils/apiResponse");
const asyncHandler = require("../utils/asyncHandler");

/**
 * Spotify Profile Controller (Stats.fm)
 */
class SpotifyController {
  /**
   * GET /api/spotify/recent
   */
  getRecent = asyncHandler(async (req, res) => {
    const data = await spotifyService.getRecentStreams();

    return ApiResponse.success(res, {
      message: "Recent Spotify streams retrieved successfully",
      data,
    });
  });
}

module.exports = new SpotifyController();
