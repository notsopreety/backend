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
const instagramService = require("../services/download/instagram.service");
const soundcloudService = require("../services/download/soundcloud.service");
const imdbService = require("../services/imdb");
const patroService = require("../services/patro.service");
const spotifyProfileService = require("../services/spotify.service");

const SPOTIFY_URL = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const PINTEREST_URL = "https://pin.it/abc123";
const INSTAGRAM_URL = "https://www.instagram.com/reel/DgLq1WmtcAO/";
const SOUNDCLOUD_URL = "https://soundcloud.com/boljani/cryoncueplease";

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
const imdbStub = async (id) => ({
  source: "imdb",
  id,
  title: "Stub Title",
  url: `https://www.imdb.com/title/${id}/`,
});
const imdbSearchStub = async ({ q }) => ({
  query: q,
  count: 1,
  hasNextPage: false,
  nextCursor: null,
  results: [{ id: "tt1375666", title: "Stub Search Result", type: "Movie", year: 2010 }],
});
const imdbGenreStub = async ({ genre }) => {
  if (genre.toLowerCase() === "bogus") {
    const ApiError = require("../utils/apiError");
    throw ApiError.badRequest("Unsupported genre 'bogus'.");
  }
  return {
    genre: "Action",
    type: null,
    query: null,
    total: 1,
    count: 1,
    hasNextPage: false,
    nextCursor: null,
    results: [{ id: "tt1375666", title: "Stub Genre Result", type: "Movie", year: 2010 }],
  };
};
const imdbChartStub = async () => ({
  count: 1,
  hasNextPage: false,
  nextCursor: null,
  results: [{ id: "tt1375666", title: "Stub Chart Result", type: "Movie", year: 2010, rank: 1 }],
});
const imdbPeopleStub = async () => ({
  count: 1,
  hasNextPage: false,
  nextCursor: null,
  results: [{ id: "nm0000138", name: "Stub Person", rank: 1 }],
});

before(async () => {
  aiService.chat = async ({ prompt }) => ({ prompt, response: "stub", model: "stub" });
  spotifyDownloadService.fetchTrack = spotifyStub;
  pinterestService.fetchPin = pinterestStub;
  instagramService.fetchMedia = instagramStub;
  soundcloudService.fetchTrack = soundcloudStub;
  imdbService.getTitle = imdbStub;
  imdbService.search = imdbSearchStub;
  imdbService.searchByGenre = imdbGenreStub;
  imdbService.getTopMeter = imdbChartStub;
  imdbService.getTopPicks = imdbChartStub;
  imdbService.getUpcoming = imdbChartStub;
  imdbService.getTrendingPeople = imdbPeopleStub;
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
    "/api/download/instagram",
    "/api/download/soundcloud",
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

test("IMDb title route returns title details for a valid ID", async () => {
  let result = await getJson("/api/imdb/title/tt1375666");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.id, "tt1375666");
  assert.equal(result.body.data.title, "Stub Title");

  result = await getJson("/api/imdb/title/nm0000138");
  assert.equal(result.res.status, 400);
  assert.equal(result.body.error.details[0].field, "id");

  result = await getJson("/api/imdb/title/tt12");
  assert.equal(result.res.status, 400);
});

test("IMDb search route returns normalized results", async () => {
  const result = await getJson("/api/imdb/search?q=inception&limit=5");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.query, "inception");
  assert.equal(result.body.data.count, 1);
  assert.equal(result.body.data.hasNextPage, false);
  assert.equal(result.body.data.nextCursor, null);
  assert.equal(result.body.data.results[0].id, "tt1375666");
  assert.equal(result.body.data.results[0].title, "Stub Search Result");
});

test("IMDb search rejects empty or overlong query", async () => {
  let result = await getJson("/api/imdb/search?q=");
  assert.equal(result.res.status, 400);

  result = await getJson("/api/imdb/search?q=" + "a".repeat(101));
  assert.equal(result.res.status, 400);
});

test("IMDb genres route returns the supported genre list", async () => {
  const result = await getJson("/api/imdb/genres");
  assertSuccess(result.res, result.body);
  assert.ok(Array.isArray(result.body.data.genres));
  assert.ok(result.body.data.genres.includes("Sci-Fi"));
  assert.ok(result.body.data.genres.includes("Action"));
});

test("IMDb genre search returns normalized results and rejects bogus genres", async () => {
  let result = await getJson("/api/imdb/genre/action?limit=5");
  assertSuccess(result.res, result.body);
  assert.equal(result.body.data.genre, "Action");
  assert.equal(result.body.data.results[0].id, "tt1375666");

  result = await getJson("/api/imdb/genre/bogus");
  assert.equal(result.res.status, 400);
});

test("IMDb chart routes return normalized results", async () => {
  for (const path of ["/api/imdb/top-10", "/api/imdb/fan-favorites", "/api/imdb/top-picks", "/api/imdb/upcoming"]) {
    const result = await getJson(path + "?limit=5");
    assertSuccess(result.res, result.body);
    assert.equal(result.body.data.count, 1, path);
    assert.equal(result.body.data.results[0].id, "tt1375666", path);
  }

  const people = await getJson("/api/imdb/trending-people?limit=5");
  assertSuccess(people.res, people.body);
  assert.equal(people.body.data.results[0].name, "Stub Person");
});

test("IMDb chart routes reject invalid type filters", async () => {
  let result = await getJson("/api/imdb/top-10?type=bogus");
  assert.equal(result.res.status, 400);

  result = await getJson("/api/imdb/upcoming?type=book");
  assert.equal(result.res.status, 400);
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
