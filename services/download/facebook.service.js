const cheerio = require("cheerio");
const crypto = require("crypto");
const vm = require("vm");
const zlib = require("zlib");
const undici = require("undici");
const ApiError = require("../../utils/apiError");
const withRetry = require("../../utils/retry");

// All fdown/Cap calls use global fetch (undici), never axios: fdown sits
// behind a Cloudflare JS challenge that rejects axios/follow-redirects
// requests, and axios hits from this IP poison later fetch submits too.
// Use npm undici's fetch + Agent as a consistent pair (never the built-in
// fetch: its version varies by Node release and mismatched fetch/Agent
// pairs still trip Cloudflare). The Agent must offer h2 in ALPN like Chrome
// does: undici's default Agent offers only http/1.1, and Cloudflare's bot
// fight rejects a Chrome UA that doesn't offer h2 (403 JS challenge).
// `undici.fetch` is looked up per call so tests can stub it.
const dispatcher = new undici.Agent({ allowH2: true });
const fetchText = async (url, options = {}) => {
  const res = await undici.fetch(url, {
    signal: AbortSignal.timeout(30000),
    ...options,
    dispatcher,
  });
  return { status: res.status, url: res.url, text: await res.text() };
};
const fetchJson = async (url, options = {}) => {
  const { status, text } = await fetchText(url, options);
  if (status < 200 || status >= 300) throw new Error(`Provider responded with status ${status}`);
  return JSON.parse(text);
};

const FDOWN_BASE = "https://fdown.net";
const CAP_SCRIPT_URL = `${FDOWN_BASE}/js/fbdown_home_cap.js?v=3`;
// UA must match the fingerprint template below (Cap checks them for consistency)
const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";

// shortcut: fdown's Cap instance requires an instrumentation result from a real
// browser; we replay a captured clean-browser fingerprint and recompute the
// per-challenge state codes from the challenge blob itself. Re-capture if
// redeem starts rejecting with instr errors.
const FINGERPRINT_D = `{"ag":[],"bh":null,"ce":0,"el":100,"hp":{"cdp":false,"doc":false,"ha":["lang"],"nav":{"brands":"Chromium/158,Not.A/Brand/24,Google Chrome/158","ddg":false,"hc":12,"languages":"en-US,en,fr,ne,ja","platform":"Linux x86_64","ua":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36","webdriver":false}},"ia":null,"p":{"activeText":["rgb(255, 0, 0)",false],"cv":[1,2290],"deviceMemory":16,"em":[159.72,75],"engine":{"hasChrome":true,"hasMozInnerScreenX":false},"evalLen":33,"fm":1156.97,"fontWidths":[1200.88,1156.97,1080.02,1200.88,1156.97,1080.19,1156.97,1156.97,1156.97,1156.97,1370.47,1156.97,1156.97,1156.97,1156.97,1200.88,1282.19],"glsh":{"r":"ANGLE (Intel, Mesa Intel(R) Graphics (RPL-P), OpenGL ES 3.2)","t":"glsl"},"gpu":{"a":"gen-12lp","f":false,"n":false,"v":"intel"},"hev":{"ar":"x86","bi":"64","fl":"Chromium,Not.A/Brand,Google Chrome","fv":"158.0.8127.88","pv":""},"ig":[],"isExtended":false,"juggler":null,"langs":[5,true],"lc":[1215752191,true],"lies":[],"mainNav":{"brands":"Chromium/158,Not.A/Brand/24,Google Chrome/158","brave":false,"ddg":false,"gl":"ANGLE (Intel, Mesa Intel(R) Graphics (RPL-P), OpenGL ES 3.2)","hc":12,"languages":"en-US,en,fr,ne,ja","platform":"Linux x86_64","tz":"Asia/Seoul","ua":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36"},"maxTouchPoints":0,"na":255,"no":[],"oscpu":"__undefined","outerWH":[1856,1049],"pdfViewerEnabled":true,"plugins":{"length":5},"productSub":"20030107","screen":{"dpr":1,"height":1200,"width":1920},"sd":[],"stealth":{"iframe":false,"runtime":false},"tamper":{"fnToString":true,"getImageData":true,"getParameterWebGL":true,"permissionsQuery":true,"toDataURL":true},"tzo":0,"ua":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36","uaData":{"brands":["Chromium/158","Not.A/Brand/24","Google Chrome/158"],"mobile":false},"uaDataPresent":true,"voices":[19,17],"webdriver":false,"workerNav":{"brands":"Chromium/158,Not.A/Brand/24,Google Chrome/158","brave":false,"ddg":false,"gl":"ANGLE (Intel, Mesa Intel(R) Graphics (RPL-P), OpenGL ES 3.2)","hc":12,"languages":"en-US,en,fr,ne,ja","platform":"Linux x86_64","tz":"Asia/Seoul","ua":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36"},"ws":3},"v":1,"vp":[1856,1049]}`;

