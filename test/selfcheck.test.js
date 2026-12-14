const test = require("node:test");
const assert = require("node:assert/strict");
const { z } = require("zod");

// Keep tests self-contained when .env is absent (CI)
process.env.STATSFM_USER_ID = process.env.STATSFM_USER_ID || "test-user";

const app = require("../index");
const validate = require("../middlewares/validate");
const cache = require("../middlewares/cache");
const memoryCache = require("../utils/cache");
const { spotifyDownloadSchema } = require("../schemas/download/spotify.schema");
const { pinterestDownloadSchema } = require("../schemas/download/pinterest.schema");
const { instagramDownloadSchema } = require("../schemas/download/instagram.schema");
const { soundcloudDownloadSchema } = require("../schemas/download/soundcloud.schema");
const { imdbTitleParamsSchema } = require("../schemas/imdb.schema");
const imdbService = require("../services/imdb");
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

test("Instagram download schema allows only Instagram hosts", () => {
  for (const url of [
    "https://www.instagram.com/reel/DgLq1WmtcAO/",
    "https://instagram.com/p/Dg4Yz4CEuXT/?utm_source=ig_web_copy_link",
    "https://instagr.am/p/x/",
    "http://m.instagram.com/p/x/",
  ]) {
    assert.equal(instagramDownloadSchema.safeParse({ url }).success, true, url);
  }
  for (const url of [
    "https://instagram.com.evil.com/p/x/",
    "https://instagram.evil.com/p/x/",
    "https://notinstagram.com/p/x/",
    "ftp://instagram.com/p/x/",
  ]) {
    assert.equal(instagramDownloadSchema.safeParse({ url }).success, false, url);
  }
});

test("SoundCloud download schema allows only SoundCloud hosts", () => {
  for (const url of [
    "https://soundcloud.com/boljani/cryoncueplease",
    "https://on.soundcloud.com/abc",
    "https://m.soundcloud.com/a/b",
    "https://snd.sc/abc",
    "http://soundcloud.com/a/b",
  ]) {
    assert.equal(soundcloudDownloadSchema.safeParse({ url }).success, true, url);
  }
  for (const url of [
    "https://soundcloud.com.evil.com/a/b",
    "https://soundcloud.evil.com/a/b",
    "https://notsoundcloud.com/a/b",
    "ftp://soundcloud.com/a/b",
  ]) {
    assert.equal(soundcloudDownloadSchema.safeParse({ url }).success, false, url);
  }
});

test("IMDb title schema accepts only tt IDs", () => {
  for (const id of ["tt1375666", "tt0903747", "TT1375666"]) {
    assert.equal(imdbTitleParamsSchema.safeParse({ id }).success, true, id);
  }
  for (const id of ["nm0000138", "1375666", "tt12", "tt12345678901", "../tt1375666"]) {
    assert.equal(imdbTitleParamsSchema.safeParse({ id }).success, false, id);
  }
});

test("IMDb genre normalization maps any case to canonical display text", () => {
  const { canonicalGenre } = require("../services/imdb/genres");
  assert.equal(canonicalGenre("action"), "Action");
  assert.equal(canonicalGenre("ACTION"), "Action");
  assert.equal(canonicalGenre("sci fi"), "Sci-Fi");
  assert.equal(canonicalGenre("Sci-Fi"), "Sci-Fi");
  assert.equal(canonicalGenre("film noir"), "Film-Noir");
  assert.equal(canonicalGenre("bogus"), null);
  assert.equal(canonicalGenre(""), null);
  assert.equal(canonicalGenre(undefined), null);
});

