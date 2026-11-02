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

  /**
   * GET /api/spotify/top/tracks
   */
  getTopTracks = asyncHandler(async (req, res) => {
    const data = await spotifyService.getTopTracks();

    return ApiResponse.success(res, {
      message: "Top weekly Spotify tracks retrieved successfully",
      data,
    });
  });

  /**
   * GET /api/spotify/top/artists
   */
  getTopArtists = asyncHandler(async (req, res) => {
    const data = await spotifyService.getTopArtists();

    return ApiResponse.success(res, {
      message: "Top weekly Spotify artists retrieved successfully",
      data,
    });
  });

  /**
   * GET /api/spotify/top/genres
   */
  getTopGenres = asyncHandler(async (req, res) => {
    const data = await spotifyService.getTopGenres();

    return ApiResponse.success(res, {
      message: "Top weekly Spotify genres retrieved successfully",
      data,
    });
  });
}

module.exports = new SpotifyController();
