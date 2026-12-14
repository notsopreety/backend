const { z } = require("zod");

const isInstagramUrl = (val) => {
  try {
    const url = new URL(val);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    // Allow instagram.com / instagr.am and their own subdomains, not lookalike domains
    return /^(?:[a-z0-9-]+\.)*(?:instagram\.com|instagr\.am)$/i.test(url.hostname);
  } catch {
    return false;
  }
};

const instagramDownloadSchema = z.object({
  url: z
    .string({ error: "The 'url' parameter is required" })
    .trim()
    .url("Please provide a valid URL")
    .refine(isInstagramUrl, {
      message: "URL must be a valid Instagram link (e.g., https://www.instagram.com/reel/... or /p/...)",
    }),
});

module.exports = {
  instagramDownloadSchema,
};
