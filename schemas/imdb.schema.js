const { z } = require("zod");

const imdbTitleParamsSchema = z.object({
  id: z
    .string({ error: "The 'id' parameter is required" })
    .trim()
    .toLowerCase()
    .regex(/^tt\d{7,10}$/i, "IMDb title ID must look like tt1375666"),
});

const imdbSearchQuerySchema = z.object({
  q: z
    .string({ error: "The 'q' parameter is required" })
    .trim()
    .min(1, "Search term cannot be empty")
    .max(100, "Search term must be 100 characters or fewer"),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  after: z
    .string()
    .trim()
    .max(2048)
    .regex(/^[A-Za-z0-9+/=_-]+$/, "Invalid pagination cursor")
    .optional(),
});

const imdbGenreParamsSchema = z.object({
  genre: z
    .string({ error: "The 'genre' parameter is required" })
    .trim()
    .min(1, "Genre cannot be empty")
    .max(30, "Genre must be 30 characters or fewer"),
});

const imdbGenreQuerySchema = z.object({
  type: z.enum(["movie", "tvSeries", "tvMiniSeries", "short"]).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  after: z
    .string()
    .trim()
    .max(2048)
    .regex(/^[A-Za-z0-9+/=_-]+$/, "Invalid pagination cursor")
    .optional(),
});

// Shared chart pagination (top picks, fan favorites, trending people).
const imdbChartQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
  after: z
    .string()
    .trim()
    .max(2048)
    .regex(/^[A-Za-z0-9+/=_-]+$/, "Invalid pagination cursor")
    .optional(),
});

const imdbTopMeterQuerySchema = z.object({
  type: z.enum(["all", "movie", "tv"]).default("all"),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  after: z
    .string()
    .trim()
    .max(2048)
    .regex(/^[A-Za-z0-9+/=_-]+$/, "Invalid pagination cursor")
    .optional(),
});

const imdbUpcomingQuerySchema = z.object({
  type: z.enum(["movie", "tv"]).default("tv"),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  after: z
    .string()
    .trim()
    .max(2048)
    .regex(/^[A-Za-z0-9+/=_-]+$/, "Invalid pagination cursor")
    .optional(),
});

module.exports = {
  imdbTitleParamsSchema,
  imdbSearchQuerySchema,
  imdbGenreParamsSchema,
  imdbGenreQuerySchema,
  imdbChartQuerySchema,
  imdbTopMeterQuerySchema,
  imdbUpcomingQuerySchema,
};
