const httpClient = require("../../utils/httpClient");
const ApiError = require("../../utils/apiError");
const withRetry = require("../../utils/retry");

const PINTEREST_ORIGIN = "https://www.pinterest.com";
const RESOURCE_URL = `${PINTEREST_ORIGIN}/resource/BaseSearchResource/get/`;
// Cheap endpoint that issues the csrftoken/session cookies required by the resource API.
const SESSION_PRIME_URL = `${PINTEREST_ORIGIN}/robots.txt`;

const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36";

const absoluteUrl = (value) => {
  if (!value || typeof value !== "string") return null;
  try {
    const url = new URL(value, PINTEREST_ORIGIN);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
};

const cleanText = (value) => {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text || null;
};

const parseCookies = (setCookie) => {
  const cookies = {};
  const headers = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];

  for (const header of headers) {
    const pair = String(header).split(";")[0];
    const index = pair.indexOf("=");
    if (index > 0) {
      cookies[pair.slice(0, index).trim()] = pair.slice(index + 1);
    }
  }

  return cookies;
};

const mapImage = (image) => {
  if (!image || typeof image !== "object") return null;
  const url = absoluteUrl(image.url);
  if (!url) return null;
  return {
    url,
    width: Number.isFinite(image.width) ? image.width : null,
    height: Number.isFinite(image.height) ? image.height : null,
  };
};

const selectImage = (images) => {
  const candidates = [
    images.orig,
    images["736x"],
    images["474x"],
    images["236x"],
    images["170x"],
    ...Object.values(images),
  ];

  for (const candidate of candidates) {
    const mapped = mapImage(candidate);
    if (mapped) return mapped;
  }
  return null;
};

const mapPin = (item) => {
  if (!item || typeof item !== "object") return null;
  const images = item.images && typeof item.images === "object" ? item.images : {};
  const image = selectImage(images);
  if (!image) return null;

  const thumbnail =
    mapImage(images["236x"]) || mapImage(images["170x"]) || mapImage(images["474x"]) || image;
  const pinner = item.pinner && typeof item.pinner === "object" ? item.pinner : null;
  const id = item.id ? String(item.id) : null;

  return {
    id,
    title:
      cleanText(item.title) ||
      cleanText(item.grid_title) ||
      cleanText(item.auto_alt_text) ||
      cleanText(item.seo_alt_text),
    description: cleanText(item.description),
    image: image.url,
    thumbnail: thumbnail.url,
    width: image.width,
    height: image.height,
    pinUrl: id ? `${PINTEREST_ORIGIN}/pin/${encodeURIComponent(id)}/` : null,
    link: absoluteUrl(item.link),
    author:
      pinner && (pinner.username || pinner.full_name)
        ? {
            username: cleanText(pinner.username),
            fullName: cleanText(pinner.full_name),
            avatar: absoluteUrl(pinner.image_medium_url),
          }
        : null,
  };
};

/**
 * Pinterest Image Search Service
 * Uses Pinterest's internal BaseSearchResource API with cookies issued by the site.
 */
class PinsearchService {
  /**
   * Search Pinterest pins and normalize the image results
   * @param {string} keywords
   * @param {number} limit
   * @returns {Promise<Object>}
   */
  async search(keywords, limit = 30) {
    return withRetry(
      async () => {
        const prime = await httpClient.get(SESSION_PRIME_URL, {
          headers: {
            "user-agent": BROWSER_UA,
            accept: "*/*",
            "accept-language": "en-US,en;q=0.9",
          },
        });

        const cookies = parseCookies(prime.headers && prime.headers["set-cookie"]);
        if (!cookies.csrftoken) {
          throw ApiError.badGateway("Could not initialize a Pinterest search session");
        }

        const sourceUrl = `/search/pins/?q=${encodeURIComponent(keywords)}`;
        const options = {
          query: keywords,
          scope: "pins",
          page_size: limit,
          bookmarks: [],
        };
        const data = JSON.stringify({ options, context: {} });
        const body = new URLSearchParams({ source_url: sourceUrl, data }).toString();

        const response = await httpClient.post(RESOURCE_URL, body, {
          headers: {
            "user-agent": BROWSER_UA,
            accept: "application/json, text/javascript, */*, q=0.01",
            "accept-language": "en-US,en;q=0.9",
            "content-type": "application/x-www-form-urlencoded",
            origin: PINTEREST_ORIGIN,
            referer: `${PINTEREST_ORIGIN}/`,
            "x-csrftoken": cookies.csrftoken,
            "x-pinterest-appstate": "active",
            "x-pinterest-source-url": sourceUrl,
            "x-requested-with": "XMLHttpRequest",
            cookie: Object.entries(cookies)
              .map(([name, value]) => `${name}=${value}`)
              .join("; "),
          },
        });

        const results = response.data?.resource_response?.data?.results;
        if (!Array.isArray(results)) {
          throw ApiError.badGateway("Pinterest returned an unexpected search response");
        }

        const images = results
          .map(mapPin)
          .filter(Boolean)
          .slice(0, limit);

        return {
          platform: "pinterest",
          keywords,
          limit,
          total: images.length,
          images,
        };
      },
      "Pinterest Search API"
    );
  }
}

module.exports = new PinsearchService();
