const cheerio = require("cheerio");
const httpClient = require("../utils/httpClient");
const ApiError = require("../utils/apiError");

const MAL_NEWS_URL = "https://myanimelist.net/news";
const MAX_PAGE = 100;

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const absoluteUrl = (value) => {
  if (!value) return null;
  try {
    const url = new URL(value, MAL_NEWS_URL);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
};

// Handles both layouts:
//   list:    "TIME by AUTHOR | TYPE"            → time before "by"
//   article: "by AUTHORTIME | COMMENTS"         → time after "by", minus author
const parseTime = (infoText, author) => {
  if (!infoText) return null;
  const parts = infoText.split("by");

  // List layout: time appears before "by"
  const before = parts[0].trim().replace(/\s*\|\s*$/, "");
  if (before && before.length < 40) return before || null;

  // Article layout: time appears after "by", with the author glued in front
  const after = parts[1];
  if (after) {
    let t = after.split("|")[0];
    if (author) t = t.replace(author, "");
    return t.trim().replace(/\s*\|\s*$/, "") || null;
  }
  return null;
};

const parseListItem = ($, el) => {
  const element = $(el);
  const titleEl = element.find(".title a").first();
  const title = titleEl.text().trim() || null;
  const link = absoluteUrl(titleEl.attr("href")) || null;
  const image = absoluteUrl(element.find("a.image-link img").attr("src")) || null;
  const text = element.find(".text").text().trim() || null;
  const infoText = element.find(".info.di-ib").text().trim() || null;
  const author = element.find(".info.di-ib a").first().text().trim() || null;

  let newsId = null;
  if (link) {
    const parts = link.split("/").filter(Boolean);
    newsId = parts[parts.length - 1] || null;
  }

  return { id: newsId, title, link, image, text, time: parseTime(infoText, author), author };
};

// Minimal HTML → Markdown converter (no external dependency).
const htmlToMarkdown = (html) => {
  if (!html) return null;
  let md = String(html);

  // Headings
  md = md.replace(/<h([1-6])[^>]*>(.*?)<\/h\1>/gi, (_, level, inner) => {
    const h = "#".repeat(Number(level)) + " " + stripTags(inner).trim();
    return "\n" + h + "\n";
  });

  // Links: [text](url) — keep relative MAL links absolute
  md = md.replace(/<a[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, (_, href, inner) => {
    const text = stripTags(inner).trim();
    const url = href.startsWith("/") ? `https://myanimelist.net${href}` : href;
    return text ? `[${text}](${url})` : url;
  });

  // Images: ![alt](src)
  md = md.replace(/<img[^>]*src="([^"]*)"[^>]*>/gi, (_, src) => {
    const url = src.startsWith("//") ? `https:${src}` : src.startsWith("/") ? `https://myanimelist.net${src}` : src;
    return `![](${url})`;
  });

  // Bold / italic
  md = md.replace(/<\/?(b|strong)[^>]*>/gi, "**");
  md = md.replace(/<\/?(i|em)[^>]*>/gi, "*");

  // Paragraphs / line breaks
  md = md.replace(/<\/p><p>/gi, "\n\n");
  md = md.replace(/<br\s*\/?>/gi, "\n");
  md = md.replace(/<\/p>/gi, "\n");
  md = md.replace(/<\/div>/gi, "\n");
  md = md.replace(/<\/li>/gi, "\n");
  md = md.replace(/<\/h\d>/gi, "\n");

  // Strip remaining tags
  md = stripTags(md);

  // Unescape entities
  md = md
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, " ");

  // Collapse excess blank lines but keep paragraph breaks
  md = md.replace(/\n{3,}/g, "\n\n").trim();

  return md || null;
};

const stripTags = (html) => String(html).replace(/<[^>]*>/g, "");

/**
 * MyAnimeList News Service
 * Scrapes https://myanimelist.net/news for the news listing and individual
 * articles, ported from the malnews-scraper scraper.
 */
class MalnewsService {
  /**
   * Fetch the news listing for a page (default 1).
   * @param {number} page
   * @returns {Promise<{items: Object[], pagination: Object}>}
   */
  async fetchList(page = 1) {
    const p = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    if (p > MAX_PAGE) {
      throw ApiError.badRequest(`Maximum page number is ${MAX_PAGE}`, { max_page: MAX_PAGE });
    }

    const url = p > 1 ? `${MAL_NEWS_URL}?p=${p}` : MAL_NEWS_URL;
    const { data } = await httpClient.get(url, {
      headers: { "User-Agent": BROWSER_UA },
      timeout: 30000,
    });

    const $ = cheerio.load(data);
    const items = [];
    $(".news-unit.clearfix.rect").each((_, el) => {
      const item = parseListItem($, el);
      if (item.title || item.link) items.push(item);
    });

    return {
      items,
      pagination: {
        current_page: p,
        has_next: items.length > 0 && p < MAX_PAGE,
        next_page: p < MAX_PAGE ? p + 1 : null,
        max_page: MAX_PAGE,
      },
    };
  }

  /**
   * Fetch a single news article by numeric MyAnimeList news ID.
   * @param {string} id
   * @param {{markdown?: boolean}} opts
   * @returns {Promise<Object>}
   */
  async fetchArticle(id, { markdown = false } = {}) {
    const url = `https://myanimelist.net/news/${id}`;
    const { data } = await httpClient.get(url, {
      headers: { "User-Agent": BROWSER_UA },
      timeout: 30000,
    });

    const $ = cheerio.load(data);

    const title = $(".news-container h1.title a").text().trim() || null;
    const authorEl = $(".news-info-block .information a").first();
    const author = authorEl.text().trim() || null;

    const infoText = $(".news-info-block .information").text().trim();
    const time = parseTime(infoText, author);

    const image = absoluteUrl($(".content img.userimg").attr("src")) || null;

    const contentEl = $(".content");
    contentEl.find("script, style, .sns-unit").remove();

    contentEl.find("a").each((_, el) => {
      const href = $(el).attr("href");
      if (href && href.startsWith("/")) {
        $(el).attr("href", `https://myanimelist.net${href}`);
      }
    });

    contentEl.find("img").each((_, el) => {
      const src = $(el).attr("src");
      if (src && src.startsWith("//")) {
        $(el).attr("src", `https:${src}`);
      } else if (src && src.startsWith("/")) {
        $(el).attr("src", `https://myanimelist.net${src}`);
      }
    });

    const contentHtml = contentEl.html() || null;
    const content = markdown ? htmlToMarkdown(contentHtml) : contentHtml;

    if (!title && !content) {
      throw ApiError.notFound(`No MyAnimeList news article found with ID ${id}.`);
    }

    return {
      id,
      title,
      author,
      time,
      image,
      content,
      content_type: markdown ? "markdown" : "html",
    };
  }
}

module.exports = new MalnewsService();