// Canonical JSON exactly as the instrumentation blob stringifies (sorted keys)
const quoteStr = (s) => {
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 34) out += '\\"';
    else if (c === 92) out += "\\\\";
    else if (c < 32)
      out +=
        c === 8 ? "\\b" : c === 12 ? "\\f" : c === 10 ? "\\n" : c === 13 ? "\\r" : c === 9 ? "\\t"
        : "\\u00" + (c < 16 ? "0" : "") + c.toString(16);
    else if (c >= 55296 && c <= 57343) {
      const n = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if (c <= 56319 && n >= 56320 && n <= 57343) {
        out += String.fromCharCode(c, n);
        i++;
      } else out += "\\u" + c.toString(16);
    } else out += s[i];
  }
  return out + '"';
};

const canon = (v) => {
  if (v === null) return "null";
  const t = typeof v;
  if (t === "boolean") return v ? "true" : "false";
  if (t === "number") return v === v && v !== Infinity && v !== -Infinity ? "" + v : "null";
  if (t === "string") return quoteStr(v);
  if (t !== "object") return undefined;
  if (Array.isArray(v)) {
    return (
      "[" +
      v
        .map((x) => {
          const r = canon(x);
          return r === undefined ? "null" : r;
        })
        .join(",") +
      "]"
    );
  }
  let out = "{";
  let first = true;
  for (const k of Object.keys(v).sort()) {
    const r = canon(v[k]);
    if (r === undefined) continue;
    out += (first ? "" : ",") + quoteStr(k) + ":" + r;
    first = false;
  }
  return out + "}";
};

// Blob string hash: h ^= charCode; h += (h<<1)+(h<<4)+(h<<7)+(h<<8)+(h<<24)
const hashStr = (s, seed) => {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
  }
  return h >>> 0;
};

// Minimal fake DOM for the blob's seed-mixing segment (tree builder over divs)
class FakeNode {
  constructor() {
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this.textContent = "";
  }
  get lastElementChild() {
    return this.children.length ? this.children[this.children.length - 1] : null;
  }
  appendChild(c) {
    c.parentNode = this;
    this.children.push(c);
    return c;
  }
  removeChild(c) {
    const i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1);
    c.parentNode = null;
    return c;
  }
}

