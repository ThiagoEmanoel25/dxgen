import { z } from "zod";

const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess(
    (value) => (value === "" || value === undefined ? undefined : value),
    z.coerce.number().pipe(schema).optional(),
  );

/**
 * Environment variable schema for AI package configuration.
 * All values have fallbacks to ensure the system works without explicit configuration.
 */
const aiEnvSchema = z.object({
  // OpenAI model configuration
  AI_OPENAI_MODEL: z.string().optional(),

  // Diagrams are the hardest output to get right: the model has to hold the
  // whole architecture in mind and emit Mermaid that actually parses.
  AI_DIAGRAM_MODEL: z.string().optional(),

  // LLM generation parameters
  AI_TEMPERATURE: optionalNumber(z.number().min(0).max(2)),
  AI_MAX_RETRIES: optionalNumber(z.number().int().min(0)),

  // Context formatting defaults
  AI_MAX_ENTRIES_DEFAULT: optionalNumber(z.number().int().positive()),
  AI_MAX_CHARS_PER_ENTRY_DEFAULT: optionalNumber(z.number().int().positive()),
});

/**
 * Validated and parsed AI environment configuration with fallbacks.
 */
export interface AiEnvConfig {
  openaiModel: string;
  diagramModel: string;
  temperature: number;
  maxRetries: number;
  maxEntriesDefault: number;
  maxCharsPerEntryDefault: number;
}

/**
 * Parse and validate AI environment variables with fallbacks.
 */
export function getAiEnvConfig(): AiEnvConfig {
  const raw = aiEnvSchema.parse(process.env);

  return {
    openaiModel: raw.AI_OPENAI_MODEL ?? "gpt-4o-mini",
    // Not the newest model available, which was measured and lost: on the
    // same input gpt-6.2-sol took 31s against 11s and wrote less, because it
    // only runs at temperature 1 and cannot be pinned down. gpt-5.4-mini
    // accepts temperature 0.3 and produced valid Mermaid in every run.
    // Override with AI_DIAGRAM_MODEL.
    diagramModel: raw.AI_DIAGRAM_MODEL ?? raw.AI_OPENAI_MODEL ?? "gpt-5.4-mini",
    temperature: raw.AI_TEMPERATURE ?? 0.3,
    maxRetries: raw.AI_MAX_RETRIES ?? 3,
    maxEntriesDefault: raw.AI_MAX_ENTRIES_DEFAULT ?? 15,
    maxCharsPerEntryDefault: raw.AI_MAX_CHARS_PER_ENTRY_DEFAULT ?? 2_000,
  };
}
