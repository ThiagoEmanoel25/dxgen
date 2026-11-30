// IMPORTANT: Load .env FIRST before any other imports
// This ensures environment variables are available when other packages (like @repo/ai) load
import "./env-loader.js";

import type { Probot } from "probot";
import { handlePROpened } from "./handlers/pr-opened.handler";
import { shouldUseEdgeFunctions } from "./utils/edge-function-client";
import { requireValidEnvironment } from "./utils/env-validation";

/**
 * Main Probot application
 * Listens to pull_request.opened events and generates documentation
 */
export default (app: Probot) => {
  app.log.info("DXGen GitHub App initialized");

  // Fail fast: a half-configured service would listen but fail every webhook.
  requireValidEnvironment();

  // Log which mode we're using
  if (shouldUseEdgeFunctions()) {
    app.log.info("Using Edge Functions mode (keys stored in Supabase)");
  } else {
    app.log.info("Using direct mode (API keys from environment)");
  }

  // Listen to pull_request.opened events
  app.on("pull_request.opened", async (context) => {
    app.log.info(
      `Received pull_request.opened event for PR #${context.payload.pull_request.number}`,
    );

    try {
      await handlePROpened(context);
    } catch (error) {
      app.log.error({ err: error }, "Failed to handle PR opened event");
      // Error is already logged and commented on the PR in the handler
    }
  });

  // Health check endpoint
  app.on("ping", async () => {
    app.log.info("Received ping event");
  });
};