test("IMDb title normalization keeps all detail sections", async () => {
  const httpClient = require("../utils/httpClient");
  const originalPost = httpClient.post;
  const sample = {
    id: "tt1375666",
    titleText: { text: "Inception" },
    originalTitleText: { text: "Inception" },
    titleType: {
      id: "movie",
      text: "Movie",
      isSeries: false,
      isEpisode: false,
      canHaveEpisodes: false,
    },
    isAdult: false,
    releaseYear: { year: 2010, endYear: null },
    releaseDate: { year: 2010, month: 7, day: 16, country: { text: "United States" } },
    runtime: { seconds: 8880, displayableProperty: { value: { plainText: "2h 28m" } } },
    certificate: { rating: "PG-13" },
    ratingsSummary: { aggregateRating: 8.8, voteCount: 2897941, topRanking: { rank: 13 } },
    meterRanking: { currentRank: 146, rankChange: { changeDirection: "DOWN", difference: 33 } },
    genres: { genres: [{ id: "Adventure", text: "Adventure" }] },
    plot: { plotText: { plainText: "Dreams." } },
    primaryImage: {
      id: "rm1",
      url: "https://img/p.jpg",
      width: 700,
      height: 1037,
      caption: { plainText: "cap" },
    },
    images: {
      total: 533,
      edges: [{ node: { id: "rm2", url: "https://img/g.jpg", width: 10, height: 20 } }],
    },
    primaryImages: {
      total: 18,
      edges: [{ node: { id: "DE##rm3", image: { url: "https://img/de.jpg", width: 450, height: 658 } } }],
    },
    countriesOfOrigin: { countries: [{ id: "US", text: "United States" }] },
    spokenLanguages: { spokenLanguages: [{ id: "en", text: "English" }] },
    keywords: { total: 462, edges: [{ node: { text: "dream" } }] },
    credits: {
      total: 2,
      edges: [
        {
          node: {
            name: {
              id: "nm1",
              nameText: { text: "Leonardo DiCaprio" },
              primaryImage: { url: "https://img/a.jpg" },
            },
            category: { id: "actor", text: "Actor" },
            characters: [{ name: "Cobb" }],
          },
        },
      ],
    },
    principalCreditsV2: [
      {
        grouping: { text: "Director" },
        totalCredits: 1,
        credits: [{ name: { id: "nm2", nameText: { text: "Christopher Nolan" } } }],
      },
    ],
    companyCredits: {
      total: 1,
      edges: [
        {
          node: {
            company: { id: "co1", companyText: { text: "Warner Bros." } },
            category: { id: "production", text: "Production Companies" },
          },
        },
      ],
    },
    technicalSpecifications: {
      aspectRatios: { items: [{ aspectRatio: "2.39 : 1" }] },
      colorations: { items: [{ text: "Color" }] },
      soundMixes: { items: [{ text: "Dolby Digital" }] },
    },
    productionBudget: { budget: { amount: 160000000, currency: "USD" } },
    domesticGross: { total: { amount: 292587330, currency: "USD" } },
    worldwideGross: { total: { amount: 863656719, currency: "USD" } },
    openingWeekendGross: {
      gross: { total: { amount: 62785337, currency: "USD" } },
      weekendEndDate: "2010-07-18",
    },
    prestigiousAwardSummary: { award: { text: "Oscar" }, wins: 4, nominations: 4 },
    moreLikeThisTitles: {
      edges: [
        {
          node: {
            id: "tt0816692",
            titleText: { text: "Interstellar" },
            originalTitleText: { text: "Interstellar" },
            titleType: { id: "movie", text: "Movie" },
            releaseYear: { year: 2014 },
            ratingsSummary: { aggregateRating: 8.7, voteCount: 1 },
            primaryImage: { url: "https://img/i.jpg" },
            titleGenres: { genres: [{ genre: { text: "Adventure" } }] },
          },
        },
      ],
    },
    trivia: { total: 1, edges: [{ node: { text: { plainText: "Trivia" } } }] },
    goofs: {
      total: 1,
      edges: [{ node: { text: { plainText: "Goof" }, category: { text: "Continuity" } } }],
    },
    quotes: { total: 1, edges: [{ node: { lines: [{ text: "Line" }, { text: null }] } }] },
    faqs: {
      total: 1,
      edges: [{ node: { question: { plainText: "Q?" }, answer: { plainText: "A." } } }],
    },
    soundtrack: {
      total: 1,
      edges: [{ node: { text: "Song", comments: [{ plainText: "Music by X" }] } }],
    },
    akas: { total: 1, edges: [{ node: { text: "El origen" } }] },
    filmingLocations: { total: 1, edges: [{ node: { text: "Paris, France" } }] },
    episodes: null,
  };

  try {
    httpClient.post = async () => ({ data: { data: { title: sample } } });
    const data = await imdbService.getTitle("tt1375666");

    assert.equal(data.url, "https://www.imdb.com/title/tt1375666/");
    assert.equal(data.title, "Inception");
    assert.equal(data.type.name, "Movie");
    assert.equal(data.releaseDate.date, "2010-07-16");
    assert.equal(data.runtime.display, "2h 28m");
    assert.equal(data.rating.score, 8.8);
    assert.equal(data.poster.url, "https://img/p.jpg");
    assert.equal(data.images.total, 533);
    assert.equal(data.posters.items[0].url, "https://img/de.jpg");
    assert.deepEqual(data.genres, ["Adventure"]);
    assert.equal(data.credits.items[0].characters[0], "Cobb");
    assert.equal(data.principalCredits[0].people[0].name, "Christopher Nolan");
    assert.equal(data.companies.items[0].name, "Warner Bros.");
    assert.equal(data.boxOffice.worldwide.amount, 863656719);
    assert.equal(data.boxOffice.openingWeekend.weekendEndDate, "2010-07-18");
    assert.deepEqual(data.awards, { award: "Oscar", wins: 4, nominations: 4 });
    assert.equal(data.similarTitles[0].title, "Interstellar");
    assert.equal(data.goofs.items[0].category, "Continuity");
    assert.deepEqual(data.quotes.items[0], ["Line"]);
    assert.equal(data.faqs.items[0].answer, "A.");
    assert.equal(data.soundtrack.items[0].comments[0], "Music by X");
    assert.equal(data.akas.items[0], "El origen");
    assert.equal(data.episodes, null);

    httpClient.post = async () => ({ data: { errors: [{ message: "upstream" }] } });
    await assert.rejects(imdbService.getTitle("tt1375666"), /could not return/);

    httpClient.post = async () => ({ data: { data: { title: null } } });
    await assert.rejects(imdbService.getTitle("tt1375666"), /was not found/);
  } finally {
    httpClient.post = originalPost;
  }
});

