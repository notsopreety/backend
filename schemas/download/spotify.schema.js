const { z } = require("zod");

const isSpotifyUrl = (val) => {
  try {
    const url = new URL(val);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return ["open.spotify.com", "spotify.com", "spotify.link"].includes(url.hostname);
  } catch {
    return false;
  }
};

const spotifyDownloadSchema = z.object({
  url: z
    .string({ error: "The 'url' parameter is required" })
    .trim()
    .url("Please provide a valid URL")
    .refine(isSpotifyUrl, {
      message: "URL must be a valid Spotify link (e.g., https://open.spotify.com/track/...)",
    }),
});

module.exports = {
  spotifyDownloadSchema,
};
