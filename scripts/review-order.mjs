import pg from 'pg';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseReviewArgs } from './review-utils.mjs';

async function main() {
  const { id, decision, reason } = parseReviewArgs(process.argv.slice(2));
  try {
    loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  const connectionString = process.env.REVIEWER_DATABASE_URL;
  if (!connectionString) {
    throw new Error('Set REVIEWER_DATABASE_URL in the ignored .env file.');
  }

  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username) {
    throw new Error('REVIEWER_DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (decodeURIComponent(url.username) !== 'erpbridge_reviewer') {
    throw new Error('REVIEWER_DATABASE_URL must use the erpbridge_reviewer role.');
  }

  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000
  });

  try {
    await client.connect();
    const { rows } = await client.query(
      `SELECT order_id::text AS order_id, status, supplier_code, reviewed_by, reviewed_at
         FROM erpbridge.review_purchase_order($1::bigint, $2::text, $3::text)`,
      [id, decision, reason]
    );
    if (rows.length !== 1) throw new Error('Unexpected review operation result.');
    console.log(JSON.stringify({ review: rows[0], notice: 'Local demo only; no order sent to a supplier.' }, null, 2));
  } finally {
    await client.end();
  }
}

main().catch(error => {
  console.error('Review failed:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