test("SoundCloud download normalizes provider audio", async () => {
  const httpClient = require("../utils/httpClient");
  const soundcloudService = require("../services/download/soundcloud.service");
  const originalPost = httpClient.post;
  let data;

  httpClient.post = async () => ({
    data: {
      title: "cry on cue please",
      artist: "JANI",
      artwork: "https://i1.sndcdn.com/artworks.jpg",
      duration: 218952,
      resourceType: "Public track",
      formats: ["audio/mp4"],
      qualityLabel: "Best available",
      downloadUrl: "/api/download?url=abc",
      thumbnailUrl: "/api/thumbnail?url=abc",
      has320Kbps: false,
    },
  });

  try {
    data = await soundcloudService.fetchTrack("https://soundcloud.com/boljani/cryoncueplease");
    assert.equal(data.platform, "soundcloud");
    assert.equal(data.duration, "3:38");
    assert.equal(data.thumbnail, "https://i1.sndcdn.com/artworks.jpg");
    assert.equal(data.quality, "Best available");
    assert.equal(data.has320Kbps, false);
    assert.equal(data.downloadUrl, "https://soundloadmate.org/api/download/?url=abc");
    assert.equal(data.thumbnailUrl, "https://soundloadmate.org/api/thumbnail/?url=abc");

    httpClient.post = async () => ({
      data: { title: "x", downloadUrl: "javascript:alert(1)" },
    });
    await assert.rejects(
      soundcloudService.fetchTrack("https://soundcloud.com/a/b"),
      /Could not retrieve audio details/
    );

    httpClient.post = async () => {
      throw { response: { status: 400, data: { error: "Paste a complete public SoundCloud track link" } } };
    };
    await assert.rejects(
      soundcloudService.fetchTrack("https://soundcloud.com/a/b"),
      /Paste a complete public SoundCloud track link/
    );
  } finally {
    httpClient.post = originalPost;
  }
});

