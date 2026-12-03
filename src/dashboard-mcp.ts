/** Read-only MCP entry point for the dashboard assistant.
 * Never loads the draft writer or reviewer credentials.
 */
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createRepository } from './repository.js';
import { createServer } from './server.js';

try {
  loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL must be set in the ignored .env file.');
const pool = new pg.Pool({
  connectionString: url,
  max: 2,
  connectionTimeoutMillis: 3000,
  statement_timeout: 5000,
  allowExitOnIdle: true
});
pool.on('error', () => console.error('Dashboard MCP: idle database connection failed'));
const handle = serveStdio(() => {
  const server = createServer(createRepository(pool));
  server.server.onclose = () => { void pool.end().catch(() => {}); };
  return server;
});
const shutdown = () => void handle.close().catch(() => {});
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
