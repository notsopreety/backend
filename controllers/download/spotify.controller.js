const spotifyService = require("../../services/download/spotify.service");
const ApiResponse = require("../../utils/apiResponse");
const asyncHandler = require("../../utils/asyncHandler");

/**
 * Spotify Controller
 */
class SpotifyController {
  /**
   * Handle GET (query) and POST (body) /api/download/spotify
   */
  download = asyncHandler(async (req, res) => {
    const { url } = req.method === "GET" ? req.query : req.body;
    const data = await spotifyService.fetchTrack(url);

    return ApiResponse.success(res, {
      message: "Spotify track retrieved successfully",
      data,
    });
  });
}

module.exports = new SpotifyController();
