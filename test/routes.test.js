const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

// Isolate route tests from upstream, cache, and rate-limit state.
process.env.NODE_ENV = "test";
process.env.STATSFM_USER_ID = process.env.STATSFM_USER_ID || "test-user";
process.env.CACHE_ENABLED = "false";
process.env.RATE_LIMIT_MAX = "1000";
process.env.STRICT_RATE_LIMIT_MAX = "1000";

const app = require("../index");
const { registeredRoutes } = require("../routes");
const ApiError = require("../utils/apiError");
const aiService = require("../services/ai.service");
const spotifyDownloadService = require("../services/download/spotify.service");
const pinterestService = require("../services/download/pinterest.service");
const pinsearchService = require("../services/download/pinsearch.service");
const instagramService = require("../services/download/instagram.service");
const soundcloudService = require("../services/download/soundcloud.service");
const tiktokService = require("../services/download/tiktok.service");
const facebookService = require("../services/download/facebook.service");
const teraboxService = require("../services/download/terabox.service");
const malnewsService = require("../services/malnews.service");
const patroService = require("../services/patro.service");
const spotifyProfileService = require("../services/spotify.service");

const SPOTIFY_URL = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const PINTEREST_URL = "https://pin.it/abc123";
const INSTAGRAM_URL = "https://www.instagram.com/reel/DgLq1WmtcAO/";
const SOUNDCLOUD_URL = "https://soundcloud.com/boljani/cryoncueplease";
const TIKTOK_URL = "https://www.tiktok.com/@only_editz63/video/7715698835703745799";
const FACEBOOK_URL = "https://www.facebook.com/share/r/19Y4N7JM44/";
const TERABOX_URL = "https://1024terabox.com/s/1aoeT4RfIF0ARrYLHjFL0nA";

let server;
let base;

const spotifyStub = async (url) => ({
  platform: "spotify",
  originalUrl: url,
  title: "Stub Track",
});
const pinterestStub = async (url) => ({
  platform: "pinterest",
  originalUrl: url,
  title: "Stub Pin",
  medias: [],
});
const pinsearchStub = async (keywords, limit) => ({
  platform: "pinterest",
  keywords,
  limit,
  total: 2,
  images: [
    { id: "stub-1", image: "https://i.pinimg.com/originals/stub.jpg" },
    { id: "stub-2", image: "https://i.pinimg.com/originals/stub2.jpg" },
  ],
});
const instagramStub = async (url) => ({
  platform: "instagram",
  originalUrl: url,
  type: "video",
  medias: [],
});
const soundcloudStub = async (url) => ({
  platform: "soundcloud",
  originalUrl: url,
  title: "Stub Track",
});
const tiktokStub = async (url) => ({
  platform: "tiktok",
  originalUrl: url,
  type: "video",
  title: "Stub TikTok",
});
const facebookStub = async (url) => ({
  platform: "facebook",
  originalUrl: url,
  type: "video",
  title: "Stub Facebook Video",
});
const teraboxStub = async (url) => ({
  platform: "terabox",
  originalUrl: url,
  type: "video",
  title: "Stub TeraBox Video",
  files: [],
});
before(async () => {
  aiService.chat = async ({ prompt }) => ({ prompt, response: "stub", model: "stub" });
  spotifyDownloadService.fetchTrack = spotifyStub;
  pinterestService.fetchPin = pinterestStub;
  pinsearchService.search = pinsearchStub;
  instagramService.fetchMedia = instagramStub;
  soundcloudService.fetchTrack = soundcloudStub;
  tiktokService.fetchMedia = tiktokStub;
  facebookService.fetchMedia = facebookStub;
  teraboxService.fetchMedia = teraboxStub;
  malnewsService.fetchList = async (page) => ({
    items: [{ id: "75076478", title: "Stub News", link: "https://myanimelist.net/news/75076478" }],
    pagination: { current_page: page, has_next: true, next_page: 2, max_page: 100 },
  });
  malnewsService.fetchArticle = async (id, { markdown } = {}) => ({
    id,
    title: "Stub Article",
    author: "Stub Author",
    time: "1 hour ago",
    image: null,
    content: markdown ? "# Stub Article\n\nstub content" : "<p>stub content</p>",
    content_type: markdown ? "markdown" : "html",
  });
  patroService.getDetailedCalendar = async () => ({
    miti: { gatey: "1", mahina: "Test", baar: "Sunday", barsa: "2083" },
    isHoliday: false,
  });
  spotifyProfileService.getRecentStreams = async () => ({
    userId: "test-user",
    total: 0,
    streams: [],
  });
  spotifyProfileService.getTopTracks = async () => ({
    userId: "test-user",
    total: 0,
    tracks: [],
  });
  spotifyProfileService.getTopArtists = async () => ({
    userId: "test-user",
    total: 0,
    artists: [],
  });
  spotifyProfileService.getTopGenres = async () => ({
    userId: "test-user",
    total: 0,
    genres: [],
  });

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  if (server) {
    server.closeAllConnections();
    server.close();
  }
});

