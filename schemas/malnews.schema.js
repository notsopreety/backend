const { z } = require("zod");

const malnewsPageSchema = z.object({
  page: z
    .coerce.number({ error: "Page must be a number" })
    .int("Page must be an integer")
    .min(1, "Page must be at least 1"),
});

const malnewsIdSchema = z.object({
  id: z
    .string({ error: "News ID is required" })
    .trim()
    .regex(/^\d+$/, "News ID must be a numeric string"),
});

module.exports = {
  malnewsPageSchema,
  malnewsIdSchema,
};
