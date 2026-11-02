const { z } = require("zod");

const DEFAULT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const messageItemSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string().min(1, "Message content cannot be empty"),
});

const parseHistoryArray = (val) => {
  if (!val || val.trim() === "") return [];
  try {
    const parsed = JSON.parse(val);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return []; // preserve old lenient behavior for malformed JSON
  }
};

const historyItemsSchema = z.array(messageItemSchema);

// GET /api/ai/chat query schema
const aiChatQuerySchema = z.object({
  prompt: z
    .string({ error: "Parameter 'prompt' is required" })
    .trim()
    .min(1, "Prompt cannot be empty"),
  model: z.string().trim().default(DEFAULT_MODEL),
  history: z
    .string()
    .optional()
    .default("[]")
    .transform(parseHistoryArray)
    .pipe(historyItemsSchema),
  system: z.string().trim().optional(),
});

// POST /api/ai/chat body schema
const aiChatBodySchema = z.object({
  prompt: z
    .string({ error: "Body field 'prompt' is required" })
    .trim()
    .min(1, "Prompt cannot be empty"),
  model: z.string().trim().default(DEFAULT_MODEL),
  history: z
    .union([historyItemsSchema, z.string().transform(parseHistoryArray).pipe(historyItemsSchema)])
    .optional()
    .default([]),
  system: z.string().trim().optional(),
});

module.exports = {
  DEFAULT_MODEL,
  aiChatQuerySchema,
  aiChatBodySchema,
};
