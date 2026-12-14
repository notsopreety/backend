const { z } = require("zod");

const imdbTitleParamsSchema = z.object({
  id: z
    .string({ error: "The 'id' parameter is required" })
    .trim()
    .toLowerCase()
    .regex(/^tt\d{7,10}$/i, "IMDb title ID must look like tt1375666"),
});

module.exports = {
  imdbTitleParamsSchema,
};