// The blob randomizes names/constants/op-order per challenge; extract the
// seed segment (var inits .. seed-object assignment) and run it sandboxed.
const extractSeeds = (js) => {
  const initM = js.match(/var (\w+)=(\d+);var (\w+)=(\d+);var (\w+)=(\d+);var (\w+)=(\d+);/);
  if (!initM) throw new Error("Cap blob seed segment not found");
  const varNames = [initM[1], initM[3], initM[5], initM[7]];
  const segStart = initM.index;
  const retM = js.slice(segStart).match(/var (\w+)=\{\};\1\["/);
  if (!retM) throw new Error("Cap blob seed return not found");
  const segEnd = segStart + retM.index;
  const seg = js.slice(segStart, segEnd);
  if (seg.length > 10000) throw new Error("Cap blob seed segment too large");

  const keyByVar = {};
  for (const m of js.slice(segEnd, segEnd + 400).matchAll(/\["([^"]+)"\]=(\w+);/g)) {
    keyByVar[m[2]] = m[1];
  }

  const context = vm.createContext({
    navigator: { userAgent: BROWSER_UA },
    document: { body: new FakeNode(), createElement: () => new FakeNode() },
  });
  const raw = vm.runInContext(
    `(function(){${seg}return {${varNames.join(",")}};})()`,
    context,
    { timeout: 1000 }
  );

  const seeds = {};
  for (const v of varNames) {
    if (!keyByVar[v]) throw new Error("Cap blob seed key missing");
    seeds[keyByVar[v]] = raw[v];
  }
  return seeds;
};

// Per-blob state constants from the tail of the blob (hash seeds, XOR consts, nonce)
const extractStateParams = (js) => {
  const anchor = js.indexOf("&0x7FFFFFFF");
  if (anchor < 0) throw new Error("Cap blob state segment not found");
  const seg = js.slice(Math.max(0, anchor - 2000), anchor);
  const found = [
    ...seg.matchAll(/(\w+)=(\w+)\((\w+),\((-?\d+)\^(\w+)\(([\s\S]+?),(\d+)\)\)>>>0\)/g),
  ];
  if (found.length < 2) throw new Error("Cap blob state hashes not found");

  const entries = [];
  const assignRe =
    /\["([^"]+)"\]=\(\((\w+)\["([^"]+)"\]\^(\d+)(?:\^(\w+))?\)&0x7FFFFFFF\)%900000\+100000/g;
  let m;
  while ((m = assignRe.exec(js)) !== null) {
    entries.push({ stateKey: m[1], seedKey: m[3], xorConst: Number(m[4]), hashVar: m[5] || null });
  }
  if (entries.length !== 4) throw new Error("Cap blob state entries not found");
  const nonceM = js.match(/return \{i:"([0-9a-f]+)"/);
  if (!nonceM) throw new Error("Cap blob nonce not found");

  return {
    hNames: [found[0][1], found[1][1]],
    pairs: [
      { outer: Number(found[0][4]), inner: Number(found[0][7]) },
      { outer: Number(found[1][4]), inner: Number(found[1][7]) },
    ],
    seedKeys: [...found[0][6].matchAll(/\["([^"]+)"\]/g)].map((x) => x[1]),
    entries,
    nonce: nonceM[1],
  };
};

// sha256(salt + nonce) must start with target bits (same check as the widget JS solver)
const solvePow = (salt, target) => {
  const tBytes = Buffer.from(target.length % 2 === 0 ? target : target + "0", "hex");
  const bits = 4 * target.length;
  const full = Math.floor(bits / 8);
  const rem = bits % 8;
  const mask = rem ? (255 << (8 - rem)) & 255 : 0;
  for (let nonce = 0; nonce < 5000000; nonce++) {
    const d = crypto.createHash("sha256").update(salt + nonce, "utf8").digest();
    let ok = true;
    for (let i = 0; i < full; i++) {
      if (d[i] !== tBytes[i]) {
        ok = false;
        break;
      }
    }
    if (ok && rem && (d[full] & mask) !== (tBytes[full] & mask)) ok = false;
    if (ok) return nonce;
  }
  throw new Error("Cap proof-of-work not solved");
};

const capHeaders = {
  "User-Agent": BROWSER_UA,
  Origin: FDOWN_BASE,
  Referer: `${FDOWN_BASE}/`,
};

// The Cap endpoint path lives in fdown's home-page cap script (like ssstik tokens).
// Fetching that script right before the submit trips Cloudflare's bot fight, so
// use the known endpoint first and only fall back to the script if it rotates.
const CAP_ENDPOINT = "https://challenge.fdown.net/1b04fd1acf/";
const fetchCapEndpoint = async () => {
  const { text: script } = await fetchText(CAP_SCRIPT_URL, {
    headers: { "User-Agent": BROWSER_UA },
  });
  const endpoint = /apiEndpoint:"([^"]+)"/.exec(script)?.[1];
  if (!endpoint) {
    throw ApiError.badGateway("Facebook downloader provider is unavailable right now.");
  }
  return endpoint.endsWith("/") ? endpoint : `${endpoint}/`;
};

