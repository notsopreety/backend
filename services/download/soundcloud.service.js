const httpClient = require("../../utils/httpClient");
const ApiError = require("../../utils/apiError");
const withRetry = require("../../utils/retry");
const formatDuration = require("../../utils/formatDuration");

const SOUNDLOADMATE_BASE = "https://soundloadmate.org";

const resolveUrl = (value) => {
  if (!value) return null;
  try {
    const url = new URL(value, SOUNDLOADMATE_BASE);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    // Provider 308-redirects /api/download -> /api/download/
    if (url.origin === SOUNDLOADMATE_BASE && !url.pathname.endsWith("/")) {
      url.pathname += "/";
    }
    return url.toString();
  } catch {
    return null;
  }
};

/**
 * SoundCloud Download Service
 * Interfaces with SoundLoadMate to resolve public SoundCloud tracks to audio links
 */
class SoundCloudService {
  constructor() {
    this.apiUrl = `${SOUNDLOADMATE_BASE}/api/resolve/`;
  }

  /**
   * Fetch audio details for a given SoundCloud track URL
   * @param {string} url - SoundCloud track link
   * @returns {Promise<Object>}
   */
  async fetchTrack(url) {
    return withRetry(async () => {
      let response;

      try {
        response = await httpClient.post(
          this.apiUrl,
          { url },
          {
            headers: {
              "content-type": "application/json",
              accept: "*/*",
              "accept-language": "en-US,en;q=0.9",
              origin: SOUNDLOADMATE_BASE,
              referer: `${SOUNDLOADMATE_BASE}/`,
            },
            timeout: 20000,
          }
        );
      } catch (error) {
        // Surface provider validation messages; let 5xx/network errors retry
        const upstreamStatus = error.response?.status;
        const upstreamMessage = error.response?.data?.error;
        if (upstreamMessage && upstreamStatus >= 400 && upstreamStatus < 500) {
          throw ApiError.badRequest(upstreamMessage);
        }
        throw error;
      }

      const data = response.data || {};
      const downloadUrl = resolveUrl(data.downloadUrl);

      if (!data.title || !downloadUrl) {
        throw ApiError.badGateway(
          "Could not retrieve audio details from the SoundCloud provider."
        );
      }

      return {
        platform: "soundcloud",
        originalUrl: url,
        title: data.title,
        artist: data.artist || null,
        durationMs: data.duration ?? null,
        duration: formatDuration(data.duration),
        thumbnail: resolveUrl(data.artwork),
        quality: data.qualityLabel || null,
        formats: Array.isArray(data.formats) ? data.formats : [],
        has320Kbps: Boolean(data.has320Kbps),
        downloadUrl,
        thumbnailUrl: resolveUrl(data.thumbnailUrl),
      };
    }, "SoundCloud Downloader Provider");
  }
}

module.exports = new SoundCloudService();
