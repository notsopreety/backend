const { z } = require("zod");

const isSoundCloudUrl = (val) => {
  try {
    const url = new URL(val);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    // soundcloud.com and its own subdomains, plus the legacy snd.sc shortener
    return url.hostname === "snd.sc" || /^(?:[a-z0-9-]+\.)*soundcloud\.com$/i.test(url.hostname);
  } catch {
    return false;
  }
};

const soundcloudDownloadSchema = z.object({
  url: z
    .string({ error: "The 'url' parameter is required" })
    .trim()
    .url("Please provide a valid URL")
    .refine(isSoundCloudUrl, {
      message: "URL must be a valid SoundCloud link (e.g., https://soundcloud.com/artist/track)",
    }),
});

module.exports = {
  soundcloudDownloadSchema,
};
