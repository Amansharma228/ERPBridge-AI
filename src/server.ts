import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { Repository } from "./repository.js";
import { DraftValidationError, type DraftRepository } from "./draft-repository.js";

const code = z.string().min(1).max(40).regex(
  /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/,
  "Use letters and digits separated by single hyphens."
);
const lookupSku = z.strictObject({ sku: code.describe("Exact SKU") });
const lookupSupplier = z.strictObject({ code: code.describe("Exact supplier code") });
const lowStock = z.strictObject({
  limit: z.number().int().min(1).max(100).optional().describe("Default 25, max 100")
});
const draftSchema = z.strictObject({
  request_id: z.string().uuid().describe("Caller-generated UUID, reused only for retries"),
  supplier_code: code.describe("All line items must belong to this supplier"),
  items: z.array(z.strictObject({
    sku: code,
    quantity: z.number().int().min(1).max(1000)
  })).min(1).max(10)
});

const readAnnotations = { readOnlyHint: true, openWorldHint: false };

function success(data: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data
  };
}
function failure(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}
async function read(operation: () => Promise<ReturnType<typeof success> | ReturnType<typeof failure>>) {
  try {
    return await operation();
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error
      ? String(error.code) : "unknown";
    console.error("ERPBridge database read failed (%s).", code);
    return failure("Inventory database read failed. Check PostgreSQL configuration.");
  }
}

// The drafter is optional: set ENABLE_DRAFT_WRITES=true locally to expose the draft tool.
export function createServer(repository: Repository, drafter?: DraftRepository) {
  const server = new McpServer({ name: "erpbridge-ai", version: "0.3.0" });

  server.registerTool("get_inventory", {
    description: "Look up a product by SKU and return stock totals across warehouses.",
    inputSchema: lookupSku, annotations: readAnnotations
  }, ({ sku }) => read(async () => {
    const item = await repository.getInventory(sku.toUpperCase());
    return item ? success({ item }) : failure(`Unknown SKU: ${sku}.`);
  }));

  server.registerTool("find_low_stock", {
    description: "List products at or below their reorder point, largest shortfall first.",
    inputSchema: lowStock, annotations: readAnnotations
  }, ({ limit }) => read(async () => {
    const items = await repository.findLowStock(limit ?? 25);
    return success({ items, count: items.length });
  }));

  server.registerTool("get_supplier", {
    description: "Look up a supplier by code and return contact details and lead time.",
    inputSchema: lookupSupplier, annotations: readAnnotations
  }, ({ code }) => read(async () => {
    const supplier = await repository.getSupplier(code.toUpperCase());
    return supplier ? success({ supplier }) : failure(`Unknown supplier code: ${code}.`);
  }));

  server.registerTool("suggest_reorder", {
    description: "Calculate suggested replenishment to target stock for low-stock products. Read-only.",
    inputSchema: lowStock, annotations: readAnnotations
  }, ({ limit }) => read(async () => {
    const items = await repository.findLowStock(limit ?? 25);
    const recommendations = items.map(item => {
      const difference = BigInt(item.target_stock) - BigInt(item.available);
      return { ...item, suggested_quantity: (difference > 0n ? difference : 0n).toString() };
    });
    return success({
      items: recommendations,
      count: recommendations.length,
      policy:
  "Reorder when available <= reorder_point. " +
  "Replenish to target_stock. " +
  "Suggestions only; no purchase order created."
    });
  }));

  if (drafter) {
    server.registerTool("create_purchase_order_draft", {
      description: "Save a fictional supplier-specific purchase-order DRAFT. Requires a caller-generated request ID; never submits or approves orders.",
      inputSchema: draftSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      }
    }, async input => {
      try {
        // No model-supplied actor: this is a fixed, clearly labeled local-demo identity.
        // Real multi-user access requires authentication before exposing this remotely.
        const draft = await drafter.createDraft(input, "local-demo-operator");
        return success({ draft });
      } catch (error) {
        if (error instanceof DraftValidationError) {
          return failure(error.message);
        }
        const errorCode =
  typeof error === "object" &&
  error !== null &&
  "code" in error
    ? String(error.code)
    : "unknown";

const errorMessage =
  error instanceof Error
    ? error.message
    : "Unexpected error";

console.error("ERPBridge draft creation failed:", {
  code: errorCode,
  message: errorMessage
});
        return failure("Could not save purchase order draft. Check draft database access.");
      }
    });
  }

  return server;
}
