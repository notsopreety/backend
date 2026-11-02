const spotifyService = require("../services/spotify.service");
const ApiResponse = require("../utils/apiResponse");
const asyncHandler = require("../utils/asyncHandler");

const respond = (message, load) =>
  asyncHandler(async (req, res) =>
    ApiResponse.success(res, { message, data: await load() })
  );

/**
 * Spotify Profile Controller (Stats.fm)
 */
class SpotifyController {
  /**
   * GET /api/spotify/recent
   */
  getRecent = respond("Recent Spotify streams retrieved successfully", () =>
    spotifyService.getRecentStreams()
  );

  /**
   * GET /api/spotify/top/tracks
   */
  getTopTracks = respond("Top weekly Spotify tracks retrieved successfully", () =>
    spotifyService.getTopTracks()
  );

  /**
   * GET /api/spotify/top/artists
   */
  getTopArtists = respond("Top weekly Spotify artists retrieved successfully", () =>
    spotifyService.getTopArtists()
  );

  /**
   * GET /api/spotify/top/genres
   */
  getTopGenres = respond("Top weekly Spotify genres retrieved successfully", () =>
    spotifyService.getTopGenres()
  );
}

module.exports = new SpotifyController();
