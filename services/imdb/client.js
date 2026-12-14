const httpClient = require("../../utils/httpClient");
const ApiError = require("../../utils/apiError");
const withRetry = require("../../utils/retry");

const IMDB_GRAPHQL_URL = "https://api.graphql.imdb.com/";

const IMDB_HEADERS = {
  "content-type": "application/json",
  origin: "https://www.imdb.com",
  referer: "https://www.imdb.com/",
  "x-imdb-client-name": "imdb-web-next",
  "x-imdb-user-country": "US",
  "x-imdb-user-language": "en-US",
};

/**
 * Low-level IMDb GraphQL client.
 * Executes a single upstream round trip with retry and GraphQL error handling.
 */
class ImdbClient {
  /**
   * @param {string} query - GraphQL query string
   * @param {Object} variables - GraphQL variables
   * @returns {Promise<Object>} Parsed `data` payload
   */
  async execute(query, variables) {
    const response = await withRetry(
      () =>
        httpClient.post(
          IMDB_GRAPHQL_URL,
          { query, variables },
          { headers: IMDB_HEADERS, timeout: 20000 }
        ),
      "IMDb"
    );

    const payload = response.data || {};

    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      throw ApiError.badGateway("IMDb could not return this result.");
    }

    return payload.data || {};
  }
}

module.exports = new ImdbClient();
