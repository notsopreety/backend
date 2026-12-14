const { z } = require("zod");

// Official TeraBox share domains (incl. mirrors like 1024terabox.com), not lookalikes
const TERABOX_HOST =
  /^(?:[a-z0-9-]+\.)*(?:terabox\.com|terabox\.app|1024terabox\.com|freeterabox\.com|mirrobox\.com|nephobox\.com|tibibox\.com)$/i;

const isTeraboxUrl = (val) => {
  try {
    const url = new URL(val);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return TERABOX_HOST.test(url.hostname);
  } catch {
    return false;
  }
};

const teraboxDownloadSchema = z.object({
  url: z
    .string({ error: "The 'url' parameter is required" })
    .trim()
    .url("Please provide a valid URL")
    .refine(isTeraboxUrl, {
      message:
        "URL must be a valid TeraBox link (e.g., https://1024terabox.com/s/1... or https://www.terabox.com/s/1...)",
    }),
});

module.exports = {
  teraboxDownloadSchema,
};
