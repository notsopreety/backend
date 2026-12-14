const { z } = require("zod");

const isFacebookUrl = (val) => {
  try {
    const url = new URL(val);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    // Allow facebook.com (+ subdomains like www./m./web.) and fb.watch short links, not lookalikes
    return /^(?:[a-z0-9-]+\.)*(?:facebook\.com|fb\.watch)$/i.test(url.hostname);
  } catch {
    return false;
  }
};

const facebookDownloadSchema = z.object({
  url: z
    .string({ error: "The 'url' parameter is required" })
    .trim()
    .url("Please provide a valid URL")
    .refine(isFacebookUrl, {
      message: "URL must be a valid Facebook link (e.g., https://www.facebook.com/share/r/... or https://fb.watch/...)",
    }),
});

module.exports = {
  facebookDownloadSchema,
};