// Solve one Cap round: challenge (?wasm=0 → sha256-pow) → redeem → cap-token
const solveCap = async () => {
  let ch;
  try {
    ch = await fetchJson(`${CAP_ENDPOINT}challenge?wasm=0`, {
      method: "POST",
      headers: capHeaders,
    });
  } catch {
    const endpoint = await fetchCapEndpoint();
    ch = await fetchJson(`${endpoint}challenge?wasm=0`, { method: "POST", headers: capHeaders });
  }
  const endpoint = CAP_ENDPOINT;
  if (!ch || !Array.isArray(ch.challenges) || !ch.token) {
    throw new Error("Invalid Cap challenge response");
  }

  const instrCh = ch.challenges.find((c) => c.protocol === "instrumentation");
  if (!instrCh) {
    throw ApiError.badGateway("Facebook downloader provider is unavailable right now.");
  }
  for (const c of ch.challenges) {
    if (c.protocol !== "sha256-pow" && c.protocol !== "instrumentation") {
      throw ApiError.badGateway("Facebook downloader provider is unavailable right now.");
    }
  }

  const blobJs = zlib
    .inflateRawSync(Buffer.from(instrCh.payload.blob, "base64"))
    .toString("utf8");
  const seeds = extractSeeds(blobJs);
  const params = extractStateParams(blobJs);

  // wa=0: consistent with having requested the no-WASM challenge variant
  const dObj = JSON.parse(FINGERPRINT_D);
  dObj.wa = 0;
  const dStr = canon(dObj);

  const seedStr = params.seedKeys.map((k) => seeds[k]).join(",");
  const hashes = params.pairs.map(
    ({ outer, inner }) => hashStr(dStr, (outer ^ hashStr(seedStr, inner)) >>> 0)
  );
  const state = {};
  for (const e of params.entries) {
    let hv = 0;
    if (e.hashVar) {
      const idx = params.hNames.indexOf(e.hashVar);
      if (idx < 0) throw new Error("Cap blob hash variable not found");
      hv = hashes[idx];
    }
    state[e.stateKey] = ((seeds[e.seedKey] ^ e.xorConst ^ hv) & 0x7fffffff) % 900000 + 100000;
  }

  const solutions = ch.challenges.map((c) =>
    c.protocol === "sha256-pow"
      ? { nonce: solvePow(c.payload.salt, c.payload.target) }
      : { instr: { i: params.nonce, state, d: dStr } }
  );

  const redeemed = await fetchJson(`${endpoint}redeem`, {
    method: "POST",
    headers: {
      "User-Agent": BROWSER_UA,
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: FDOWN_BASE,
      Referer: `${FDOWN_BASE}/`,
    },
    body: JSON.stringify({ token: ch.token, solutions }),
  }).catch(() => null);
  const token = redeemed?.token;
  if (!token) {
    // Plain error (not ApiError) so withRetry takes a fresh swing at a flaky gate
    throw new Error("Cap redeem rejected by provider");
  }
  return token;
};

