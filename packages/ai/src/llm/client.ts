import type { Document } from "@langchain/core/documents";
import { ChatOpenAI } from "@langchain/openai";
// No "dotenv/config" here: it re-read .env on import and undid whatever the
// application had already decided about the environment -- including the
// tracing flags the CLI clears before rendering. Both consumers (the CLI and
// the GitHub app) load .env themselves, first thing.
import { getAiEnvConfig } from "../env.js";
import type { FormatContextOptions, InvokeOptions } from "../types";

const models = new Map<string, ChatOpenAI>();

/**
 * Newer models reject any temperature other than their default, so the
 * setting cannot simply be sent to everything. Which models those are keeps
 * changing, so instead of a list that goes stale, the first rejection is
 * remembered and that model is rebuilt without it.
 */
const refusesTemperature = new Set<string>();

function isTemperatureRejection(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("temperature") && message.includes("does not support")
  );
}

export function getChatModel(modelName?: string): ChatOpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is required. Define it in .env before generating docs.",
    );
  }
  const envConfig = getAiEnvConfig();
  const name = modelName ?? envConfig.openaiModel;

  const cached = models.get(name);
  if (cached) return cached;

  const model = new ChatOpenAI({
    model: name,
    apiKey,
    ...(refusesTemperature.has(name)
      ? {}
      : { temperature: envConfig.temperature }),
    maxRetries: envConfig.maxRetries,
    timeout: 60_000,
  });
  models.set(name, model);
  return model;
}

export function formatContext(
  documents: Document[],
  options: FormatContextOptions = {},
): string {
  const envConfig = getAiEnvConfig();
  const maxEntries = options.maxEntries ?? envConfig.maxEntriesDefault;
  const maxCharsPerEntry =
    options.maxCharsPerEntry ?? envConfig.maxCharsPerEntryDefault;

  return documents
    .slice(0, maxEntries)
    .map((doc, index) => {
      const identifier =
        (typeof doc.metadata?.path === "string" && doc.metadata.path) ||
        (typeof doc.metadata?.source === "string" && doc.metadata.source) ||
        `Snippet ${index + 1}`;

      const score =
        typeof doc.metadata?.score === "number"
          ? ` (score: ${doc.metadata.score.toFixed(2)})`
          : "";

      const trimmedContent =
        doc.pageContent.length > maxCharsPerEntry
          ? `${doc.pageContent.slice(0, maxCharsPerEntry)}…`
          : doc.pageContent;

      return [
        `### ${identifier}${score}`,
        "```",
        trimmedContent.trim(),
        "```",
      ].join("\n");
    })
    .join("\n\n");
}

export async function invokeLLM({
  prompt,
  tags,
  metadata,
  model,
}: InvokeOptions) {
  const name = model ?? getAiEnvConfig().openaiModel;

  try {
    return await getChatModel(name).invoke(prompt, { tags, metadata });
  } catch (error) {
    if (refusesTemperature.has(name) || !isTemperatureRejection(error)) {
      throw error;
    }

    refusesTemperature.add(name);
    models.delete(name);
    return await getChatModel(name).invoke(prompt, { tags, metadata });
  }
}

/** Test seam: the caches above outlive a single generation. */
export function __resetModelCache(): void {
  models.clear();
  refusesTemperature.clear();
}
