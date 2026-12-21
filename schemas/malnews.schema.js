const { z } = require("zod");

// MyAnimeList news list endpoint: optional page number
const malNewsListSchema = z.object({
  page: z
    .string()
    .optional()
    .default("1")
    .transform((val) => {
      const n = Number(val);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
    }),
});

// MyAnimeList news article endpoint: numeric news id in the path
const malNewsIdSchema = z.object({
  id: z
    .string({ error: "Parameter 'id' is required" })
    .trim()
    .min(1, "News ID cannot be empty")
    .refine((val) => /^\d+$/.test(val) && Number(val) > 0, {
      message: "News ID must be a positive numeric MyAnimeList news ID",
    }),
});

module.exports = {
  malNewsListSchema,
  malNewsIdSchema,
};
