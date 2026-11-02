const httpClient = require("../utils/httpClient");
const ApiError = require("../utils/apiError");
const env = require("../config/env");

const STATSFM_BASE = "https://api-v2.stats.fm/api/v1";
const STATSFM_USER_ID = env.STATSFM_USER_ID;

const formatDuration = (ms) => {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
};

const parseContext = (contextId) => {
  const parts = String(contextId || "").split(":");
  if (parts.length !== 3 || parts[0] !== "spotify" || !parts[1] || !parts[2]) return null;
  return {
    type: parts[1],
    id: parts[2],
    spotifyUrl: `https://open.spotify.com/${parts[1]}/${parts[2]}`,
  };
};

const mapStream = (item) => {
  const track = item?.track || {};
  const artists = (track.artists || []).map((artist) => ({
    id: artist.id ?? null,
    name: artist.name ?? null,
    image: artist.image ?? null,
  }));
  const album = track.albums?.[0] || null;
  const spotifyId = track.externalIds?.spotify?.[0] || null;
  const durationMs = item?.durationMs ?? track.durationMs ?? null;

  return {
    playedAt: item?.endTime || null,
    platform: item?.platform ? item.platform.toLowerCase() : null,
    track: {
      id: track.id ?? null,
      name: track.name ?? null,
      durationMs,
      duration: formatDuration(durationMs),
      explicit: track.explicit ?? false,
      spotifyId,
      spotifyUrl: spotifyId ? `https://open.spotify.com/track/${spotifyId}` : null,
      previewUrl: track.spotifyPreview || null,
      image: album?.image || artists[0]?.image || null,
    },
    artists,
    album: album
      ? { id: album.id ?? null, name: album.name ?? null, image: album.image ?? null }
      : null,
    context: parseContext(item?.contextId),
  };
};

/**
 * Stats.fm service for the configured Spotify user
 */
class SpotifyService {
  async getRecentStreams() {
    try {
      const headers = {
        accept: "*/*",
        origin: "https://stats.fm",
        referer: "https://stats.fm/",
      };
      if (env.STATSFM_TOKEN) {
        headers.authorization = `Bearer ${env.STATSFM_TOKEN}`;
      }

      const { data } = await httpClient.get(
        `${STATSFM_BASE}/users/${encodeURIComponent(STATSFM_USER_ID)}/streams/recent`,
        { headers, timeout: 15000 }
      );

      const items = Array.isArray(data) ? data : data?.items || [];
      const streams = items.map(mapStream);

      return {
        userId: STATSFM_USER_ID,
        total: streams.length,
        streams,
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw httpClient.handleAxiosError(error, "Stats.fm");
    }
  }
}

module.exports = new SpotifyService();
