const memoryCache = require("../utils/cache");
const cacheConfig = require("../config/cache.config");
const ApiResponse = require("../utils/apiResponse");

/**
 * Express middleware to cache route responses in-memory.
 * Identical concurrent misses are coalesced into one upstream call.
 *
 * @param {number|Object} [options=300] - TTL in seconds or options object
 * @param {number} [options.ttl=300] - TTL in seconds
 * @param {Function} [options.keyGenerator] - Custom key generation function (req) => string
 * @returns {import('express').RequestHandler}
 */
const cacheMiddleware = (options = cacheConfig.defaultTTL) => {
  const ttl = typeof options === "number" ? options : options.ttl || cacheConfig.defaultTTL;
  const customKeyGenerator = typeof options === "object" ? options.keyGenerator : null;
  const pending = new Map();

  const cacheControl = () => `public, max-age=${ttl}`;

  return (req, res, next) => {
    // Read from the raw URL: validate() strips unknown keys like noCache
    const [pathname, search = ""] = req.originalUrl.split("?");
    const bypassQuery = new URLSearchParams(search).get("noCache") === "true";
    const clientNoCache = (req.headers["cache-control"] || "").includes("no-cache");

    // Skip if cache disabled or client requests bypass via header/query
    if (
      !cacheConfig.enabled ||
      req.headers["x-no-cache"] === "true" ||
      clientNoCache ||
      bypassQuery
    ) {
      res.setHeader("X-Cache", "BYPASS");
      res.setHeader("Cache-Control", "no-store");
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
      res.setHeader("Cache-Control", "no-store");
      return next();
    }

    // Check if key exists in cache
    const cachedResponse = memoryCache.get(cacheKey);

    if (cachedResponse) {
      res.setHeader("X-Cache", "HIT");
      res.setHeader("X-Cache-TTL", ttl);
      res.setHeader("Cache-Control", cacheControl());
      return res.status(200).json(cachedResponse);
    }

    // Another request is already producing this key: wait for its response
    const waiters = pending.get(cacheKey);
    if (waiters) {
      res.setHeader("X-Cache", "COALESCED");
      res.setHeader("X-Cache-TTL", ttl);
      waiters.push(res);
      return;
    }

    const queue = [];
    pending.set(cacheKey, queue);
    res.setHeader("X-Cache", "MISS");
    res.setHeader("X-Cache-TTL", ttl);

    const originalJson = res.json.bind(res);

    res.json = (body) => {
      const statusCode = res.statusCode;
      const success = statusCode >= 200 && statusCode < 300;

      if (success && body) {
        memoryCache.set(cacheKey, body, ttl);
        res.setHeader("Cache-Control", cacheControl());
      } else {
        res.setHeader("Cache-Control", "no-store");
      }

      const queued = pending.get(cacheKey);
      if (queued) {
        pending.delete(cacheKey);
        for (const waiter of queued) {
          try {
            if (!waiter.headersSent) {
              waiter.setHeader("Cache-Control", success ? cacheControl() : "no-store");
              waiter.status(statusCode).json(body);
            }
          } catch {
            // Waiter disconnected; nothing left to send
          }
        }
      }

      return originalJson(body);
    };

    // If the producer dies before responding, release waiters instead of hanging them
    res.on("close", () => {
      const queued = pending.get(cacheKey);
      if (!queued) return;

      pending.delete(cacheKey);
      for (const waiter of queued) {
        try {
          if (!waiter.headersSent) {
            waiter.setHeader("Cache-Control", "no-store");
            ApiResponse.error(waiter, {
              statusCode: 503,
              message: "Request aborted before completion",
              code: "CLIENT_CLOSED_REQUEST",
            });
          }
        } catch {
          // Waiter disconnected
        }
      }
    });

    next();
  };
};

module.exports = cacheMiddleware;
