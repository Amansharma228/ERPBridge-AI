import type { Pool, PoolClient } from "pg";

export interface DraftLine {
  sku: string;
  quantity: number;
}

export interface DraftInput {
  request_id: string;
  supplier_code: string;
  items: DraftLine[];
}

export interface DraftResult {
  order_id: string;
  status: "DRAFT" | "APPROVED" | "REJECTED";
  supplier_code: string;
  created_by: string;
  items: DraftLine[];
  already_existed: boolean;
  notice: string;
}

export class DraftValidationError extends Error {}

export interface DraftRepository {
  createDraft(input: DraftInput, actor: string): Promise<DraftResult>;
}

interface OrderRow {
  id: string;
  supplier_code: string;
  status: "DRAFT" | "APPROVED" | "REJECTED";
  created_by: string;
}

function normalize(input: DraftInput): DraftInput {
  const supplier_code = input.supplier_code.toUpperCase();
  const items = input.items.map(item => ({
    sku: item.sku.toUpperCase(),
    quantity: item.quantity
  }));
  if (new Set(items.map(item => item.sku)).size !== items.length) {
    throw new DraftValidationError("Each product SKU may appear only once.");
  }
  return { request_id: input.request_id, supplier_code, items };
}

async function verifySupplierAndItems(db: PoolClient, input: DraftInput) {
  const supplier = await db.query<{ code: string }>(
    "SELECT code FROM erpbridge.suppliers WHERE code = $1",
    [input.supplier_code]
  );
  if (supplier.rowCount !== 1) {
    throw new DraftValidationError("Unknown supplier code.");
  }

  const products = await db.query<{ sku: string; supplier_code: string }>(
    `SELECT sku, supplier_code FROM erpbridge.products
     WHERE sku = ANY($1::text[])`,
    [input.items.map(item => item.sku)]
  );
  const bySku = new Map(products.rows.map(p => [p.sku, p.supplier_code]));
  for (const line of input.items) {
    const actualSupplier = bySku.get(line.sku);
    if (!actualSupplier) {
      throw new DraftValidationError(`Unknown product SKU: ${line.sku}`);
    }
    if (actualSupplier !== input.supplier_code) {
      throw new DraftValidationError(
        `${line.sku} does not belong to supplier ${input.supplier_code}.`
      );
    }
  }
}

async function getExisting(db: PoolClient, requestId: string): Promise<{
  order: OrderRow;
  items: DraftLine[];
}> {
  const result = await db.query<OrderRow>(
    `SELECT id::text AS id, supplier_code, status, created_by
     FROM erpbridge.purchase_orders WHERE request_id = $1`,
    [requestId]
  );
  if (result.rows.length !== 1) {
    throw new Error("Idempotency conflict: saved order not found.");
  }
  const order = result.rows[0];
  const lines = await db.query<{ sku: string; quantity: string }>(
    `SELECT sku, quantity::text AS quantity
     FROM erpbridge.purchase_order_items
     WHERE purchase_order_id = $1`,
    [order.id]
  );
  const items = lines.rows.map(line => ({
    sku: line.sku,
    quantity: Number(line.quantity)
  }));
  return { order, items };
}

function sameLines(left: DraftLine[], right: DraftLine[]): boolean {
  const sort = (rows: DraftLine[]) => [...rows].sort((a, b) => a.sku.localeCompare(b.sku));
  return JSON.stringify(sort(left)) === JSON.stringify(sort(right));
}

export function createDraftRepository(pool: Pool): DraftRepository {
  return {
    async createDraft(raw, actor) {
      const input = normalize(raw);
      const db = await pool.connect();
      try {
        await db.query("BEGIN");
        await verifySupplierAndItems(db, input);

        const insertion = await db.query<OrderRow>(
          `INSERT INTO erpbridge.purchase_orders
             (supplier_code, created_by, request_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (request_id) DO NOTHING
           RETURNING id::text AS id, supplier_code, status, created_by`,
          [input.supplier_code, actor, input.request_id]
        );

        let order: OrderRow;
        let alreadyExisted = false;
        if (insertion.rows.length === 0) {
          alreadyExisted = true;
          const existing = await getExisting(db, input.request_id);
          order = existing.order;
          if (
            order.supplier_code !== input.supplier_code ||
            order.created_by !== actor ||
            !sameLines(existing.items, input.items)
          ) {
            throw new DraftValidationError(
              "This request ID was already used for a different draft."
            );
          }
        } else {
          order = insertion.rows[0];
          for (const line of input.items) {
            await db.query(
              `INSERT INTO erpbridge.purchase_order_items
                 (purchase_order_id, sku, quantity) VALUES ($1, $2, $3)`,
              [order.id, line.sku, line.quantity]
            );
          }
          await db.query(
            `INSERT INTO erpbridge.purchase_order_audit
               (purchase_order_id, action, actor, details)
             VALUES ($1, $2, $3, $4::jsonb)`,
            [order.id, "DRAFT_CREATED", actor,
              JSON.stringify({ request_id: input.request_id, items: input.items })]
          );
        }

        await db.query("COMMIT");
        return {
          order_id: order.id,
          status: order.status,
          supplier_code: order.supplier_code,
          created_by: order.created_by,
          items: input.items,
          already_existed: alreadyExisted,
          notice: "Fictional ERP draft only. No supplier order was sent."
        };
      } catch (error) {
        await db.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        db.release();
      }
    }
  };
}
