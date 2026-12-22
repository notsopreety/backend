const express = require("express");
const router = express.Router();
const env = require("../config/env");
const ApiResponse = require("../utils/apiResponse");

// Explicit route imports (required for Vercel / serverless static analysis & bundling)
const aiRoutes = require("./ai.routes");
const spotifyRoutes = require("./download/spotify.routes");
const pinterestRoutes = require("./download/pinterest.routes");
const pinsearchRoutes = require("./download/pinsearch.routes");
const instagramRoutes = require("./download/instagram.routes");
const soundcloudRoutes = require("./download/soundcloud.routes");
const tiktokRoutes = require("./download/tiktok.routes");
const facebookRoutes = require("./download/facebook.routes");
const teraboxRoutes = require("./download/terabox.routes");
const malnewsRoutes = require("./malnews.routes");
const spotifyProfileRoutes = require("./spotify.routes");
const healthRoutes = require("./health.routes");
const patroRoutes = require("./patro.routes");

const routeDefinitions = [
  {
    name: "ai",
    mountPath: "/ai",
    routeModule: aiRoutes,
    file: "ai.routes.js",
  },
  {
    name: "download/spotify",
    mountPath: "/download/spotify",
    routeModule: spotifyRoutes,
    file: "download/spotify.routes.js",
  },
  {
    name: "download/pinterest",
    mountPath: "/download/pinterest",
    routeModule: pinterestRoutes,
    file: "download/pinterest.routes.js",
  },
  {
    name: "download/pinsearch",
    mountPath: "/download/pinsearch",
    routeModule: pinsearchRoutes,
    file: "download/pinsearch.routes.js",
  },
  {
    name: "download/instagram",
    mountPath: "/download/instagram",
    routeModule: instagramRoutes,
    file: "download/instagram.routes.js",
  },
  {
    name: "download/soundcloud",
    mountPath: "/download/soundcloud",
    routeModule: soundcloudRoutes,
    file: "download/soundcloud.routes.js",
  },
  {
    name: "download/tiktok",
    mountPath: "/download/tiktok",
    routeModule: tiktokRoutes,
    file: "download/tiktok.routes.js",
  },
  {
    name: "download/facebook",
    mountPath: "/download/facebook",
    routeModule: facebookRoutes,
    file: "download/facebook.routes.js",
  },
  {
    name: "download/terabox",
    mountPath: "/download/terabox",
    routeModule: teraboxRoutes,
    file: "download/terabox.routes.js",
  },
  {
    name: "malnews",
    mountPath: "/malnews",
    routeModule: malnewsRoutes,
    file: "malnews.routes.js",
  },
  {
    name: "spotify",
    mountPath: "/spotify",
    routeModule: spotifyProfileRoutes,
    file: "spotify.routes.js",
  },
  {
    name: "health",
    mountPath: "/health",
    routeModule: healthRoutes,
    file: "health.routes.js",
  },
  {
    name: "patro",
    mountPath: "/patro",
    routeModule: patroRoutes,
    file: "patro.routes.js",
  },
];

const registeredRoutes = [];

// Mount each route
routeDefinitions.forEach(({ name, mountPath, routeModule, file }) => {
  router.use(mountPath, routeModule);
  registeredRoutes.push({
    name,
    mountPath: `${env.API_PREFIX}${mountPath}`,
    file,
  });
});

// Root API discovery route: GET /api
router.get("/", (req, res) => {
  return ApiResponse.success(res, {
    message: "API Gateway is active",
    data: {
      version: "1.0.0",
      totalRoutes: registeredRoutes.length,
      routes: registeredRoutes,
    },
  });
});

// Download hub discovery: GET /api/download
router.get("/download", (req, res) => {
  return ApiResponse.success(res, {
    message: "Download routes",
    data: {
      endpoints: [
        `${env.API_PREFIX}/download/spotify`,
        `${env.API_PREFIX}/download/pinterest`,
        `${env.API_PREFIX}/download/pinsearch`,
        `${env.API_PREFIX}/download/instagram`,
        `${env.API_PREFIX}/download/soundcloud`,
        `${env.API_PREFIX}/download/tiktok`,
        `${env.API_PREFIX}/download/facebook`,
        `${env.API_PREFIX}/download/terabox`,
      ],
    },
  });
});

module.exports = {
  apiRouter: router,
  registeredRoutes,
};

