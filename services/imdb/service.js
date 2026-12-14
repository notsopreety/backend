const imdbClient = require("./client");
const { TITLE_QUERY, SEARCH_QUERY } = require("./queries");
const { list, mapTitle, mapSearchResult } = require("./mappers");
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
}

module.exports = new ImdbService();
