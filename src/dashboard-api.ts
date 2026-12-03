/** Local-only read API and Ollama proxy for the ERPBridge dashboard.
 * NEVER exposes the draft writer or reviewer credentials.
 */
import express from 'express';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import pg from 'pg';
import * as z from 'zod/v4';
import { answerDashboardQuestion } from './dashboard-agent.js';

try {
  loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('Set DATABASE_URL in your local .env');
const pool = new pg.Pool({
  connectionString: databaseUrl,
  max: 4,
  connectionTimeoutMillis: 3000,
  statement_timeout: 5000
});
pool.on('error', () => console.error('Dashboard API: idle database connection error'));
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', read_only: true }); }
  catch { res.status(503).json({ status: 'unavailable' }); }
});
app.get('/api/dashboard', async (_req, res) => {
  try {
    const [inventory, orders, audit, suppliers, orderLines] = await Promise.all([
      pool.query(`SELECT i.sku,i.name,i.unit,i.supplier_code,s.name AS supplier_name,
             s.city AS supplier_city,s.lead_time_days,i.reorder_point,i.target_stock,
             i.on_hand::text AS on_hand,i.reserved::text AS reserved,i.available::text AS available
             FROM erpbridge.inventory AS i
             JOIN erpbridge.suppliers AS s ON s.code=i.supplier_code
             ORDER BY CASE WHEN i.available <= i.reorder_point THEN 0 ELSE 1 END,
                      (i.reorder_point - i.available) DESC,i.sku`),
      pool.query(`SELECT p.id::text AS id,p.supplier_code,s.name AS supplier_name,
             p.status,p.created_by,p.created_at,p.reviewed_by,p.reviewed_at,
             COUNT(pi.sku)::int AS item_count,
             COALESCE(SUM(pi.quantity),0)::text AS total_units
             FROM erpbridge.purchase_orders AS p
             JOIN erpbridge.suppliers AS s ON s.code=p.supplier_code
             LEFT JOIN erpbridge.purchase_order_items AS pi ON pi.purchase_order_id=p.id
             GROUP BY p.id,s.name ORDER BY p.created_at DESC LIMIT 40`),
      pool.query(`SELECT id::text AS id,purchase_order_id::text AS order_id,
             action,actor,created_at FROM erpbridge.purchase_order_audit
             ORDER BY id DESC LIMIT 30`),
      pool.query(`SELECT code,name,city,lead_time_days FROM erpbridge.suppliers ORDER BY name`),
      pool.query(`SELECT pi.purchase_order_id::text AS order_id,pi.sku,
               p.name,pi.quantity::text AS quantity
               FROM erpbridge.purchase_order_items pi JOIN erpbridge.inventory p ON p.sku=pi.sku`)
    ]);
    const items = inventory.rows.map((r: any) => ({
      ...r, low_stock: Number(r.available) <= r.reorder_point,
      suggested_quantity: Number(r.available) <= r.reorder_point
        ? String(Math.max(0, r.target_stock - Number(r.available))) : '0'
    }));
    res.json({ mode: 'live', generated_at: new Date().toISOString(),
      inventory: items, orders: orders.rows.map((o: any) => ({
        ...o, lines: orderLines.rows.filter((l: any) => l.order_id === o.id)
      })), audit: audit.rows, suppliers: suppliers.rows });
  } catch (error) {
    // Errors stay on the server; no DB details or secrets go to browser.
    console.error('Dashboard query failed:', error instanceof Error ? error.message : 'unknown');
    res.status(503).json({ error: 'Dashboard database is unavailable or read access has not been granted.' });
  }
});
const chatSchema = z.strictObject({
  question: z.string().trim().min(1).max(800),
  history: z.array(z.strictObject({
    role: z.enum(['user','assistant']),
    content: z.string().max(1600)
  })).max(8).default([])
});
let busy = false; // Guard against exhausting a small local CPU/RAM with parallel requests.
app.post('/api/assistant', async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Invalid question or conversation history.' }); return; }
  if (busy) { res.status(429).json({ error: 'The local assistant is processing another request.' }); return; }
  busy = true;
  try {
    const result = await answerDashboardQuestion(parsed.data.question, parsed.data.history);
    res.json(result);
  } catch (error) {
    console.error('Dashboard assistant:', error instanceof Error ? error.message : 'unknown');
    res.status(503).json({ error: 'Local AI unavailable. Check that Ollama and qwen3:1.7b are running.' });
  } finally { busy = false; }
});
const webDist = join(dirname(fileURLToPath(import.meta.url)), '../dashboard/dist');
if (existsSync(join(webDist, 'index.html'))) {
  app.use(express.static(webDist));
  app.get(/.*/, (req, res, next) => {
    if (req.path.startsWith('/api/')) { next(); return; }
    res.sendFile(join(webDist, 'index.html'));
  });
}
const host = '127.0.0.1'; // Intentionally local-only; no authentication yet.
const port = Number(process.env.DASHBOARD_PORT || 4310);
const server = app.listen(port, host, () => {
  console.log(`ERPBridge read-only dashboard API: http://${host}:${port}`);
});
const shutdown = () => {
  server.close(() => { void pool.end(); });
};
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
