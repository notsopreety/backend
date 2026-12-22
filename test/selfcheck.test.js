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
const { pinsearchQuerySchema } = require("../schemas/download/pinsearch.schema");
const { instagramDownloadSchema } = require("../schemas/download/instagram.schema");
const { soundcloudDownloadSchema } = require("../schemas/download/soundcloud.schema");
const { tiktokDownloadSchema } = require("../schemas/download/tiktok.schema");
const { facebookDownloadSchema } = require("../schemas/download/facebook.schema");
const { teraboxDownloadSchema } = require("../schemas/download/terabox.schema");
const { aiChatQuerySchema, aiChatBodySchema } = require("../schemas/ai.schema");
const { malNewsListSchema, malNewsIdSchema } = require("../schemas/malnews.schema");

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

test("Pinterest search schema requires keywords and defaults limit to 30", () => {
  const defaults = pinsearchQuerySchema.parse({ keywords: "  ceramics  " });
  assert.equal(defaults.keywords, "ceramics");
  assert.equal(defaults.limit, 30);

  const explicit = pinsearchQuerySchema.parse({ keywords: "cat", limit: "5" });
  assert.equal(explicit.limit, 5);

  for (const input of [
    {},
    { keywords: "   " },
    { keywords: "cat", limit: "0" },
    { keywords: "cat", limit: "abc" },
    { keywords: "cat", limit: "2.5" },
    { keywords: "cat", limit: "101" },
  ]) {
    assert.equal(pinsearchQuerySchema.safeParse(input).success, false, JSON.stringify(input));
  }
});

