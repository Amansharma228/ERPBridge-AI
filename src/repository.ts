import type { Pool } from 'pg';

export interface InventoryItem {
  sku: string;
  name: string;
  unit: string;
  supplier_code: string;
  reorder_point: number;
  on_hand: string;
  reserved: string;
  available: string;
}

export interface Supplier {
  code: string;
  name: string;
  email: string;
  city: string;
  lead_time_days: number;
}

export interface Repository {
  getInventory(sku: string): Promise<InventoryItem | undefined>;
  findLowStock(limit: number): Promise<InventoryItem[]>;
  getSupplier(code: string): Promise<Supplier | undefined>;
}

export function createRepository(db: Pick<Pool, 'query'>): Repository {
  return {
    async getInventory(sku) {
      const { rows } = await db.query<InventoryItem>(
        'SELECT * FROM erpbridge.inventory WHERE sku = $1',
        [sku],
      );
      return rows[0];
    },
    async findLowStock(limit) {
      const { rows } = await db.query<InventoryItem>(
        `SELECT * FROM erpbridge.inventory
         WHERE available <= reorder_point
         ORDER BY (reorder_point - available) DESC, sku ASC
         LIMIT $1`,
        [limit],
      );
      return rows;
    },
    async getSupplier(code) {
      const { rows } = await db.query<Supplier>(
        `SELECT code, name, email, city, lead_time_days
         FROM erpbridge.suppliers WHERE code = $1`,
        [code],
      );
      return rows[0];
    },
  };
}