// fdown renders results as an HTML panel (#sdlink/#hdlink fbcdn anchors)
const parseResult = (html, originalUrl) => {
  const $ = cheerio.load(html);
  const sd = $("#sdlink").first().attr("href") || null;
  const hd = $("#hdlink").first().attr("href") || null;
  if (!sd && !hd) return null;

  const clean = (text) => text.replace(/\s+/g, " ").trim();
  const headerEl = $(".lib-header").first();
  headerEl.find(".lib-header-seperator").remove();
  const title = clean(headerEl.text()) || null;

  let description = null;
  let duration = null;
  $(".lib-desc").each((_, el) => {
    const text = clean($(el).text());
    if (text.startsWith("Description:")) description = text.slice("Description:".length).trim();
    if (text.startsWith("Duration:")) duration = text.slice("Duration:".length).trim();
  });

  const thumbEl = $("img.lib-img-show").first();
  const thumbnail = thumbEl.attr("data-src") || thumbEl.attr("src") || null;

  const qualityOf = (href, fallback) => {
    try {
      const tag = new URL(href).searchParams.get("tag") || "";
      return /_(\d+p)$/.test(tag) ? tag.match(/_(\d+p)$/)[1] : fallback;
    } catch {
      return fallback;
    }
  };
  const medias = [];
  if (hd) medias.push({ type: "video", quality: qualityOf(hd, "HD"), downloadUrl: hd, thumbnail });
  if (sd) medias.push({ type: "video", quality: qualityOf(sd, "SD"), downloadUrl: sd, thumbnail });

  return {
    platform: "facebook",
    originalUrl,
    type: "video",
    title,
    description,
    caption: description,
    duration,
    thumbnail,
    downloadUrl: medias[0].downloadUrl,
    medias,
  };
};

/**
 * Facebook Download Service
 * Resolves Facebook links through fdown.net/download.php: solves the site's
 * Cap proof-of-work gate (?wasm=0 → sha256-pow + instrumentation), then
 * parses the rendered result panel for fbcdn media links.
 */
class FacebookService {
  /**
   * One resolve attempt. A rejected Cap token surfaces as fdown's "Robot
   * Check" page — a retryable plain Error; a page without media links is a
   * definitive "no media" (null → 404 in fetchMedia).
   * @param {string} url
   * @returns {Promise<Object|null>}
   */
  async resolveOnce(url) {
    const capToken = await solveCap();

    const body = new URLSearchParams({ URLz: url, "cap-token": capToken });
    const { status, url: finalUrl, text: html } = await fetchText(`${FDOWN_BASE}/download.php`, {
      method: "POST",
      headers: {
        "User-Agent": BROWSER_UA,
        "Content-Type": "application/x-www-form-urlencoded",
        Origin: FDOWN_BASE,
        Referer: `${FDOWN_BASE}/`,
      },
      body,
      redirect: "follow",
    });

    if (status === 403 || /[?&]error=robot/.test(finalUrl || "")) {
      throw new Error("Facebook downloader provider rejected the request");
    }
    if (!html.trim()) {
      throw new Error("Empty response from Facebook downloader provider");
    }
    if (html.includes("Robot Check")) {
      throw new Error("Facebook downloader provider rejected the Cap token");
    }

    return parseResult(html, url);
  }

  /**
   * Fetch media details for a given Facebook video/reel URL
   * @param {string} url - Facebook media link
   * @returns {Promise<Object>}
   */
  async fetchMedia(url) {
    try {
      return await withRetry(
        async () => {
          const result = await this.resolveOnce(url);
          if (!result) {
            throw ApiError.notFound(
              "No media could be extracted for this Facebook link. Please verify the post is public."
            );
          }

          return result;
        },
        "Facebook Downloader Provider",
        { attempts: 2, delayMs: 3000 }
      );
    } catch (e) {
      // Exhausted transient failures (Cap/CF rejection) are upstream faults, not 500s
      if (e instanceof ApiError && e.statusCode === 500) {
        throw ApiError.badGateway("Facebook downloader provider is unavailable right now.");
      }
      throw e;
    }
  }
}

module.exports = new FacebookService();