test("Instagram download normalizes provider media", async () => {
  const httpClient = require("../utils/httpClient");
  const instagramService = require("../services/download/instagram.service");
  const originalGet = httpClient.get;
  let data;

  httpClient.get = async () => ({
    data: {
      type: "carousel",
      shortcode: "X",
      caption: "cap",
      author: { username: "u", name: "n", avatar: "https://cdn/a.jpg" },
      items: [
        {
          kind: "image",
          width: 10,
          height: 20,
          filename: "a.jpg",
          previewUrl: "https://cdn/p.jpg",
          downloadUrl: "https://cdn/d.jpg",
        },
        {
          kind: "video",
          width: 10,
          height: 20,
          duration: 12.3,
          audioAvailable: true,
          filename: "b.mp4",
          previewUrl: "https://cdn/p2.jpg",
          downloadUrl: "javascript:alert(1)",
          coverUrl: "https://cdn/c.jpg",
        },
      ],
    },
  });

  try {
    data = await instagramService.fetchMedia("https://www.instagram.com/p/X/");
    assert.equal(data.platform, "instagram");
    assert.equal(data.type, "image");
    assert.equal(data.postType, "carousel");
    assert.equal(data.author.username, "u");
    assert.equal(data.medias.length, 2);
    assert.equal(data.medias[1].type, "video");
    assert.equal(data.medias[1].duration, 12.3);
    assert.equal(data.medias[1].downloadUrl, null);
    assert.equal(data.medias[1].coverUrl, "https://cdn/c.jpg");
    assert.equal(data.downloadUrl, "https://cdn/d.jpg");

    httpClient.get = async () => ({ data: { items: [] } });
    await assert.rejects(
      instagramService.fetchMedia("https://www.instagram.com/p/X/"),
      /No media could be extracted/
    );
  } finally {
    httpClient.get = originalGet;
  }
});

test("Spotify download resolves provider-relative audio URLs", async () => {
  const httpClient = require("../utils/httpClient");
  const spotifyDownloadService = require("../services/download/spotify.service");
  const originalPost = httpClient.post;
  let download;

  httpClient.post = async () => ({
    data: { data: { metadata: { name: "Laapata", download } } },
  });

  try {
    download = "/api/spotify/audio/abc";
    let data = await spotifyDownloadService.fetchTrack("https://open.spotify.com/track/x");
    assert.equal(data.downloadUrl, "https://musicfab.io/api/spotify/audio/abc");

    download = "https://cdn.example/audio.mp3";
    data = await spotifyDownloadService.fetchTrack("https://open.spotify.com/track/x");
    assert.equal(data.downloadUrl, "https://cdn.example/audio.mp3");

    download = "javascript:alert(1)";
    data = await spotifyDownloadService.fetchTrack("https://open.spotify.com/track/x");
    assert.equal(data.downloadUrl, null);
  } finally {
    httpClient.post = originalPost;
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
    on() { return this; },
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

  res = await get("/api/spotify/");
  assert.equal(res.status, 200);
  const spotifyIndex = await res.json();
  assert.ok(spotifyIndex.data.endpoints.includes("/api/spotify/recent"));

  res = await get("/api/spotify");
  assert.equal(res.status, 200);

  res = await get("/api/download");
  assert.equal(res.status, 200);
  const downloadIndex = await res.json();
  assert.ok(downloadIndex.data.endpoints.includes("/api/download/spotify"));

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

test("GET /api/spotify/top/* returns weekly, normalized data", async (t) => {
  const httpClient = require("../utils/httpClient");
  const originalGet = httpClient.get;
  const requests = [];

  const trackItem = {
    position: 1,
    streams: null,
    indicator: "SAME",
    track: {
      id: 352752891,
      name: "Makhamali - Official Studio Version",
      durationMs: 287041,
      explicit: false,
      externalIds: { spotify: ["5RehOvlxOdLGlqyB1xwD5i"] },
      spotifyPreview: "https://p.scdn.co/preview",
      albums: [{ id: 65488137, name: "Makhamali", image: "https://img/album" }],
      artists: [{ id: 28629787, name: "The Hulaki", image: "https://img/artist" }],
    },
  };
  const artistItem = {
    position: 1,
    streams: null,
    indicator: "SAME",
    artist: {
      id: 2932687,
      name: "JANI",
      image: "https://img/jani",
      followers: 266585,
      genres: ["desi hip hop"],
      spotifyPopularity: 52,
      externalIds: { spotify: ["63L8XYlQRWRGlg1d4ujXDc"] },
    },
  };
  const genreItem = {
    position: 1,
    streams: null,
    indicator: "SAME",
    artistCount: 1,
    genre: { tag: "desi hip hop" },
    previewArtists: [artistItem],
  };

  httpClient.get = async (url) => {
    requests.push(url);
    if (url.includes("/top/tracks")) return { data: { items: [trackItem] } };
    if (url.includes("/top/artists")) return { data: { items: [artistItem] } };
    if (url.includes("/top/genres")) return { data: { items: [genreItem] } };
    throw new Error(`unexpected url: ${url}`);
  };
  t.after(() => { httpClient.get = originalGet; });

  const server = app.listen(0);
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  let res = await fetch(`${base}/api/spotify/top/tracks`);
  let body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.data.total, 1);
  assert.equal("range" in body.data, false);
  assert.equal(body.data.tracks[0].position, 1);
  assert.equal(body.data.tracks[0].track.name, "Makhamali - Official Studio Version");
  assert.equal(body.data.tracks[0].track.duration, "4:47");
  assert.equal(body.data.tracks[0].track.spotifyUrl, "https://open.spotify.com/track/5RehOvlxOdLGlqyB1xwD5i");

  res = await fetch(`${base}/api/spotify/top/artists`);
  body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.data.artists[0].name, "JANI");
  assert.equal(body.data.artists[0].followers, 266585);
  assert.deepEqual(body.data.artists[0].genres, ["desi hip hop"]);
  assert.equal(body.data.artists[0].spotifyUrl, "https://open.spotify.com/artist/63L8XYlQRWRGlg1d4ujXDc");

  res = await fetch(`${base}/api/spotify/top/genres`);
  body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.data.genres[0].genre, "desi hip hop");
  assert.equal(body.data.genres[0].artistCount, 1);
  assert.equal(body.data.genres[0].artists[0].name, "JANI");

  assert.equal(requests.length, 3);
  assert.ok(requests.every((url) => url.includes("?range=weeks")));
});

