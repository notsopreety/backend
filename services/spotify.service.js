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

const mapArtists = (artists = []) =>
  artists.map((artist) => ({
    id: artist.id ?? null,
    name: artist.name ?? null,
    image: artist.image ?? null,
  }));

const mapAlbum = (track = {}) => {
  const album = track.albums?.[0];
  return album
    ? { id: album.id ?? null, name: album.name ?? null, image: album.image ?? null }
    : null;
};

const mapTrack = (track = {}) => {
  const album = mapAlbum(track);
  const artists = mapArtists(track.artists);
  const spotifyId = track.externalIds?.spotify?.[0] || null;
  const durationMs = track.durationMs ?? null;

  return {
    id: track.id ?? null,
    name: track.name ?? null,
    durationMs,
    duration: formatDuration(durationMs),
    explicit: track.explicit ?? false,
    spotifyId,
    spotifyUrl: spotifyId ? `https://open.spotify.com/track/${spotifyId}` : null,
    previewUrl: track.spotifyPreview || null,
    image: album?.image || artists[0]?.image || null,
  };
};

const mapArtist = (artist = {}) => {
  const spotifyId = artist.externalIds?.spotify?.[0] || null;
  return {
    id: artist.id ?? null,
    name: artist.name ?? null,
    image: artist.image ?? null,
    followers: artist.followers ?? null,
    genres: artist.genres || [],
    popularity: artist.spotifyPopularity ?? null,
    spotifyId,
    spotifyUrl: spotifyId ? `https://open.spotify.com/artist/${spotifyId}` : null,
  };
};

const mapStream = (item) => {
  const track = item?.track || {};
  const album = mapAlbum(track);

  return {
    playedAt: item?.endTime || null,
    platform: item?.platform ? item.platform.toLowerCase() : null,
    track: mapTrack(track),
    artists: mapArtists(track.artists),
    album,
    context: parseContext(item?.contextId),
  };
};

const mapRank = (item) => ({
  position: item?.position ?? null,
  streams: item?.streams ?? null,
  indicator: item?.indicator ?? null,
});

const mapTopTrack = (item) => {
  const track = item?.track || {};
  return {
    ...mapRank(item),
    track: mapTrack(track),
    artists: mapArtists(track.artists),
    album: mapAlbum(track),
  };
};

const mapTopArtist = (item) => ({
  ...mapRank(item),
  ...mapArtist(item?.artist || {}),
});

const mapTopGenre = (item) => ({
  ...mapRank(item),
  genre: item?.genre?.tag ?? null,
  artistCount: item?.artistCount ?? null,
  artists: (item?.previewArtists || []).map(mapTopArtist),
});

const authHeaders = () => {
  const headers = {
    accept: "*/*",
    origin: "https://stats.fm",
    referer: "https://stats.fm/",
  };
  if (env.STATSFM_TOKEN) {
    headers.authorization = `Bearer ${env.STATSFM_TOKEN}`;
  }
  return headers;
};

/**
 * Stats.fm service for the configured Spotify user
 */
class SpotifyService {
  async getItems(path) {
    if (!STATSFM_USER_ID) {
      throw new ApiError(503, "Spotify profile is not configured (STATSFM_USER_ID missing)");
    }

    try {
      const { data } = await httpClient.get(`${STATSFM_BASE}${path}`, {
        headers: authHeaders(),
        timeout: 15000,
      });
      return Array.isArray(data) ? data : data?.items || [];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw httpClient.handleAxiosError(error, "Stats.fm");
    }
  }

  async getSection(path, mapper) {
    const items = await this.getItems(
      `/users/${encodeURIComponent(STATSFM_USER_ID)}/${path}`
    );
    return items.map(mapper);
  }

  async getRecentStreams() {
    const streams = await this.getSection("streams/recent", mapStream);
    return { userId: STATSFM_USER_ID, total: streams.length, streams };
  }

  async getTopTracks() {
    const tracks = await this.getSection("top/tracks?range=weeks", mapTopTrack);
    return { userId: STATSFM_USER_ID, total: tracks.length, tracks };
  }

  async getTopArtists() {
    const artists = await this.getSection("top/artists?range=weeks", mapTopArtist);
    return { userId: STATSFM_USER_ID, total: artists.length, artists };
  }

  async getTopGenres() {
    const genres = await this.getSection("top/genres?range=weeks", mapTopGenre);
    return { userId: STATSFM_USER_ID, total: genres.length, genres };
  }
}

module.exports = new SpotifyService();
