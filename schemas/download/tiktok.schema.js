const { z } = require("zod");

const isTikTokUrl = (val) => {
  try {
    const url = new URL(val);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    // Allow tiktok.com domains (www., m., vt., vm.) and their subdomains, not lookalikes
    return /^(?:[a-z0-9-]+\.)*tiktok\.com$/i.test(url.hostname);
  } catch {
    return false;
  }
};

const tiktokDownloadSchema = z.object({
  url: z
    .string({ error: "The 'url' parameter is required" })
    .trim()
    .url("Please provide a valid URL")
    .refine(isTikTokUrl, {
      message: "URL must be a valid TikTok link (e.g., https://www.tiktok.com/@user/video/... or https://vt.tiktok.com/...)",
    }),
});

module.exports = {
  tiktokDownloadSchema,
};