const getJson = async (path, options) => {
  const res = await fetch(base + path, options);
  const body = await res.json();
  return { res, body };
};

const postJson = (path, payload) =>
  getJson(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

const assertSuccess = (res, body) => {
  assert.equal(res.status, 200);
  assert.equal(body.success, true);
  assert.ok(body.meta.timestamp);
};

test("discovery, static root, health, and catalogs respond", async () => {
  let res = await fetch(base + "/");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);

  let result = await getJson("/?json=true");
  assertSuccess(result.res, result.body);
  assert.ok(result.body.data.endpoints.includes("/api/download/spotify"));

  result = await getJson("/api");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.routes.length, registeredRoutes.length);

  result = await getJson("/api/download");
  assertSuccess(result.res, result.body);
  assert.deepEqual(result.body.data.endpoints, [
    "/api/download/spotify",
    "/api/download/pinterest",
    "/api/download/pinsearch",
    "/api/download/instagram",
    "/api/download/soundcloud",
    "/api/download/tiktok",
    "/api/download/facebook",
    "/api/download/terabox",
  ]);

  result = await getJson("/api/health");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.status, "UP");
  assert.equal(typeof result.body.data.cache, "object");

  result = await getJson("/api/ai");
  assertSuccess(result.res, result.body);
  assert.ok(result.body.data.total > 0);

  result = await getJson("/api/ai/models");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.total, result.body.data.models.length);

  result = await getJson("/api/spotify");
  assertSuccess(result.res, result.body);
  assert.ok(result.body.data.endpoints.includes("/api/spotify/recent"));

  result = await getJson("/api/spotify/");
  assertSuccess(result.res, result.body);

  result = await getJson("/api/nope");
  assert.equal(result.res.status, 404);
  assert.equal(result.body.success, false);
  assert.equal(result.body.error.code, "HTTP_404");
});

test("AI chat works over GET and POST and rejects bad input", async () => {
  let result = await getJson(`/api/ai/chat?prompt=${encodeURIComponent("hello")}`);
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.response, "stub");

  result = await postJson("/api/ai/chat", { prompt: "hello" });
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.prompt, "hello");

  result = await getJson("/api/ai/chat");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.error.details[0].field, "prompt");

  const res = await fetch(base + "/api/ai/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{not json",
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, "INVALID_JSON");
});

test("Spotify download routes work for GET/POST and aliases", async () => {
  const query = `?url=${encodeURIComponent(SPOTIFY_URL)}`;
  const paths = ["/api/download/spotify", "/api/download/spotify/download"];

  for (const path of paths) {
    let result = await getJson(path + query);
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.platform, "spotify");

    result = await postJson(path, { url: SPOTIFY_URL });
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.originalUrl, SPOTIFY_URL);
  }

  let result = await getJson("/api/download/spotify?url=" + encodeURIComponent("https://evil.com/x"));
  assert.equal(result.res.status, 400);
  assert.equal(result.body.success, false);

  result = await getJson("/api/download/spotify");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.error.details[0].field, "url");
});

