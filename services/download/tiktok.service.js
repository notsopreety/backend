const cheerio = require("cheerio");
const httpClient = require("../../utils/httpClient");
const ApiError = require("../../utils/apiError");
const withRetry = require("../../utils/retry");

const SSSTIK_BASE = "https://ssstik.io";

// ssstik rotates its resolve path/token in the homepage's inline config
// (s_furl / s_tt) — read them fresh instead of hardcoding.
const fetchResolveTokens = async () => {
  const { data: homepage } = await httpClient.get(`${SSSTIK_BASE}/`, { timeout: 20000 });
  const html = typeof homepage === "string" ? homepage : "";

  const sFurl = /s_furl\s*=\s*'([^']+)'/.exec(html)?.[1];
  const sTt = /s_tt\s*=\s*'([^']+)'/.exec(html)?.[1];

  if (!sFurl || !sTt) {
    throw ApiError.badGateway("TikTok downloader provider is unavailable right now.");
  }

  return { resolvePath: `/${sFurl}?url=dl`, tt: sTt };
};

const textOf = ($, selector) => {
  const text = $(selector).first().text()?.trim();
  return text ? text : null;
};

// ssstik renders results as an HTML card (no JSON API). Video cards carry a
// poster + no-watermark/MP3 anchors; photo posts carry a base64 slides_data JSON.
const parseResult = (html, originalUrl) => {
  const $ = cheerio.load(html);
  const card = $(".ssr-card").first();
  if (!card.length) return null;

  const author = {
    username: textOf($, ".ssr-author h2"),
    avatar: $("img.ssr-ava, .ssr-ring img").first().attr("src") || null,
  };

  const slidesData = $('input[name="slides_data"]').val();
  if (slidesData) {
    let slides;
    try {
      slides = JSON.parse(Buffer.from(slidesData, "base64").toString("utf8"));
    } catch {
      return null;
    }

    const medias = Object.keys(slides)
      .filter((key) => /^\d+$/.test(key))
      .sort((a, b) => Number(a) - Number(b))
      .map((key) => ({
        type: "image",
        width: slides[key].width ?? null,
        height: slides[key].height ?? null,
        downloadUrl: slides[key].url ?? null,
        thumbnail: slides[key].url ?? null,
      }))
      .filter((media) => media.downloadUrl);

    if (!medias.length) return null;

    return {
      platform: "tiktok",
      originalUrl,
      id: slides.item_id ? String(slides.item_id) : null,
      type: "photo",
      title: null,
      caption: null,
      author,
      thumbnail: medias[0].downloadUrl,
      duration: null,
      downloadUrl: medias[0].downloadUrl,
      mp3Url: slides.music || null,
      previewUrl: null,
      stats: null,
      medias,
    };
  }

  const posterEl = $(".ssr-poster").first();
  if (!posterEl.length) return null;

  const posterStyle = posterEl.attr("style") || "";
  const thumbnail = /url\(['"]?([^'")]+)['"]?\)/.exec(posterStyle)?.[1] || null;
  const previewUrl =
    /ssrPreview\('([^']+)'\)/.exec(posterEl.attr("onclick") || "")?.[1] || null;
  const downloadUrl = $("a.without_watermark").first().attr("href") || null;

  if (!downloadUrl) return null;

  const statTexts = $(".ssr-stats span")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean);

  return {
    platform: "tiktok",
    originalUrl,
    id: /ssstik\/(\d+)/.exec(downloadUrl)?.[1] || null,
    type: "video",
    title: textOf($, ".ssr-caption"),
    caption: textOf($, ".ssr-caption"),
    author,
    thumbnail,
    duration: textOf($, ".ssr-dur"),
    downloadUrl,
    mp3Url: $("a.music").first().attr("href") || null,
    previewUrl,
    stats:
      statTexts.length >= 3
        ? { likes: statTexts[0], comments: statTexts[1], shares: statTexts[2] }
        : null,
    medias: [
      {
        type: "video",
        width: null,
        height: null,
        duration: textOf($, ".ssr-dur"),
        thumbnail,
        downloadUrl,
        previewUrl,
      },
    ],
  };
};

/**
 * TikTok Download Service
 * Resolves TikTok links through ssstik.io (POST /<s_furl>?url=dl) and parses
 * the returned result card for watermark-free media links.
 */
class TiktokService {
  /**
   * One resolve attempt. ssstik answers rapid repeat resolves with an empty
   * body (rate limit), so an empty response is a retryable plain Error while
   * a rendered error page parses to null (definitive "no media").
   * @param {string} url
   * @returns {Promise<Object|null>}
   */
  async resolveOnce(url) {
    const { resolvePath, tt } = await fetchResolveTokens();

    const body = new URLSearchParams({ id: url, locale: "en", tt });
    const { data: html } = await httpClient.post(`${SSSTIK_BASE}${resolvePath}`, body, {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Origin: SSSTIK_BASE,
        Referer: `${SSSTIK_BASE}/`,
        "HX-Request": "true",
      },
      timeout: 30000,
    });

    if (typeof html !== "string" || !html.trim()) {
      throw new Error("Empty response from TikTok downloader provider");
    }

    return parseResult(html, url);
  }

  /**
   * Fetch media details for a given TikTok video/photo URL
   * @param {string} url - TikTok media link
   * @returns {Promise<Object>}
   */
  async fetchMedia(url) {
    return withRetry(
      async () => {
        const result = await this.resolveOnce(url);
        if (!result) {
          throw ApiError.notFound(
            "No media could be extracted for this TikTok link. Please verify the post is public."
          );
        }

        return result;
      },
      "TikTok Downloader Provider",
      { attempts: 3, delayMs: 4000 }
    );
  }
}

module.exports = new TiktokService();
