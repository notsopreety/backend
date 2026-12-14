const httpClient = require("../../utils/httpClient");
const ApiError = require("../../utils/apiError");
const withRetry = require("../../utils/retry");

const TERABOX_BASE = "https://teraboxdownloaders.com";
const AJAX_URL = `${TERABOX_BASE}/wp-admin/admin-ajax.php`;

// Provider reports duration in seconds (e.g. 249 -> "4:09", 3661 -> "1:01:01").
const formatDurationSeconds = (seconds) => {
  const total = Number(seconds);
  if (!Number.isFinite(total) || total <= 0) return null;
  const t = Math.round(total);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};

const extensionOf = (name = "") => {
  const ext = String(name).split(".").pop().toLowerCase();
  return /^[a-z0-9]{1,10}$/.test(ext) ? ext : "";
};

// The provider derives file type from the extension, not its file_type field.
const typeOf = (name) => {
  const ext = extensionOf(name);
  if (["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "3gp"].includes(ext)) return "video";
  if (["mp3", "wav", "flac", "aac", "ogg", "wma", "m4a"].includes(ext)) return "audio";
  if (["jpg", "jpeg", "png", "gif", "bmp", "svg", "webp", "tiff"].includes(ext)) return "image";
  if (["pdf", "doc", "docx", "txt", "rtf", "odt"].includes(ext)) return "document";
  return "file";
};

const streamUrlsOf = (value) => {
  if (typeof value === "string" && value.trim()) return { default: value.trim() };
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, url]) => typeof url === "string" && url.trim())
  );
};

const mapFile = (file = {}) => ({
  name: file.name || null,
  type: typeOf(file.name),
  extension: extensionOf(file.name) || null,
  size: file.size || null,
  quality: file.quality ?? null,
  duration: formatDurationSeconds(file.duration),
  durationSeconds: Number.isFinite(Number(file.duration)) && Number(file.duration) > 0 ? Number(file.duration) : null,
  thumbnail: file.thumbnail_url || null,
  downloadUrl: file.download_url || null,
  streamUrls: streamUrlsOf(file.stream_urls),
  subtitleUrl: file.subtitle_url || null,
  zipUrl: file.zip_url || null,
  path: file.path || null,
  folder: file.folder || null,
});

const normalize = (data, originalUrl) => {
  const files = (Array.isArray(data.files) ? data.files : []).map(mapFile).filter((f) => f.name);
  const folders = (Array.isArray(data.folders) ? data.folders : []).map((folder) => ({
    name: folder?.name || null,
    path: folder?.path || null,
  }));
  if (!files.length && !folders.length) return null;

  const first = files[0] || null;
  return {
    platform: "terabox",
    originalUrl,
    type: first ? first.type : "folder",
    title: (typeof data.title === "string" && data.title.replace(/^\/+/, "")) || first?.name || null,
    totalFiles: data.total_files ?? files.length,
    totalSize: data.total_size || null,
    thumbnail: first?.thumbnail || null,
    duration: first?.duration || null,
    downloadUrl: first?.downloadUrl || Object.values(first?.streamUrls || {})[0] || null,
    files,
    folders,
    hasMore: Boolean(data.has_more),
    nextPage: data.next_page ?? null,
  };
};

/**
 * TeraBox Download Service
 * Resolves TeraBox share links through teraboxdownloaders.com: read the
 * WordPress nonce from the homepage, POST action=terabox_fetch to
 * admin-ajax.php, and normalize the returned file listing. A "security
 * check" failure means the nonce rotated — refresh it (cache-busted
 * homepage fetch, like the site's own JS) and retry once.
 */
class TeraboxService {
  async fetchNonce(cacheBust = false) {
    const url = cacheBust ? `${TERABOX_BASE}/?td_nonce_ref=${Date.now()}` : `${TERABOX_BASE}/`;
    const { data: homepage } = await httpClient.get(url, {
      headers: { Referer: `${TERABOX_BASE}/` },
      timeout: 20000,
    });
    const nonce = /terabox_ajax\s*=\s*\{[^}]*?"nonce":"([a-f0-9]{10})"/.exec(
      typeof homepage === "string" ? homepage : ""
    )?.[1];
    if (!nonce) throw new Error("TeraBox provider nonce not found");
    return nonce;
  }

  async postFetch(nonce, url) {
    const body = new URLSearchParams({ action: "terabox_fetch", nonce, url });
    const { data } = await httpClient.post(AJAX_URL, body, {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Requested-With": "XMLHttpRequest",
        Origin: TERABOX_BASE,
        Referer: `${TERABOX_BASE}/`,
      },
      timeout: 30000,
    });
    return data || {};
  }

  /**
   * One resolve attempt. A provider error payload (success:false other than
   * the nonce-rotated "security check") is a definitive "could not resolve
   * this share" (null -> 404); nonce/transport failures are retryable errors.
   * @param {string} url
   * @returns {Promise<Object|null>}
   */
  async resolveOnce(url) {
    let payload = await this.postFetch(await this.fetchNonce(), url);

    if (!payload.success && /security check/i.test(String(payload.data || ""))) {
      payload = await this.postFetch(await this.fetchNonce(true), url);
      if (!payload.success && /security check/i.test(String(payload.data || ""))) {
        throw new Error("TeraBox provider security check failed");
      }
    }

    if (!payload.success || !payload.data || typeof payload.data !== "object") return null;
    return normalize(payload.data, url);
  }

  /**
   * Fetch file details for a given TeraBox share link (root listing)
   * @param {string} url - TeraBox share link
   * @returns {Promise<Object>}
   */
  async fetchMedia(url) {
    try {
      return await withRetry(
        async () => {
          const result = await this.resolveOnce(url);
          if (!result) {
            throw ApiError.notFound(
              "No files could be extracted for this TeraBox link. Please verify the share is public."
            );
          }
          return result;
        },
        "TeraBox Downloader Provider",
        { attempts: 2, delayMs: 1000 }
      );
    } catch (e) {
      // Exhausted transient failures (nonce rotation/transport) are upstream faults, not 500s
      if (e instanceof ApiError && e.statusCode === 500) {
        throw ApiError.badGateway("TeraBox downloader provider is unavailable right now.");
      }
      throw e;
    }
  }
}

module.exports = new TeraboxService();