test("cache evicts least-recently-used entries at maxEntries", () => {
  memoryCache.clear();
  const originalMax = memoryCache.maxEntries;
  memoryCache.maxEntries = 2;

  try {
    memoryCache.set("a", 1, 60);
    memoryCache.set("b", 2, 60);
    memoryCache.get("a"); // refresh "a", making "b" the oldest
    memoryCache.set("c", 3, 60);

    assert.equal(memoryCache.getStats().keysCount, 2);
    assert.equal(memoryCache.get("b"), null);
    assert.equal(memoryCache.get("a"), 1);
  } finally {
    memoryCache.maxEntries = originalMax;
    memoryCache.clear();
  }
});

test("withRetry retries transient errors but never ApiError", async () => {
  const withRetry = require("../utils/retry");
  const ApiError = require("../utils/apiError");

  let calls = 0;
  const result = await withRetry(
    async () => {
      calls++;
      if (calls < 2) throw new Error("transient");
      return "ok";
    },
    "Test Provider",
    { delayMs: 0 }
  );
  assert.equal(result, "ok");
  assert.equal(calls, 2);

  calls = 0;
  await assert.rejects(
    withRetry(
      async () => {
        calls++;
        throw ApiError.badRequest("stop now");
      },
      "Test Provider",
      { delayMs: 0 }
    ),
    /stop now/
  );
  assert.equal(calls, 1);
});

test("concurrent cache misses coalesce into one upstream call", async (t) => {
  const httpClient = require("../utils/httpClient");
  const originalGet = httpClient.get;
  memoryCache.clear();
  let calls = 0;

  httpClient.get = async () => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 50));
    return { data: { items: [] } };
  };
  t.after(() => {
    httpClient.get = originalGet;
    memoryCache.clear();
  });

  const server = app.listen(0);
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const responses = await Promise.all(
    Array.from({ length: 5 }, () => fetch(`${base}/api/spotify/recent`))
  );

  assert.equal(calls, 1);
  for (const res of responses) {
    assert.equal(res.status, 200);
  }
});
