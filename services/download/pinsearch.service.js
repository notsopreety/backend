const httpClient = require("../../utils/httpClient");
const ApiError = require("../../utils/apiError");
const withRetry = require("../../utils/retry");

const PINTEREST_ORIGIN = "https://www.pinterest.com";
const RESOURCE_URL = `${PINTEREST_ORIGIN}/resource/BaseSearchResource/get/`;
// Cheap endpoint that issues the csrftoken/session cookies required by the resource API.
const SESSION_PRIME_URL = `${PINTEREST_ORIGIN}/robots.txt`;

const BOARD_PIN_LIMIT = 500;
const BOARD_CONCURRENCY = 16;
const MAX_SEARCH_PAGES = 3;

const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36";

const isNumericId = (value) => /^\d+$/.test(String(value || ""));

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

const buildHeaders = (cookies, sourceUrl) => ({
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
});

const postResource = async (cookies, sourceUrl, resourceUrl, options) => {
  const body = new URLSearchParams({
    source_url: sourceUrl,
    data: JSON.stringify({ options, context: {} }),
  }).toString();

  const response = await httpClient.post(resourceUrl, body, {
    headers: buildHeaders(cookies, sourceUrl),
  });

  return response.data?.resource_response;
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

const mapPin = (item, pinId) => {
  if (!item || typeof item !== "object") return null;
  const images = item.images && typeof item.images === "object" ? item.images : {};
  const image = selectImage(images);
  if (!image) return null;
  const id = isNumericId(pinId) ? String(pinId) : null;
  if (!id) return null;

  const thumbnail =
    mapImage(images["236x"]) || mapImage(images["170x"]) || mapImage(images["474x"]) || image;
  const pinner = item.pinner && typeof item.pinner === "object" ? item.pinner : null;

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
    pinUrl: `${PINTEREST_ORIGIN}/pin/${id}/`,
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
   * Resolve opaque search pin IDs to numeric IDs via the pin's board.
   * Anonymous search returns e1_* IDs which do not open on /pin/<id>/;
   * BoardResource pins expose the matching numeric ID and image_signature.
   */
  getBoardPinMap(cookies, board, cache) {
    const boardId = String(board?.id || "");
    if (!/^\d+$/.test(boardId)) return Promise.resolve(new Map());
    if (cache.has(boardId)) return cache.get(boardId);

    const pinCount = Number(board.pin_count);
    const limit =
      Number.isFinite(pinCount) && pinCount > 0
        ? Math.min(Math.floor(pinCount), BOARD_PIN_LIMIT)
        : BOARD_PIN_LIMIT;

    const promise = postResource(cookies, "/", `${PINTEREST_ORIGIN}/resource/BoardResource/get/`, {
      board_id: boardId,
      field_set_key: "detailed",
      add_fields: `board.pins(limit:${limit}),pin.{id,image_signature}`,
    })
      .then((resource) => {
        const map = new Map();
        const pins = resource?.data?.pins;
        if (Array.isArray(pins)) {
          for (const pin of pins) {
            if (isNumericId(pin?.id) && typeof pin?.image_signature === "string") {
              map.set(pin.image_signature, String(pin.id));
            }
          }
        }
        return map;
      })
      .catch(() => new Map());

    cache.set(boardId, promise);
    return promise;
  }

  async addPageResults(items, cookies, boardCache, state, limit) {
    for (let start = 0; start < items.length && state.images.length < limit; start += BOARD_CONCURRENCY) {
      const chunk = items.slice(start, start + BOARD_CONCURRENCY);
      const pending = [];

      for (const item of chunk) {
        if (isNumericId(item.id)) continue;
        if (typeof item.image_signature !== "string" || !item.image_signature) continue;
        const boardId = String(item.board?.id || "");
        if (!/^\d+$/.test(boardId)) continue;
        pending.push(this.getBoardPinMap(cookies, item.board, boardCache));
      }
      await Promise.all(pending);

      for (const item of chunk) {
        if (state.images.length >= limit) break;
        let pinId = isNumericId(item.id) ? String(item.id) : null;
        if (!pinId && item.image_signature && item.board?.id) {
          const map = await boardCache.get(String(item.board.id));
          pinId = map?.get(item.image_signature) || null;
        }
        if (!pinId || state.pinIds.has(pinId)) continue;
        const mapped = mapPin(item, pinId);
        if (!mapped) continue;
        state.pinIds.add(pinId);
        state.images.push(mapped);
      }
    }
  }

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
        // Slightly over-fetch so a few unresolvable pins don't require another search page.
        const pageSize = Math.min(100, Math.max(limit, Math.ceil(limit * 1.35)));
        const state = { images: [], pinIds: new Set() };
        const boardCache = new Map();
        const seenItems = new Set();
        let bookmark = null;

        for (let page = 0; page < MAX_SEARCH_PAGES && state.images.length < limit; page++) {
          const options = {
            query: keywords,
            scope: "pins",
            page_size: pageSize,
            bookmarks: bookmark ? [bookmark] : [],
          };
          const resource = await postResource(cookies, sourceUrl, RESOURCE_URL, options);
          const results = resource?.data?.results;
          if (!Array.isArray(results)) {
            throw ApiError.badGateway("Pinterest returned an unexpected search response");
          }

          const fresh = [];
          for (const item of results) {
            if (!item || typeof item !== "object") continue;
            const key = item.id ? String(item.id) : null;
            if (!key || seenItems.has(key)) continue;
            seenItems.add(key);
            fresh.push(item);
          }
          await this.addPageResults(fresh, cookies, boardCache, state, limit);

          if (!results.length) break;
          const nextBookmark = resource.bookmark;
          if (!nextBookmark || nextBookmark === "-end-") break;
          bookmark = nextBookmark;
        }

        return {
          platform: "pinterest",
          keywords,
          limit,
          total: state.images.length,
          images: state.images,
        };
      },
      "Pinterest Search API"
    );
  }
}

module.exports = new PinsearchService();