test("Pinterest download routes work for GET/POST and aliases", async () => {
  const query = `?url=${encodeURIComponent(PINTEREST_URL)}`;
  const paths = ["/api/download/pinterest", "/api/download/pinterest/download"];

  for (const path of paths) {
    let result = await getJson(path + query);
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.platform, "pinterest");

    result = await postJson(path, { url: PINTEREST_URL });
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.originalUrl, PINTEREST_URL);
  }

  let result = await getJson(
    "/api/download/pinterest?url=" + encodeURIComponent("https://pinterest.com.evil.com/x")
  );
  assert.equal(result.res.status, 400);

  result = await getJson("/api/download/pinterest");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.error.details[0].field, "url");
});

test("Pinterest search route validates keywords/limit and returns results", async () => {
  let result = await getJson("/api/download/pinsearch?keywords=ceramics");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.keywords, "ceramics");
  assert.equal(result.body.data.limit, 30);
  assert.equal(result.body.data.total, 2);

  result = await getJson(
    "/api/download/pinsearch?keywords=" + encodeURIComponent("  cats  ") + "&limit=5"
  );
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.keywords, "cats");
  assert.equal(result.body.data.limit, 5);

  for (const [path, field] of [
    ["/api/download/pinsearch", "keywords"],
    ["/api/download/pinsearch?keywords=%20%20", "keywords"],
    ["/api/download/pinsearch?keywords=cat&limit=0", "limit"],
    ["/api/download/pinsearch?keywords=cat&limit=abc", "limit"],
    ["/api/download/pinsearch?keywords=cat&limit=101", "limit"],
  ]) {
    result = await getJson(path);
    assert.equal(result.res.status, 400, path);
    assert.equal(result.body.success, false);
    assert.equal(result.body.error.details[0].field, field, path);
  }
});

test("Instagram download routes work for GET/POST and aliases", async () => {
  const query = `?url=${encodeURIComponent(INSTAGRAM_URL)}`;
  const paths = ["/api/download/instagram", "/api/download/instagram/download"];

  for (const path of paths) {
    let result = await getJson(path + query);
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.platform, "instagram");

    result = await postJson(path, { url: INSTAGRAM_URL });
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.originalUrl, INSTAGRAM_URL);
  }

  let result = await getJson(
    "/api/download/instagram?url=" + encodeURIComponent("https://instagram.com.evil.com/reel/x/")
  );
  assert.equal(result.res.status, 400);

  result = await getJson("/api/download/instagram");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.error.details[0].field, "url");
});

test("SoundCloud download routes work for GET/POST and aliases", async () => {
  const query = `?url=${encodeURIComponent(SOUNDCLOUD_URL)}`;
  const paths = ["/api/download/soundcloud", "/api/download/soundcloud/download"];

  for (const path of paths) {
    let result = await getJson(path + query);
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.platform, "soundcloud");

    result = await postJson(path, { url: SOUNDCLOUD_URL });
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.originalUrl, SOUNDCLOUD_URL);
  }

  let result = await getJson(
    "/api/download/soundcloud?url=" + encodeURIComponent("https://soundcloud.com.evil.com/track")
  );
  assert.equal(result.res.status, 400);

  result = await getJson("/api/download/soundcloud");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.error.details[0].field, "url");
});

test("TikTok download routes work for GET/POST and aliases", async () => {
  const query = `?url=${encodeURIComponent(TIKTOK_URL)}`;
  const paths = ["/api/download/tiktok", "/api/download/tiktok/download"];

  for (const path of paths) {
    let result = await getJson(path + query);
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.platform, "tiktok");

    result = await postJson(path, { url: TIKTOK_URL });
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.originalUrl, TIKTOK_URL);
  }

  let result = await getJson(
    "/api/download/tiktok?url=" + encodeURIComponent("https://vt.tiktok.com.evil.com/ZSGAyfeV6/")
  );
  assert.equal(result.res.status, 400);

  result = await getJson("/api/download/tiktok");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.error.details[0].field, "url");
});

