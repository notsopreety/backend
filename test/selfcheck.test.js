const test = require("node:test");
const assert = require("node:assert/strict");
const { z } = require("zod");

const app = require("../index");
const validate = require("../middlewares/validate");
const cache = require("../middlewares/cache");
const memoryCache = require("../utils/cache");
const { spotifyDownloadSchema } = require("../schemas/download/spotify.schema");
const { pinterestDownloadSchema } = require("../schemas/download/pinterest.schema");
const { aiChatQuerySchema, aiChatBodySchema } = require("../schemas/ai.schema");

test("download schemas allow only real provider hosts", () => {
  for (const url of ["https://open.spotify.com/track/x", "https://spotify.link/x", "http://spotify.com/track/x"]) {
    assert.equal(spotifyDownloadSchema.safeParse({ url }).success, true, url);
  }
  for (const url of [
    "https://open.spotify.com.evil.com/track/x",
    "https://notspotify.com/track/x",
    "https://evil.com/?u=spotify.com",
    "ftp://open.spotify.com/track/x",
  ]) {
    assert.equal(spotifyDownloadSchema.safeParse({ url }).success, false, url);
  }

  for (const url of [
    "https://pin.it/x",
    "https://pinterest.com/pin/1",
    "https://uk.pinterest.com/pin/1",
    "https://pinterest.co.uk/pin/1",
  ]) {
    assert.equal(pinterestDownloadSchema.safeParse({ url }).success, true, url);
  }
  for (const url of [
    "https://pinterest.com.evil.com/pin/1",
    "https://pinterest.evil.com/pin/1",
    "ftp://pinterest.com/pin/1",
  ]) {
    assert.equal(pinterestDownloadSchema.safeParse({ url }).success, false, url);
  }
});

test("AI history strings are item-validated", () => {
  const badRole = '[{"role":"nope","content":"x"}]';
  assert.equal(aiChatQuerySchema.safeParse({ prompt: "hi", history: badRole }).success, false);
  assert.equal(aiChatBodySchema.safeParse({ prompt: "hi", history: badRole }).success, false);
  assert.deepEqual(aiChatQuerySchema.parse({ prompt: "hi" }).history, []);
  assert.deepEqual(aiChatBodySchema.parse({ prompt: "hi" }).history, []);
});

test("validate replaces sanitized query even on an Express-style getter", () => {
  const req = Object.create({ get query() { return { page: "2", junk: "x" }; } });
  const res = {};
  validate({ query: z.object({ page: z.string().transform(Number) }) })(req, res, () => {});
  assert.equal(req.query.page, 2);
  assert.equal(req.query.junk, undefined);
});

test("cache has() does not move hit/miss metrics", () => {
  memoryCache.clear();
  memoryCache.set("k", 1, 60);
  const before = memoryCache.getStats();
  memoryCache.has("k");
  memoryCache.has("missing");
  const after = memoryCache.getStats();
  assert.equal(after.hits, before.hits);
  assert.equal(after.misses, before.misses);
});

test("cache key ignores stripped query junk", () => {
  memoryCache.clear();
  const request = (junk) => ({
    method: "GET",
    originalUrl: `/x?url=a&junk=${junk}`,
    query: { url: "a", junk },
    validated: { query: { url: "a" } },
    headers: {},
  });
  const response = () => ({
    statusCode: 200,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status() { return this; },
    json(body) { this.body = body; return this; },
  });

  const first = response();
  cache(60)(request("1"), first, () => {});
  first.json({ ok: true });

  const second = response();
  cache(60)(request("2"), second, () => {});
  assert.equal(second.headers["X-Cache"], "HIT");
});

test("HTTP contract and AI model allowlist", async (t) => {
  const server = app.listen(0);
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (path, options) => fetch(base + path, options);

  let res = await get("/api/health");
  assert.equal(res.status, 200);

  res = await get("/api/download/spotify?url=" + encodeURIComponent("https://open.spotify.com.evil.com/track/x"));
  assert.equal(res.status, 400);

  res = await get("/api/ai/chat?prompt=hi&model=" + encodeURIComponent("../../user/tokens/verify"));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error.message, /Unsupported model/);

  res = await get("/api/ai/models");
  assert.equal(res.status, 200);

  res = await get("/api/nope");
  assert.equal(res.status, 404);
});

test("GET /api/spotify/recent returns a clean Stats.fm mapping", async (t) => {
  const httpClient = require("../utils/httpClient");
  const originalGet = httpClient.get;
  httpClient.get = async () => ({
    data: {
      items: [
        {
          platform: "SPOTIFY",
          endTime: "2026-11-02T11:36:19.726Z",
          durationMs: 170769,
          contextId: "spotify:artist:6NTcSISlIHPvDleyAkOTqP",
          track: {
            id: 299708721,
            name: "Dafli Wale - The Hustle Flip",
            durationMs: 170769,
            explicit: false,
            externalIds: { spotify: ["1DNq38bmMaJESaZhVbaqfx"] },
            spotifyPreview: null,
            albums: [{ id: 30521716, name: "MTV Hustle 4", image: "https://img/album" }],
            artists: [{ id: 1716759, name: "Aditya Pushkarna", image: "https://img/artist" }],
          },
        },
      ],
    },
  });
  t.after(() => { httpClient.get = originalGet; });

  const server = app.listen(0);
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const res = await fetch(`${base}/api/spotify/recent`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.data.total, 1);
  const stream = body.data.streams[0];
  assert.equal(stream.track.name, "Dafli Wale - The Hustle Flip");
  assert.equal(stream.track.duration, "2:50");
  assert.equal(stream.track.spotifyUrl, "https://open.spotify.com/track/1DNq38bmMaJESaZhVbaqfx");
  assert.equal(stream.artists[0].name, "Aditya Pushkarna");
  assert.equal(stream.album.name, "MTV Hustle 4");
  assert.equal(stream.context.spotifyUrl, "https://open.spotify.com/artist/6NTcSISlIHPvDleyAkOTqP");
  assert.equal("externalIds" in stream.track, false);
});
