const httpClient = require("./httpClient");
const ApiError = require("./apiError");

/**
 * Run an upstream operation with one retry for transient failures.
 * Operational ApiErrors are returned immediately (retrying will not fix them).
 *
 * @param {Function} operation
 * @param {string} serviceName
 * @param {{attempts?: number, delayMs?: number}} [options]
 */
const withRetry = async (
  operation,
  serviceName,
  { attempts = 2, delayMs = 600 } = {}
) => {
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof ApiError) throw error;
      lastError = error;
      if (attempt < attempts && delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw httpClient.handleAxiosError(lastError, serviceName);
};

module.exports = withRetry;