test("Facebook download routes work for GET/POST and aliases", async () => {
  const query = `?url=${encodeURIComponent(FACEBOOK_URL)}`;
  const paths = ["/api/download/facebook", "/api/download/facebook/download"];

  for (const path of paths) {
    let result = await getJson(path + query);
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.platform, "facebook");

    result = await postJson(path, { url: FACEBOOK_URL });
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.originalUrl, FACEBOOK_URL);
  }

  let result = await getJson(
    "/api/download/facebook?url=" + encodeURIComponent("https://facebook.com.evil.com/share/r/x/")
  );
  assert.equal(result.res.status, 400);

  result = await getJson("/api/download/facebook");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.error.details[0].field, "url");
});

test("TeraBox download routes work for GET/POST and aliases", async () => {
  const query = `?url=${encodeURIComponent(TERABOX_URL)}`;
  const paths = ["/api/download/terabox", "/api/download/terabox/download"];

  for (const path of paths) {
    let result = await getJson(path + query);
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.platform, "terabox");

    result = await postJson(path, { url: TERABOX_URL });
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.originalUrl, TERABOX_URL);
  }

  let result = await getJson(
    "/api/download/terabox?url=" + encodeURIComponent("https://terabox.com.evil.com/s/1abc")
  );
  assert.equal(result.res.status, 400);

  result = await getJson("/api/download/terabox");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.error.details[0].field, "url");
});

test("MyAnimeList news routes return list and article", async () => {
  // Overview defaults to page 1
  let result = await getJson("/api/malnews");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.items.length, 1);
  assert.equal(result.body.data.items[0].title, "Stub News");
  assert.equal(result.body.data.pagination.current_page, 1);

  // List with explicit page (?page=N)
  result = await getJson("/api/malnews?page=3");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.pagination.current_page, 3);

  // Single article by id (/api/malnews/:id)
  result = await getJson("/api/malnews/75076478");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.id, "75076478");
  assert.equal(result.body.data.title, "Stub Article");
  assert.equal(result.body.data.content_type, "html");

  // Markdown variant (?type=md)
  result = await getJson("/api/malnews/75076478?type=md");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.content_type, "markdown");
  assert.equal(result.body.data.content, "# Stub Article\n\nstub content");

  // Non-numeric id -> 400
  result = await getJson("/api/malnews/abc");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.success, false);
  assert.equal(result.body.error.details[0].field, "id");
});

test("Patro routes return the calendar payload", async () => {
  for (const path of ["/api/patro", "/api/patro/detailed"]) {
    const result = await getJson(path);
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.miti.barsa, "2083");
  }
});

test("Spotify profile routes return their normalized sections", async () => {
  const expected = {
    "/api/spotify/recent": "streams",
    "/api/spotify/top/tracks": "tracks",
    "/api/spotify/top/artists": "artists",
    "/api/spotify/top/genres": "genres",
  };

  for (const [path, key] of Object.entries(expected)) {
    const { res, body } = await getJson(path);
    assertSuccess(res, body);
    assert.equal(body.data.userId, "test-user");
    assert.deepEqual(body.data[key], []);
  }
});

test("upstream failures return an operational 502 without leaking details", async () => {
  spotifyDownloadService.fetchTrack = async () => {
    throw ApiError.badGateway("upstream down");
  };

  try {
    const { res, body } = await getJson(
      "/api/download/spotify?url=" + encodeURIComponent(SPOTIFY_URL)
    );
    assert.equal(res.status, 502);
    assert.equal(body.success, false);
    assert.equal(body.error.message, "upstream down");
    assert.equal(body.error.details, null);
    assert.equal("stack" in body.error, false);
  } finally {
    spotifyDownloadService.fetchTrack = spotifyStub;
  }
});

test("every registered route mount is reachable", async () => {
  assert.ok(registeredRoutes.length > 0);

  for (const route of registeredRoutes) {
    const res = await fetch(base + route.mountPath);
    assert.notEqual(res.status, 404, `${route.mountPath} is not mounted`);
    assert.ok(res.status < 500, `${route.mountPath} returned ${res.status}`);
  }
});
