
import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { Repository } from "./repository.js";

// Validate product SKUs and supplier codes
const code = z.string()
  .min(1)
  .max(40)
  .regex(
    /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/,
    "Use letters and digits separated by single hyphens."
  );

// Input schemas
const lookupSku = z.strictObject({
  sku: code.describe("Exact SKU, e.g. BLT-M8-30")
});

const lookupSupplier = z.strictObject({
  code: code.describe(
    "Exact supplier code, e.g. SUP-ATLAS"
  )
});

const lowStock = z.strictObject({
  limit: z.number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Default: 25. Maximum: 100.")
});

// All tools currently read data only
const annotations = {
  readOnlyHint: true,
  openWorldHint: false
};

// Successful MCP response
function success(data: Record<string, unknown>) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data)
      }
    ],
    structuredContent: data
  };
}

// MCP error response
function failure(message: string) {
  return {
    content: [
      {
        type: "text" as const,
        text: message
      }
    ],
    isError: true
  };
}

// Safely execute database operations
async function read(
  operation: () => Promise<
    ReturnType<typeof success> |
    ReturnType<typeof failure>
  >
) {
  try {
    return await operation();
  } catch (error) {
    const errorCode =
      typeof error === "object" &&
      error !== null &&
      "code" in error
        ? String(error.code)
        : "unknown";

    console.error(
      "ERPBridge database read failed (%s).",
      errorCode
    );

    return failure(
      "Inventory database read failed. " +
      "Check that PostgreSQL is reachable and initialized."
    );
  }
}

// Create MCP server
export function createServer(repository: Repository) {
  const server = new McpServer({
    name: "erpbridge-ai",
    version: "0.2.0"
  });

  // ==========================================
  // TOOL 1: GET INVENTORY
  // ==========================================

  server.registerTool(
    "get_inventory",
    {
      description:
        "Look up a product by SKU and return " +
        "stock totals across warehouses.",
      inputSchema: lookupSku,
      annotations
    },

    ({ sku }) =>
      read(async () => {
        const item = await repository.getInventory(
          sku.toUpperCase()
        );

        return item
          ? success({ item })
          : failure(`Unknown SKU: ${sku}.`);
      })
  );

  // ==========================================
  // TOOL 2: FIND LOW STOCK
  // ==========================================

  server.registerTool(
    "find_low_stock",
    {
      description:
        "List products at or below their reorder " +
        "point, largest shortfall first.",
      inputSchema: lowStock,
      annotations
    },

    ({ limit }) =>
      read(async () => {
        const items = await repository.findLowStock(
          limit ?? 25
        );

        return success({
          items,
          count: items.length
        });
      })
  );

  // ==========================================
  // TOOL 3: GET SUPPLIER
  // ==========================================

  server.registerTool(
    "get_supplier",
    {
      description:
        "Look up a supplier by code and return " +
        "contact details and lead time.",
      inputSchema: lookupSupplier,
      annotations
    },

    ({ code }) =>
      read(async () => {
        const supplier = await repository.getSupplier(
          code.toUpperCase()
        );

        return supplier
          ? success({ supplier })
          : failure(`Unknown supplier code: ${code}.`);
      })
  );

  // ==========================================
  // TOOL 4: SUGGEST REORDER (NEW)
  // ==========================================

  server.registerTool(
    "suggest_reorder",
    {
      description:
        "Find products at or below their reorder " +
        "point and calculate suggested replenishment " +
        "quantities using target stock levels. " +
        "This is read-only and does not create orders.",

      inputSchema: lowStock,
      annotations
    },

    ({ limit }) =>
      read(async () => {
        // Step 1: Retrieve low-stock products
        const items = await repository.findLowStock(
          limit ?? 25
        );

        // Step 2: Calculate suggested order quantity
        const recommendations = items.map(item => {
          const available = BigInt(item.available);
          const target = BigInt(item.target_stock);

          const difference = target - available;

          const suggestedQuantity =
            difference > 0n ? difference : 0n;

          return {
            ...item,
            suggested_quantity:
              suggestedQuantity.toString()
          };
        });

        // Step 3: Return recommendations
        return success({
          items: recommendations,
          count: recommendations.length,
          policy:
            "Reorder when available <= reorder_point. " +
            "Replenish up to target_stock. " +
            "Suggestions only; no purchase order created."
        });
      })
  );

  return server;
}
