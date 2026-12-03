import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createRepository } from './repository.js';
import { createServer } from './server.js';

function databaseUrl(): string {
  try {
    loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new Error('Could not read the project .env file.');
    }
  }

  const value = process.env.DATABASE_URL;
  const url = URL.parse(value ?? '');
  if (!value || !url || !['postgresql:', 'postgres:'].includes(url.protocol)
      || !url.hostname || url.pathname.length < 2 || !url.username) {
    throw new Error('Set DATABASE_URL to a PostgreSQL URL with a user, host, and database name.');
  }
  return value;
}

async function main() {
  const pool = new pg.Pool({
    connectionString: databaseUrl(),
    max: 4,
    connectionTimeoutMillis: 3_000,
    statement_timeout: 5_000,
    allowExitOnIdle: true,
  });
  pool.on('error', () => console.error('An idle PostgreSQL connection failed.'));
  const repository = createRepository(pool);
  await serveStdio(() => createServer(repository));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'ERPBridge startup failed.');
  process.exitCode = 1;
});
