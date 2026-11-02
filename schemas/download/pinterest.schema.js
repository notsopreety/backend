const { z } = require("zod");

const isPinterestUrl = (val) => {
  try {
    const url = new URL(val);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    // Allow pinterest.com and its regional variants (pinterest.co.uk, pinterest.com.au, ...), not lookalike domains
    return url.hostname === "pin.it" || /^(?:[a-z0-9-]+\.)*pinterest\.(?:com|co\.[a-z]{2}|[a-z]{2}|com\.[a-z]{2})$/i.test(url.hostname);
  } catch {
    return false;
  }
};

const pinterestDownloadSchema = z.object({
  url: z
    .string({ error: "The 'url' parameter is required" })
    .trim()
    .url("Please provide a valid URL")
    .refine(isPinterestUrl, {
      message: "URL must be a valid Pinterest link (e.g., https://pin.it/... or https://pinterest.com/pin/...)",
    }),
});

module.exports = {
  pinterestDownloadSchema,
};
