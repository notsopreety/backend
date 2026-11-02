const memoryCache = require("../utils/cache");
const cacheConfig = require("../config/cache.config");

/**
 * Express middleware to cache route responses in-memory
 * 
 * @param {number|Object} [options=300] - TTL in seconds or options object
 * @param {number} [options.ttl=300] - TTL in seconds
 * @param {Function} [options.keyGenerator] - Custom key generation function (req) => string
 * @returns {import('express').RequestHandler}
 */
const cacheMiddleware = (options = cacheConfig.defaultTTL) => {
  const ttl = typeof options === "number" ? options : options.ttl || cacheConfig.defaultTTL;
  const customKeyGenerator = typeof options === "object" ? options.keyGenerator : null;

  return (req, res, next) => {
    // Read from the raw URL: validate() strips unknown keys like noCache
    const [pathname, search = ""] = req.originalUrl.split("?");
    const bypassQuery = new URLSearchParams(search).get("noCache") === "true";

    // Skip if cache disabled or client requests bypass via header/query
    if (
      !cacheConfig.enabled ||
      req.headers["x-no-cache"] === "true" ||
      bypassQuery
    ) {
      res.setHeader("X-Cache", "BYPASS");
      return next();
    }

    // Generate unique cache key from validated data when available
    let cacheKey;
    if (typeof customKeyGenerator === "function") {
      cacheKey = customKeyGenerator(req);
    } else if (req.method === "GET") {
      cacheKey = `GET:${pathname}:${JSON.stringify(req.validated?.query ?? req.query)}`;
    } else if (req.method === "POST") {
      cacheKey = `POST:${pathname}:${JSON.stringify(req.validated?.body ?? req.body ?? {})}`;
    } else {
      // Non-GET/POST methods bypass cache
      res.setHeader("X-Cache", "BYPASS");
      return next();
    }

    // Check if key exists in cache
    const cachedResponse = memoryCache.get(cacheKey);

    if (cachedResponse) {
      res.setHeader("X-Cache", "HIT");
      res.setHeader("X-Cache-TTL", ttl);
      return res.status(200).json(cachedResponse);
    }

    // Cache MISS: intercept res.json to capture response payload
    res.setHeader("X-Cache", "MISS");
    res.setHeader("X-Cache-TTL", ttl);

    const originalJson = res.json.bind(res);

    res.json = (body) => {
      // Only cache successful 2xx responses
      if (res.statusCode >= 200 && res.statusCode < 300 && body) {
        memoryCache.set(cacheKey, body, ttl);
      }
      return originalJson(body);
    };

    next();
  };
};

module.exports = cacheMiddleware;