test("Pinterest search primes cookies, resolves opaque IDs, and normalizes pins", async () => {
  const httpClient = require("../utils/httpClient");
  const pinsearchService = require("../services/download/pinsearch.service");
  const originalGet = httpClient.get;
  const originalPost = httpClient.post;
  let getCall = null;
  const postCalls = [];

  const results = [
    {
      id: "e1_first",
      image_signature: "sig-first",
      board: { id: "1001", pin_count: 2 },
      title: "",
      auto_alt_text: "three cups on a table",
      description: "  handmade ceramics  ",
      link: "javascript:alert(1)",
      images: {
        orig: { url: "https://i.pinimg.com/originals/1.jpg", width: 1170, height: 1991 },
        "236x": { url: "https://i.pinimg.com/236x/1.jpg", width: 236, height: 401 },
      },
      pinner: {
        username: "soccershay11",
        full_name: "Soccershay",
        image_medium_url: "https://s.pinimg.com/avatar.jpg",
      },
    },
    { id: "e1_noimage", image_signature: "sig-noimage", board: { id: "1001", pin_count: 2 }, images: {} },
    {
      id: "e1_second",
      image_signature: "sig-second",
      board: { id: "1002", pin_count: 5000 },
      title: "Glazed bowl",
      description: " ",
      link: "https://example.com/bowl",
      images: {
        "474x": { url: "https://i.pinimg.com/474x/2.jpg", width: 474, height: 600 },
      },
    },
    {
      id: "e1_unresolved",
      image_signature: "sig-missing",
      board: { id: "1003", pin_count: 1 },
      title: "Unavailable pin",
      images: {
        orig: { url: "https://i.pinimg.com/originals/3.jpg", width: 100, height: 200 },
      },
    },
  ];

  const boardPins = {
    "1001": [
      { id: "111111111111111111", image_signature: "sig-first" },
      { id: "111111111111111112", image_signature: "sig-noimage" },
    ],
    "1002": [{ id: "222222222222222222", image_signature: "sig-second" }],
  };

  httpClient.get = async (url, options) => {
    getCall = { url, options };
    return {
      headers: {
        "set-cookie": [
          "csrftoken=test-csrf; Path=/; Secure",
          "_pinterest_sess=test-session; Path=/; HttpOnly",
        ],
      },
    };
  };
  httpClient.post = async (url, body, options) => {
    postCalls.push({ url, body, options });
    if (url.endsWith("/BoardResource/get/")) {
      const payload = JSON.parse(new URLSearchParams(body).get("data"));
      if (payload.options.board_id === "1003") throw new Error("board unavailable");
      return {
        data: {
          resource_response: {
            data: { pins: boardPins[payload.options.board_id] || [] },
          },
        },
      };
    }
    return { data: { resource_response: { data: { results }, bookmark: null } } };
  };

  try {
    const data = await pinsearchService.search("ceramics", 5);
    assert.equal(data.platform, "pinterest");
    assert.equal(data.keywords, "ceramics");
    assert.equal(data.limit, 5);
    assert.equal(data.total, 2);
    assert.equal(data.images.length, 2);

    const searchCall = postCalls[0];
    assert.equal(searchCall.url, "https://www.pinterest.com/resource/BaseSearchResource/get/");
    assert.equal(searchCall.options.headers["x-csrftoken"], "test-csrf");
    assert.match(searchCall.options.headers.cookie, /csrftoken=test-csrf/);
    assert.match(searchCall.options.headers.cookie, /_pinterest_sess=test-session/);
    assert.equal(getCall.url, "https://www.pinterest.com/robots.txt");

    const form = new URLSearchParams(searchCall.body);
    assert.equal(form.get("source_url"), "/search/pins/?q=ceramics");
    const payload = JSON.parse(form.get("data"));
    assert.equal(payload.options.query, "ceramics");
    assert.equal(payload.options.scope, "pins");
    assert.equal(payload.options.page_size, 7);
    assert.deepEqual(payload.options.bookmarks, []);

    const boardCall = postCalls.find((call) => call.url.endsWith("/BoardResource/get/"));
    assert.ok(boardCall);
    assert.equal(new URLSearchParams(boardCall.body).get("source_url"), "/");
    const boardOptions = JSON.parse(new URLSearchParams(boardCall.body).get("data")).options;
    assert.equal(boardOptions.board_id, "1001");
    assert.equal(boardOptions.add_fields, "board.pins(limit:2),pin.{id,image_signature}");

    assert.deepEqual(data.images[0], {
      id: "111111111111111111",
      title: "three cups on a table",
      description: "handmade ceramics",
      image: "https://i.pinimg.com/originals/1.jpg",
      thumbnail: "https://i.pinimg.com/236x/1.jpg",
      width: 1170,
      height: 1991,
      pinUrl: "https://www.pinterest.com/pin/111111111111111111/",
      link: null,
      author: {
        username: "soccershay11",
        fullName: "Soccershay",
        avatar: "https://s.pinimg.com/avatar.jpg",
      },
    });
    assert.deepEqual(data.images[1], {
      id: "222222222222222222",
      title: "Glazed bowl",
      description: null,
      image: "https://i.pinimg.com/474x/2.jpg",
      thumbnail: "https://i.pinimg.com/474x/2.jpg",
      width: 474,
      height: 600,
      pinUrl: "https://www.pinterest.com/pin/222222222222222222/",
      link: "https://example.com/bowl",
      author: null,
    });

    httpClient.post = async () => ({
      data: { resource_response: { data: { results: [] }, bookmark: null } },
    });
    const empty = await pinsearchService.search("nothing", 3);
    assert.equal(empty.total, 0);
    assert.deepEqual(empty.images, []);

    httpClient.post = async () => ({ data: {} });
    await assert.rejects(
      pinsearchService.search("broken", 1),
      /unexpected search response/
    );

    httpClient.get = async () => ({ headers: {} });
    await assert.rejects(
      pinsearchService.search("no-cookie", 1),
      /Could not initialize a Pinterest search session/
    );
  } finally {
    httpClient.get = originalGet;
    httpClient.post = originalPost;
  }
});

