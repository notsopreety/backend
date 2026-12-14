const httpClient = require("../../utils/httpClient");
const ApiError = require("../../utils/apiError");
const withRetry = require("../../utils/retry");

const INSTAVIDEODL_BASE = "https://instavideodl.com";

const absoluteUrl = (value) => {
  if (!value) return null;
  try {
    const url = new URL(value, INSTAVIDEODL_BASE);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
};

const mapItem = (item = {}) => ({
  type: item.kind === "video" ? "video" : "image",
  width: item.width ?? null,
  height: item.height ?? null,
  duration: item.duration ?? null,
  audioAvailable: Boolean(item.audioAvailable),
  filename: item.filename || null,
  thumbnail: absoluteUrl(item.previewUrl),
  downloadUrl: absoluteUrl(item.downloadUrl),
  coverUrl: absoluteUrl(item.coverUrl),
});

/**
 * Instagram Download Service
 * Interfaces with instavideodl.com resolve API to extract Instagram video/image media
 */
class InstagramService {
  constructor() {
    this.apiUrl = `${INSTAVIDEODL_BASE}/api/resolve`;
  }

  /**
   * Fetch media details for a given Instagram post/reel URL
   * @param {string} url - Instagram media link
   * @returns {Promise<Object>}
   */
  async fetchMedia(url) {
    return withRetry(async () => {
      const response = await httpClient.get(this.apiUrl, {
        params: { url },
        headers: {
          accept: "application/json, text/plain, */*",
          referer: `${INSTAVIDEODL_BASE}/`,
        },
        timeout: 20000,
      });

      const payload = response.data || {};
      const items = Array.isArray(payload.items) ? payload.items : [];
      if (items.length === 0) {
        throw ApiError.notFound(
          "No media could be extracted for this Instagram link. Please verify the post is public."
        );
      }

      const medias = items.map(mapItem);
      const primary = medias[0];

      return {
        platform: "instagram",
        originalUrl: url,
        type: primary.type,
        postType: payload.type || null,
        shortcode: payload.shortcode || null,
        title: payload.caption || null,
        caption: payload.caption || null,
        author: {
          username: payload.author?.username || null,
          name: payload.author?.name || null,
          avatar: absoluteUrl(payload.author?.avatar),
        },
        thumbnail: primary.thumbnail,
        downloadUrl: primary.downloadUrl,
        medias,
      };
    }, "Instagram Downloader Provider");
  }
}

module.exports = new InstagramService();
