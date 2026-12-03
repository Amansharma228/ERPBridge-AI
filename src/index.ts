
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import pg from "pg";

import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { createRepository } from "./repository.js";
import { createDraftRepository } from "./draft-repository.js";
import { createServer } from "./server.js";

// Load environment variables
function loadEnvironment() {
  try {
    loadEnvFile(
      fileURLToPath(new URL("../.env", import.meta.url))
    );
  } catch (error) {
    if (
      (error as NodeJS.ErrnoException).code !== "ENOENT"
    ) {
      throw new Error(
        "Could not read the project .env file."
      );
    }
  }
}

// Validate database URL
function requireDatabaseUrl(key: string): string {
  const value = process.env[key];
  const url = URL.parse(value ?? "");

  if (
    !value ||
    !url ||
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !url.hostname ||
    url.pathname.length < 2 ||
    !url.username
  ) {
    throw new Error(
      `Set ${key} to a valid PostgreSQL connection URL.`
    );
  }

  return value;
}

async function main() {
  loadEnvironment();

  // Read-only database connection
  const readPool = new pg.Pool({
    connectionString: requireDatabaseUrl("DATABASE_URL"),
    max: 4,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
    allowExitOnIdle: true
  });

  readPool.on("error", () => {
    console.error("An idle reader connection failed.");
  });

  // Separate database connection for draft creation
  const draftsEnabled =
    process.env.ENABLE_DRAFT_WRITES === "true";

  const draftPool = draftsEnabled
    ? new pg.Pool({
        connectionString: requireDatabaseUrl(
          "DRAFTER_DATABASE_URL"
        ),
        max: 2,
        connectionTimeoutMillis: 3000,
        statement_timeout: 5000,
        allowExitOnIdle: true
      })
    : undefined;

  draftPool?.on("error", () => {
    console.error("An idle drafter connection failed.");
  });

  // Check the draft database connection before serving
  try {
    if (draftPool) {
      await draftPool.query("SELECT 1");
    }
  } catch (error) {
    await Promise.allSettled([
      readPool.end(),
      draftPool?.end()
    ]);

    throw error;
  }

  // Start MCP server.
  // IMPORTANT: Do not close the pools immediately.
  const handle = serveStdio(() => {
    const server = createServer(
      createRepository(readPool),
      draftPool
        ? createDraftRepository(draftPool)
        : undefined
    );

    // Close database pools only when MCP disconnects.
    server.server.onclose = () => {
      void Promise.allSettled([
        readPool.end(),
        ...(draftPool ? [draftPool.end()] : [])
      ]).then(results => {
        if (
          results.some(result => result.status === "rejected")
        ) {
          console.error(
            "ERPBridge database cleanup encountered an error."
          );
        }
      });
    };

    return server;
  });

  // Graceful shutdown
  const shutdown = () => {
    void handle.close().catch(error => {
      console.error(
        "MCP shutdown failed:",
        error instanceof Error ? error.message : error
      );
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error
      ? error.message
      : "ERPBridge startup failed."
  );

  process.exitCode = 1;
});