test("Pinterest search refills results from the next bookmark page", async () => {
  const httpClient = require("../utils/httpClient");
  const pinsearchService = require("../services/download/pinsearch.service");
  const originalGet = httpClient.get;
  const originalPost = httpClient.post;
  const searchBookmarks = [];

  httpClient.get = async () => ({
    headers: { "set-cookie": ["csrftoken=test-csrf; Path=/"] },
  });
  httpClient.post = async (url, body) => {
    const form = new URLSearchParams(body);
    const payload = JSON.parse(form.get("data"));
    if (url.endsWith("/BoardResource/get/")) {
      const pins =
        payload.options.board_id === "2002"
          ? [{ id: "444444444444444444", image_signature: "sig-two" }]
          : [{ id: "999999999999999999", image_signature: "other-sig" }];
      return { data: { resource_response: { data: { pins } } } };
    }
    searchBookmarks.push(payload.options.bookmarks);
    if (payload.options.bookmarks.length) {
      return {
        data: {
          resource_response: {
            bookmark: "-end-",
            data: {
              results: [
                {
                  id: "333333333333333333",
                  title: "Numeric pin",
                  images: {
                    orig: { url: "https://i.pinimg.com/originals/3.jpg", width: 100, height: 200 },
                  },
                },
                {
                  id: "e1_second",
                  image_signature: "sig-two",
                  board: { id: "2002", pin_count: 1 },
                  title: "Resolved on page two",
                  images: {
                    orig: { url: "https://i.pinimg.com/originals/4.jpg", width: 300, height: 400 },
                  },
                },
              ],
            },
          },
        },
      };
    }
    return {
      data: {
        resource_response: {
          bookmark: "bookmark-2",
          data: {
            results: [
              {
                id: "e1_first",
                image_signature: "sig-one",
                board: { id: "2001", pin_count: 1 },
                images: {
                  orig: { url: "https://i.pinimg.com/originals/1.jpg", width: 100, height: 200 },
                },
              },
            ],
          },
        },
      },
    };
  };

  try {
    const data = await pinsearchService.search("cats", 2);
    assert.deepEqual(searchBookmarks, [[], ["bookmark-2"]]);
    assert.equal(data.total, 2);
    assert.deepEqual(
      data.images.map((image) => [image.id, image.pinUrl]),
      [
        ["333333333333333333", "https://www.pinterest.com/pin/333333333333333333/"],
        ["444444444444444444", "https://www.pinterest.com/pin/444444444444444444/"],
      ]
    );
  } finally {
    httpClient.get = originalGet;
    httpClient.post = originalPost;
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

test("TikTok download schema allows only TikTok hosts", () => {
  for (const url of [
    "https://www.tiktok.com/@only_editz63/video/7715698835703745799",
    "https://vt.tiktok.com/ZSGAyfeV6/",
    "https://vm.tiktok.com/ZM8abc/",
    "https://m.tiktok.com/v/123.html",
    "http://tiktok.com/@a/photo/123",
  ]) {
    assert.equal(tiktokDownloadSchema.safeParse({ url }).success, true, url);
  }
  for (const url of [
    "https://tiktok.com.evil.com/video/1",
    "https://tiktok.evil.com/video/1",
    "https://nottiktok.com/video/1",
    "ftp://tiktok.com/video/1",
  ]) {
    assert.equal(tiktokDownloadSchema.safeParse({ url }).success, false, url);
  }
});

test("Facebook download schema allows only Facebook hosts", () => {
  for (const url of [
    "https://www.facebook.com/share/r/19Y4N7JM44/",
    "https://www.facebook.com/watch/?v=123",
    "https://m.facebook.com/post/1",
    "https://web.facebook.com/x",
    "https://fb.watch/abc/",
    "http://facebook.com/x",
  ]) {
    assert.equal(facebookDownloadSchema.safeParse({ url }).success, true, url);
  }
  for (const url of [
    "https://facebook.com.evil.com/x",
    "https://evilfacebook.com/x",
    "https://fb.watch.evil.com/x",
    "https://notfacebook.com/x",
    "ftp://facebook.com/x",
  ]) {
    assert.equal(facebookDownloadSchema.safeParse({ url }).success, false, url);
  }
});

test("TeraBox download schema allows only TeraBox hosts", () => {
  for (const url of [
    "https://1024terabox.com/s/1aoeT4RfIF0ARrYLHjFL0nA",
    "https://www.terabox.com/s/1abcXYZ",
    "https://terabox.app/s/1abcXYZ",
    "https://freeterabox.com/s/1abcXYZ",
    "http://mirrobox.com/s/1abcXYZ",
  ]) {
    assert.equal(teraboxDownloadSchema.safeParse({ url }).success, true, url);
  }
  for (const url of [
    "https://terabox.com.evil.com/s/1abc",
    "https://evil-terabox.com/s/1abc",
    "https://notterabox.com/s/1abc",
    "https://1024terabox.com.evil.com/s/1abc",
    "ftp://1024terabox.com/s/1abc",
  ]) {
    assert.equal(teraboxDownloadSchema.safeParse({ url }).success, false, url);
  }
});

test("Facebook download solves the Cap gate and normalizes the result panel", async () => {
  const zlib = require("zlib");
  const facebookService = require("../services/download/facebook.service");

  // Minimal blob shaped like fdown's real instrumentation challenge: a seed
  // segment the service executes in its fake DOM, then state formulas it
  // only regex-parses.
  const blobJs = [
    "var s1=11;var s2=22;var s3=33;var s4=44;",
    "s1=s1^(navigator.userAgent?7:9);",
    "function mk(a,b){var d=document.createElement('div');d.style.display='none';document.body.appendChild(d);",
    "function A(p,v){for(var i=0;i<8;i++){var c=document.createElement('div');p.appendChild(c);c.textContent=v;if((v&1)==0)p=c;v=v>>1;}return p;}",
    "function B(n,r,s){if(!n||n==r)return s%256;while(n.children.length>0)n.removeChild(n.lastElementChild);return B(n.parentNode,r,s+parseInt(n.textContent));}",
    "var s=B(A(A(A(d,a),b),0),d,0);d.parentNode.removeChild(d);return s;}",
    "s2=mk(s1,s2);",
    'var sobj={};sobj["k1"]=s1;sobj["k2"]=s2;sobj["k3"]=s3;sobj["k4"]=s4;',
    'var dv="x",h1=HH(dv,(424242^HH(sobj["k1"]+","+sobj["k2"]+","+sobj["k3"]+","+sobj["k4"],777))>>>0),',
    'h2=HH(dv,(-999^HH(sobj["k1"]+","+sobj["k2"]+","+sobj["k3"]+","+sobj["k4"],888))>>>0),st={};',
    'st["k1"]=((sobj["k1"]^11111^h1)&0x7FFFFFFF)%900000+100000;',
    'st["k2"]=((sobj["k2"]^22222)&0x7FFFFFFF)%900000+100000;',
    'st["k3"]=((sobj["k3"]^33333^h2)&0x7FFFFFFF)%900000+100000;',
    'st["k4"]=((sobj["k4"]^44444)&0x7FFFFFFF)%900000+100000;',
    'function fin(){return {i:"0123456789abcdef0123456789abcdef",state:st,d:dv};}',
  ].join("");
  const blob = zlib.deflateRawSync(blobJs).toString("base64");

  const challenge = {
    token: "challenge-token",
    format: 2,
    challenges: [
      { protocol: "sha256-pow", payload: { salt: "aa11", target: "00" } },
      { protocol: "sha256-pow", payload: { salt: "bb22", target: "00" } },
      { protocol: "instrumentation", payload: { blob } },
    ],
  };
  const resultHtml = `
    <div class="lib-header">Iraq Lobster<span class="lib-header-seperator">|</span></div>
    <div class="lib-desc">Description: This what happens when you accept vs refuse #gta6</div>
    <div class="lib-desc">Duration: 00:59</div>
    <img class="lib-img-show" data-src="https://scontent.example/thumb.jpg">
    <a id="hdlink" href="https://video.example/hd.mp4?tag=x_720p">HD</a>
    <a id="sdlink" href="https://video.example/sd.mp4?tag=x_360p">SD</a>`;

  const undici = require("undici");
  const originalFetch = undici.fetch;
  let redeemedBody = null;
  let submittedBody = null;
  undici.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("challenge?wasm=0")) {
      return { status: 200, url: u, text: async () => JSON.stringify(challenge) };
    }
    if (u.includes("redeem")) {
      redeemedBody = JSON.parse(opts.body);
      return { status: 200, url: u, text: async () => JSON.stringify({ token: "cap-token-123" }) };
    }
    if (u.includes("download.php")) {
      submittedBody = String(opts.body);
      return { status: 200, url: u, text: async () => resultHtml };
    }
    throw new Error("unexpected fetch: " + u);
  };

  try {
    const data = await facebookService.fetchMedia("https://www.facebook.com/share/r/19Y4N7JM44/");
    assert.equal(data.platform, "facebook");
    assert.equal(data.title, "Iraq Lobster");
    assert.equal(data.description, "This what happens when you accept vs refuse #gta6");
    assert.equal(data.duration, "00:59");
    assert.equal(data.thumbnail, "https://scontent.example/thumb.jpg");
    assert.equal(data.downloadUrl, "https://video.example/hd.mp4?tag=x_720p");
    assert.deepEqual(data.medias.map((m) => m.quality), ["720p", "360p"]);

    assert.equal(redeemedBody.solutions.length, 3);
    const instr = redeemedBody.solutions.find((s) => s.instr).instr;
    assert.equal(instr.i, "0123456789abcdef0123456789abcdef");
    assert.deepEqual(Object.keys(instr.state).sort(), ["k1", "k2", "k3", "k4"]);
    assert.equal(JSON.parse(instr.d).wa, 0);
    assert.ok(submittedBody.includes("cap-token=cap-token-123"));

    undici.fetch = async (url, opts = {}) => {
      const u = String(url);
      if (u.includes("challenge?wasm=0")) {
        return { status: 200, url: u, text: async () => JSON.stringify(challenge) };
      }
      if (u.includes("redeem")) {
        return { status: 200, url: u, text: async () => JSON.stringify({ token: "cap-token-123" }) };
      }
      return { status: 200, url: u, text: async () => "<div>no media here</div>" };
    };
    await assert.rejects(
      facebookService.fetchMedia("https://www.facebook.com/share/r/19Y4N7JM44/"),
      /No media could be extracted/
    );
  } finally {
    undici.fetch = originalFetch;
  }
});

test("TeraBox download fetches via admin-ajax, refreshes a rotated nonce, and normalizes files", async () => {
  const httpClient = require("../utils/httpClient");
  const teraboxService = require("../services/download/terabox.service");
  const originalGet = httpClient.get;
  const originalPost = httpClient.post;

  const nonces = ["aaaaaaaaaa", "bbbbbbbbbb"];
  const postedBodies = [];
  let getCount = 0;
  let postCount = 0;

  httpClient.get = async () => {
    const nonce = nonces[Math.min(getCount, nonces.length - 1)];
    getCount += 1;
    return {
      data: `<script>var terabox_ajax={"ajax_url":"https://teraboxdownloaders.com/wp-admin/admin-ajax.php","nonce":"${nonce}"}</script>`,
    };
  };

  const successPayload = {
    success: true,
    data: {
      status: "success",
      title: "/2026-12-12 22-57/clip.mp4",
      total_files: 1,
      total_size: "27.85 MB",
      has_more: false,
      next_page: null,
      folders: [{ name: "subfolder", path: "/subfolder" }],
      files: [
        {
          name: "clip.mp4",
          size: "27.85 MB",
          quality: 720,
          duration: 249,
          thumbnail_url: "https://dm-data.terabox.app/thumb.jpg",
          download_url: "https://dl-worker.teraboxdl.site?token=x",
          zip_url: "",
          subtitle_url: "",
          stream_urls: { "720": "https://stream.example/720.m3u8", default: "https://stream.example/auto.m3u8" },
          path: "/2026-12-12 22-57/clip.mp4",
          folder: "",
        },
      ],
    },
  };

  httpClient.post = async (url, body) => {
    postedBodies.push({ url, body });
    postCount += 1;
    // First attempt hits a rotated nonce; the site JS refreshes it and retries.
    if (postCount === 1) return { data: { success: false, data: "Security check failed" } };
    return { data: successPayload };
  };

  try {
    const data = await teraboxService.fetchMedia("https://1024terabox.com/s/1aoeT4RfIF0ARrYLHjFL0nA");
    assert.equal(data.platform, "terabox");
    assert.equal(data.type, "video");
    assert.equal(data.title, "2026-12-12 22-57/clip.mp4");
    assert.equal(data.duration, "4:09");
    assert.equal(data.downloadUrl, "https://dl-worker.teraboxdl.site?token=x");
    assert.equal(data.files[0].name, "clip.mp4");
    assert.equal(data.files[0].durationSeconds, 249);
    assert.equal(data.files[0].streamUrls["720"], "https://stream.example/720.m3u8");
    assert.deepEqual(data.folders, [{ name: "subfolder", path: "/subfolder" }]);

    assert.equal(postedBodies.length, 2);
    assert.match(postedBodies[0].url, /admin-ajax\.php$/);
    assert.equal(postedBodies[0].body.get("action"), "terabox_fetch");
    assert.equal(postedBodies[0].body.get("nonce"), "aaaaaaaaaa");
    assert.equal(postedBodies[1].body.get("nonce"), "bbbbbbbbbb");
    assert.equal(postedBodies[1].body.get("url"), "https://1024terabox.com/s/1aoeT4RfIF0ARrYLHjFL0nA");

    httpClient.post = async () => ({ data: { success: false, data: "All API keys have reached their request limit" } });
    await assert.rejects(
      teraboxService.fetchMedia("https://1024terabox.com/s/1AAAAAAAAAAAAAAAAAAAAA"),
      /No files could be extracted/
    );
  } finally {
    httpClient.get = originalGet;
    httpClient.post = originalPost;
  }
});

test("TikTok download normalizes ssstik video and photo cards", async () => {
  const httpClient = require("../utils/httpClient");
  const tiktokService = require("../services/download/tiktok.service");
  const originalGet = httpClient.get;
  const originalPost = httpClient.post;

  const videoCard = `
    <div class="ssr-card">
      <div class="ssr-poster" style="background-image: linear-gradient(rgba(0,0,0,.6)), url('https://tikcdn.io/ssstik/p/POSTER')" onclick="ssrPreview('https://tikcdn.io/ssstik/v/7715698835703745799?st=x&e=1')">
        <span class="ssr-dur">00:21</span>
      </div>
      <div class="ssr-body">
        <img class="ssr-ava" src="https://tikcdn.io/ssstik/a/AVATAR">
        <div class="ssr-author"><h2>@Only_editz1</h2>
          <div class="ssr-stats"><span>2.2K</span><span>48</span><span>69</span></div>
        </div>
        <p class="ssr-caption">My Tutu caption</p>
        <a href="https://tikcdn.io/ssstik/7715698835703745799?st=x&e=1" class="ssr-btn without_watermark">Without watermark</a>
        <a href="https://tikcdn.io/ssstik/m/MUSIC" class="ssr-btn music">Download MP3</a>
      </div>
    </div>`;

  const slidesData = Buffer.from(
    JSON.stringify({
      "0": { url: "https://cdn/1.webp", width: 1600, height: 1200 },
      "1": { url: "https://cdn/2.webp", width: 1200, height: 2133 },
      music: "https://cdn/music.mp3",
      item_id: "7717309680585805078",
    })
  ).toString("base64");
  const photoCard = `
    <div class="ssr-card custom-container"><div class="ssr-body">
      <span class="ssr-ring"><img src="https://cdn/ava.jpg"></span>
      <div class="ssr-author"><h2>Creator</h2></div>
      <input type="hidden" name="slides_data" value="${slidesData}">
    </div></div>`;

  httpClient.get = async () => ({
    data: `<script>var s_furl = 'abc', s_tt = 'TOKEN';</script>`,
  });

  try {
    httpClient.post = async () => ({ data: videoCard });
    const video = await tiktokService.fetchMedia("https://www.tiktok.com/@only_editz63/video/7715698835703745799");
    assert.equal(video.platform, "tiktok");
    assert.equal(video.type, "video");
    assert.equal(video.id, "7715698835703745799");
    assert.equal(video.author.username, "@Only_editz1");
    assert.equal(video.duration, "00:21");
    assert.equal(video.caption, "My Tutu caption");
    assert.equal(video.thumbnail, "https://tikcdn.io/ssstik/p/POSTER");
    assert.equal(video.previewUrl, "https://tikcdn.io/ssstik/v/7715698835703745799?st=x&e=1");
    assert.equal(video.downloadUrl, "https://tikcdn.io/ssstik/7715698835703745799?st=x&e=1");
    assert.equal(video.mp3Url, "https://tikcdn.io/ssstik/m/MUSIC");
    assert.deepEqual(video.stats, { likes: "2.2K", comments: "48", shares: "69" });
    assert.equal(video.medias[0].type, "video");

    httpClient.post = async () => ({ data: photoCard });
    const photo = await tiktokService.fetchMedia("https://vt.tiktok.com/ZSGAyfeV6/");
    assert.equal(photo.type, "photo");
    assert.equal(photo.id, "7717309680585805078");
    assert.equal(photo.author.username, "Creator");
    assert.equal(photo.author.avatar, "https://cdn/ava.jpg");
    assert.equal(photo.downloadUrl, "https://cdn/1.webp");
    assert.equal(photo.mp3Url, "https://cdn/music.mp3");
    assert.equal(photo.medias.length, 2);
    assert.deepEqual(photo.medias[1], {
      type: "image",
      width: 1200,
      height: 2133,
      downloadUrl: "https://cdn/2.webp",
      thumbnail: "https://cdn/2.webp",
    });

    httpClient.post = async () => ({ data: "<div>profile has no videos</div>" });
    await assert.rejects(
      tiktokService.fetchMedia("https://www.tiktok.com/@nobody/video/123"),
      /No media could be extracted/
    );
  } finally {
    httpClient.get = originalGet;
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

test("MyAnimeList news schemas validate page and id", () => {
  // Lenient: any input is coerced to a positive page (>= 1), defaulting to 1
  for (const page of ["1", "2", "100", "  3  ", "0", "-1", "abc", "1.5"]) {
    assert.equal(malNewsListSchema.safeParse({ page }).success, true, page);
    assert.ok(malNewsListSchema.parse({ page }).page >= 1, page);
  }
  // Defaults to page 1 when omitted
  assert.deepEqual(malNewsListSchema.parse({}).page, 1);

  for (const id of ["75076478", "123"]) {
    assert.equal(malNewsIdSchema.safeParse({ id }).success, true, id);
  }
  for (const id of ["", "abc", "75076478x", "news/75076478", "0"]) {
    assert.equal(malNewsIdSchema.safeParse({ id }).success, false, id);
  }
});

test("MyAnimeList news service parses list and article HTML", async () => {
  const httpClient = require("../utils/httpClient");
  const malnewsService = require("../services/malnews.service");
  const originalGet = httpClient.get;

  const listHtml = `
    <div class="news-unit clearfix rect">
      <div class="title"><a href="/news/75076478">'Sudachi no Maoujou' Reveals Additional Cast</a></div>
      <a class="image-link"><img src="//cdn.myanimelist.net/images/anime/1.jpg"></a>
      <div class="text">The official website revealed additional cast members.</div>
      <div class="info di-ib">2 hours ago by <a href="/profile/Safuan12616">Safuan12616</a> | News</div>
    </div>
    <div class="news-unit clearfix rect">
      <div class="title"><a href="/news/75076477">Another News Title</a></div>
      <div class="text">Some summary text.</div>
      <div class="info di-ib">5 hours ago by <a href="/profile/UserTwo">UserTwo</a> | News</div>
    </div>
  `;

  const articleHtml = `
    <div class="news-container"><h1 class="title"><a>'Sudachi no Maoujou' Reveals Additional Cast</a></h1></div>
    <div class="news-info-block"><div class="information">2 hours ago by <a href="/profile/Safuan12616">Safuan12616</a> | News</div></div>
    <div class="content"><img class="userimg" src="//cdn.myanimelist.net/images/anime/1.jpg">
      <p>The full article content here.</p>
      <a href="/anime/123">Related anime</a>
      <div class="sns-unit">share buttons</div>
    </div>
  `;

  httpClient.get = async (url) => {
    if (String(url).includes("/news/75076478")) return { data: articleHtml };
    return { data: listHtml };
  };

  try {
    const list = await malnewsService.fetchList(1);
    assert.equal(list.items.length, 2);
    assert.equal(list.items[0].id, "75076478");
    assert.equal(list.items[0].title, "'Sudachi no Maoujou' Reveals Additional Cast");
    assert.equal(list.items[0].link, "https://myanimelist.net/news/75076478");
    assert.equal(list.items[0].image, "https://cdn.myanimelist.net/images/anime/1.jpg");
    assert.equal(list.items[0].text, "The official website revealed additional cast members.");
    assert.equal(list.items[0].time, "2 hours ago");
    assert.equal(list.items[0].author, "Safuan12616");
    assert.equal(list.pagination.current_page, 1);
    assert.equal(list.pagination.max_page, 100);

    const article = await malnewsService.fetchArticle("75076478");
    assert.equal(article.id, "75076478");
    assert.equal(article.title, "'Sudachi no Maoujou' Reveals Additional Cast");
    assert.equal(article.author, "Safuan12616");
    assert.equal(article.time, "2 hours ago");
    assert.equal(article.image, "https://cdn.myanimelist.net/images/anime/1.jpg");
    assert.equal(article.content_type, "html");
    assert.ok(article.content.includes("The full article content here."));
    assert.ok(article.content.includes('href="https://myanimelist.net/anime/123"'));
    assert.ok(!article.content.includes("sns-unit"));

    // Markdown variant converts HTML content to markdown
    const articleMd = await malnewsService.fetchArticle("75076478", { markdown: true });
    assert.equal(articleMd.content_type, "markdown");
    assert.ok(articleMd.content.includes("[Related anime](https://myanimelist.net/anime/123)"));
    assert.ok(!articleMd.content.includes("<p>"));
    assert.ok(!articleMd.content.includes("sns-unit"));

    // Non-existent article -> 404
    httpClient.get = async () => ({ data: "<html><body>not found</body></html>" });
    await assert.rejects(malnewsService.fetchArticle("00000000"), /No MyAnimeList news article/);
  } finally {
    httpClient.get = originalGet;
  }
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
