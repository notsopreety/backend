const { z } = require("zod");

const pinsearchQuerySchema = z.object({
  keywords: z
    .string({ error: "The 'keywords' parameter is required" })
    .trim()
    .min(1, "Keywords cannot be empty")
    .max(200, "Keywords must be 200 characters or less"),
  limit: z.coerce
    .number({ error: "The 'limit' parameter must be a number" })
    .int("Limit must be a whole number")
    .min(1, "Limit must be at least 1")
    .max(100, "Limit must be 100 or less")
    .default(30),
});

module.exports = {
  pinsearchQuerySchema,
};
