
import type { Pool } from "pg";

// Inventory product structure
export interface InventoryItem {
  sku: string;
  name: string;
  unit: string;
  supplier_code: string;
  reorder_point: number;
  target_stock: number;
  on_hand: string;
  reserved: string;
  available: string;
}

// Supplier structure
export interface Supplier {
  code: string;
  name: string;
  email: string;
  city: string;
  lead_time_days: number;
}

// Database operations
export interface Repository {
  getInventory(sku: string): Promise<InventoryItem | undefined>;

  findLowStock(limit: number): Promise<InventoryItem[]>;

  getSupplier(code: string): Promise<Supplier | undefined>;
}

// PostgreSQL repository implementation
export function createRepository(
  db: Pick<Pool, "query">
): Repository {
  return {
    // Get inventory details for one product
    async getInventory(sku) {
      const { rows } = await db.query<InventoryItem>(
        `SELECT *
         FROM erpbridge.inventory
         WHERE sku = $1`,
        [sku]
      );

      return rows[0];
    },

    // Find products at or below their reorder point
    async findLowStock(limit) {
      const { rows } = await db.query<InventoryItem>(
        `SELECT *
         FROM erpbridge.inventory
         WHERE available <= reorder_point
         ORDER BY
           (reorder_point - available) DESC,
           sku ASC
         LIMIT $1`,
        [limit]
      );

      return rows;
    },

    // Retrieve supplier information
    async getSupplier(code) {
      const { rows } = await db.query<Supplier>(
        `SELECT
           code,
           name,
           email,
           city,
           lead_time_days
         FROM erpbridge.suppliers
         WHERE code = $1`,
        [code]
      );

      return rows[0];
    }
  };
}
