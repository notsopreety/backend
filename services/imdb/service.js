const imdbClient = require("./client");
const {
  TITLE_QUERY,
  SEARCH_QUERY,
  GENRE_SEARCH_QUERY,
  TOP_METER_QUERY,
  CHART_TITLES_QUERY,
  TOP_METER_NAMES_QUERY,
  COMING_SOON_QUERY,
} = require("./queries");
const {
  list,
  total,
  mapTitle,
  mapSearchResult,
  mapMeterTitle,
  mapChartTitle,
  mapMeterName,
  mapComingSoonTitle,
} = require("./mappers");
const { GENRES, canonicalGenre } = require("./genres");
const ApiError = require("../../utils/apiError");

/**
 * IMDb Service
 * Uses IMDb's public GraphQL endpoint (the same one imdb.com calls) to fetch
 * title details and search results via the client and mappers.
 */
class ImdbService {
  /**
   * @param {string} id - IMDb title ID (tt...)
   * @returns {Promise<Object>}
   */
  async getTitle(id) {
    const data = await imdbClient.execute(TITLE_QUERY, { id });

    if (!data.title) {
      throw ApiError.notFound(`IMDb title '${id}' was not found`);
    }

    return mapTitle(data.title);
  }

  /**
   * @param {Object} params
   * @param {string} params.q - Search term
   * @param {number} params.limit - Page size
   * @param {string} [params.after] - Cursor from a previous response
   * @returns {Promise<Object>}
   */
  async search({ q, limit, after }) {
    const data = await imdbClient.execute(SEARCH_QUERY, { query: q, first: limit, after });
    const search = data.mainSearch || {};

    return {
      query: q,
      count: list(search).length,
      hasNextPage: Boolean(search.pageInfo?.hasNextPage),
      nextCursor: search.pageInfo?.endCursor ?? null,
      results: list(search).map((edge) => mapSearchResult(edge.entity)),
    };
  }

  /**
   * All genres supported by IMDb advanced search (exact display texts).
   * @returns {{ genres: string[] }}
   */
  getGenres() {
    return { genres: [...GENRES] };
  }

  /**
   * Genre-filtered title search (advancedTitleSearch).
   * @param {Object} params
   * @param {string} params.genre - Genre in any case ("action", "sci-fi"); normalized to IMDb display text
   * @param {string} [params.type] - Optional title-type filter ("movie" | "tvSeries")
   * @param {string} [params.q] - Optional title text constraint
   * @param {number} params.limit - Page size
   * @param {string} [params.after] - Cursor from a previous response
   * @returns {Promise<Object>}
   */
  async searchByGenre({ genre, type, q, limit, after }) {
    const canonical = canonicalGenre(genre);
    if (!canonical) {
      throw ApiError.badRequest(`Unsupported genre '${genre}'. Use GET /api/imdb/genres for the supported list.`);
    }

    const constraints = {
      genreConstraint: { anyGenreIds: [canonical] },
    };
    if (type) constraints.titleTypeConstraint = { anyTitleTypeIds: [type] };
    if (q) constraints.titleTextConstraint = { searchTerm: q };

    const data = await imdbClient.execute(GENRE_SEARCH_QUERY, {
      first: limit,
      after,
      constraints,
    });
    const search = data.advancedTitleSearch || {};

    return {
      genre: canonical,
      type: type ?? null,
      query: q ?? null,
      total: total(search),
      count: list(search).length,
      hasNextPage: Boolean(search.pageInfo?.hasNextPage),
      nextCursor: search.pageInfo?.endCursor ?? null,
      results: list(search).map((edge) => mapSearchResult(edge.title)),
    };
  }

  /**
   * Titles on this week's IMDb meter chart ("Top 10 on IMDb this week").
   * shortcut: Fan Favorites / Top Picks homepage widgets need a real Amazon
   * session header, so both reuse this chart server-side (MOVIE / TOP_RATED).
   * @param {Object} params
   * @param {string} [params.type] - "ALL" | "MOVIE" | "TV"
   * @param {number} params.limit - Page size
   * @param {string} [params.after] - Cursor from a previous response
   */
  async getTopMeter({ type, limit, after }) {
    const meterType = ["ALL", "MOVIE", "TV"].includes(type) ? type : "ALL";
    const data = await imdbClient.execute(TOP_METER_QUERY, {
      first: limit,
      after,
      type: meterType,
    });
    const chart = data.topMeterTitles || {};

    return {
      type: meterType,
      count: list(chart).length,
      hasNextPage: Boolean(chart.pageInfo?.hasNextPage),
      nextCursor: chart.pageInfo?.endCursor ?? null,
      results: list(chart).map(mapMeterTitle),
    };
  }

  /**
   * Top picks stand-in: all-time top-rated movies chart.
   * @param {Object} params
   * @param {number} params.limit - Page size
   * @param {string} [params.after] - Cursor from a previous response
   */
  async getTopPicks({ limit, after }) {
    const data = await imdbClient.execute(CHART_TITLES_QUERY, { first: limit, after });
    const chart = data.chartTitles || {};

    return {
      chart: "TOP_RATED_MOVIES",
      count: list(chart).length,
      hasNextPage: Boolean(chart.pageInfo?.hasNextPage),
      nextCursor: chart.pageInfo?.endCursor ?? null,
      // Chart rank lives on the edge, so map raw edges (not list() nodes).
      results: (chart.edges || []).map(mapChartTitle),
    };
  }

  /**
   * Trending people (STARmeter chart).
   * @param {Object} params
   * @param {number} params.limit - Page size
   * @param {string} [params.after] - Cursor from a previous response
   */
  async getTrendingPeople({ limit, after }) {
    const data = await imdbClient.execute(TOP_METER_NAMES_QUERY, { first: limit, after });
    const chart = data.topMeterNames || {};

    return {
      count: list(chart).length,
      hasNextPage: Boolean(chart.pageInfo?.hasNextPage),
      nextCursor: chart.pageInfo?.endCursor ?? null,
      results: list(chart).map(mapMeterName),
    };
  }

  /**
   * Current & upcoming titles (comingSoon from today onward).
   * @param {Object} params
   * @param {string} [params.type] - "MOVIE" | "TV"
   * @param {number} params.limit - Page size
   * @param {string} [params.after] - Cursor from a previous response
   */
  async getUpcoming({ type, limit, after }) {
    const comingSoonType = type === "MOVIE" ? "MOVIE" : "TV";
    const data = await imdbClient.execute(COMING_SOON_QUERY, {
      first: limit,
      after,
      type: comingSoonType,
      date: new Date().toISOString().slice(0, 10),
    });
    const chart = data.comingSoon || {};

    return {
      type: comingSoonType,
      count: list(chart).length,
      hasNextPage: Boolean(chart.pageInfo?.hasNextPage),
      nextCursor: chart.pageInfo?.endCursor ?? null,
      results: list(chart).map(mapComingSoonTitle),
    };
  }
}

module.exports = new ImdbService();
