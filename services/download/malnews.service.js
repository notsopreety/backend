const cheerio = require("cheerio");
const httpClient = require("../../utils/httpClient");
const ApiError = require("../../utils/apiError");
const withRetry = require("../../utils/retry");

const MAL_NEWS_BASE = "https://myanimelist.net";
const MAL_NEWS_URL = `${MAL_NEWS_BASE}/news`;

// How many news units per page (fixed by the site)
const NEWS_PER_PAGE = 40;

/**
 * MyAnimeList News Service
 * Interfaces with myanimelist.net/news to extract news articles with pagination.
 */
class MalnewsService {
  /**
   * Scrape a single page of news units
   * @param {number} page - Page number (1-indexed)
   * @returns {Promise<Array>} Array of news unit data
   */
  async scrapePage(page = 1) {
    const url = page > 1 ? `${MAL_NEWS_URL}?p=${page}` : MAL_NEWS_URL;

    const { data: html } = await httpClient.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": "https://myanimelist.net/news/",
        "sec-ch-ua": "\"Chromium\";v=\"124\", \"Google Chrome\";v=\"124\", \"Not:A-Brand\";v=\"99\"",
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": "\"Linux\"",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "same-origin",
        "Sec-Fetch-User": "?1",
      },
      timeout: 30000,
    });

    if (!html || typeof html !== "string") {
      throw ApiError.badGateway("MAL news provider unavailable");
    }

    const $ = cheerio.load(html);

    const newsList = [];

    $(".news-unit.clearfix.rect").each((_, el) => {
      const $el = $(el);

      // Extract image
      const imageEl = $el.find("a.image-link img.lazyload").first();
      let image = null;
      if (imageEl.length) {
        image = imageEl.attr("src") || null;
        if (image && image.startsWith("//")) {
          image = "https:" + image;
        }
      }

      // Extract title and link
      const titleEl = $el.find("p.title a").first();
      let title = null;
      let link = null;
      if (titleEl.length) {
        title = titleEl.text().trim();
        link = titleEl.attr("href") || null;
        if (link && link.startsWith("//")) {
          link = "https:" + link;
        } else if (!link.startsWith("http")) {
          link = MAL_NEWS_BASE + link;
        }
      }

      // Extract text/summary
      const textEl = $el.find("div.text").first();
      let text = null;
      if (textEl.length) {
        text = textEl.text().trim();
        // Clean up excessive whitespace
        text = text.replace(/\s+/g, " ").trim();
        // Truncate very long summaries
        if (text.length > 500) {
          text = text.slice(0, 500) + "...";
        }
      }

      // Extract info (time + author + tags)
      const infoEl = $el.find("div.information").first();
      let time = null;
      let author = null;
      let tags = [];

      if (infoEl.length) {
        const infoText = infoEl.text();

        // Extract time (e.g., "1 hour ago", "Yesterday, 9:06 AM")
        const timeMatch = infoText.match(/^(.*?)( by |,)/);
        if (timeMatch) {
          time = timeMatch[1].trim();
        }

        // Extract author
        const authorEl = infoEl.find("a").first();
        if (authorEl.length) {
          author = authorEl.text().trim();
        }

        // Extract tags
        const tagEls = infoEl.find("a.tag.tag-color1, a.tag.tag-color5");
        tagEls.each((_, el) => {
          const tagText = $(el).text().trim();
          if (tagText) tags.push(tagText);
        });
      }

      // Extract news ID from link
      const newsId = link ? link.split("/").pop() : null;

      if (newsId || title) {
        newsList.push({
          id: newsId || null,
          title: title || "Untitled",
          link: link || null,
          image: image || null,
          text: text || null,
          time: time || null,
          author: author || null,
          tags: tags.length ? tags : null,
        });
      }
    });

    return newsList;
  }

  /**
   * Fetch news with pagination
   * @param {number} page - Page number (1-indexed, default: 1)
   * @returns {Promise<Object>} Paginated news data
   */
  async fetchNews(page = 1) {
    // Validate page
    if (page < 1) page = 1;

    const news = await this.scrapePage(page);

    // Filter out completely empty entries
    const validNews = news.filter((n) => n.title && n.title !== "Untitled");

    const result = {
      data: validNews,
      pagination: {
        current_page: page,
        has_next: validNews.length > 0,
        next_page: page < 100 ? page + 1 : null,
        prev_page: page > 1 ? page - 1 : null,
        first_page: 1,
        last_page: 100, // Safe upper bound
      },
    };
    result.platform = "malnews";
    return result;
  }

  /**
   * Fetch a single news article by ID
   * @param {string} id - Numeric news ID
   * @returns {Promise<Object>} Full article data
   */
  async fetchArticle(id) {
    if (!id || !/^\d+$/.test(id)) {
      throw ApiError.notFound("News ID not found");
    }

    const url = `${MAL_NEWS_BASE}/news/${id}`;

    const { data: html } = await httpClient.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": "https://myanimelist.net/news/",
        "sec-ch-ua": "\"Chromium\";v=\"124\", \"Google Chrome\";v=\"124\", \"Not:A-Brand\";v=\"99\"",
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": "\"Linux\"",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "same-origin",
        "Sec-Fetch-User": "?1",
      },
      timeout: 30000,
    });

    if (!html || typeof html !== "string") {
      throw ApiError.badGateway("MAL news article unavailable");
    }

    const $ = cheerio.load(html);

    // Extract title
    let title = "";
    $("title").each((_, el) => {
      const t = $(el).text().trim();
      if (t) title = t;
    });

    // Extract article content
    let content = null;
    // Try various content containers
    const contentCandidates = $(".news-content-block, .content.clearfix, .content-left");

    if (contentCandidates.length) {
      const $content = $(contentCandidates[0]);

      // Remove script and style elements
      $content.find("script, style").remove();

      // Convert to HTML string
      content = $content.html();
      // Clean up empty content
      if (!content || content.trim().length < 50) {
        content = null;
      }
    }

    // Extract author
    let author = null;
    const authorEls = $(".news-info-block .information a, .information .author");
    if (authorEls.length) {
      author = authorEls.first().text().trim();
    }

    // Extract time
    let time = null;
    const timeEls = $(".news-info-block .information .time, .information .date");
    if (timeEls.length) {
      time = timeEls.first().text().trim();
    }

    // Extract image
    let image = null;
    const imgEl = $(".news-content-block img, .content img.userimg").first();
    if (imgEl.length) {
      image = imgEl.attr("src") || null;
      if (image && image.startsWith("//")) {
        image = "https:" + image;
      }
    }

    // Extract tags
    let tags = [];
    const tagEls = $("a.tag-tag-color1, a.tag-tag-color5, a.tag");
    tagEls.each((_, el) => {
      const tagText = $(el).text().trim();
      if (tagText && !tags.includes(tagText)) {
        tags.push(tagText);
      }
    });

    // Extract related news IDs from the page
    let relatedIds = [];
    const relatedLinks = $("a[href^='/news/']").map((_, el) => {
      const href = $(el).attr("href");
      const id = href.split("/").pop();
      return id;
    }).get();
    // Deduplicate and limit
    relatedIds = [...new Set(relatedIds)].filter((id) => id !== id).slice(0, 5);

    const result = {
      id: id,
      title: title || null,
      author: author || null,
      time: time || null,
      image: image || null,
      content: content || null,
      content_type: "html",
      tags: tags.length ? tags : null,
      related_news: relatedIds,
    };
    result.platform = "malnews";
    return result;
  }
}

module.exports = new MalnewsService();
