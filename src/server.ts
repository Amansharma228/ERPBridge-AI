import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import type { Repository } from './repository.js';

const code = z.string().min(1).max(40).regex(
  /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/,
  'Use letters and digits separated by single hyphens.',
);
const lookupSku = z.strictObject({ sku: code.describe('Exact SKU, e.g. BLT-M8-30') });
const lookupSupplier = z.strictObject({
  code: code.describe('Exact supplier code, e.g. SUP-ATLAS'),
});
const lowStock = z.strictObject({
  limit: z.number().int().min(1).max(100).optional().describe('Default: 25. Maximum: 100.'),
});
const annotations = { readOnlyHint: true, openWorldHint: false };

function success(data: Record<string, unknown>) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function failure(message: string) {
  return { content: [{ type: 'text' as const, text: message }], isError: true };
}

async function read(operation: () => Promise<ReturnType<typeof success> | ReturnType<typeof failure>>) {
  try {
    return await operation();
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? String(error.code)
      : 'unknown';
    console.error('ERPBridge database read failed (%s).', code);
    return failure('Inventory database read failed. Check that PostgreSQL is reachable and initialized.');
  }
}

export function createServer(repository: Repository) {
  const server = new McpServer({ name: 'erpbridge-ai', version: '0.1.0' });

  server.registerTool('get_inventory', {
    description: 'Look up a product by SKU and return stock totals across warehouses.',
    inputSchema: lookupSku,
    annotations,
  }, ({ sku }) => read(async () => {
    const item = await repository.getInventory(sku.toUpperCase());
    return item ? success({ item }) : failure(`Unknown SKU: ${sku}.`);
  }));

  server.registerTool('find_low_stock', {
    description: 'List products at or below their reorder point, largest shortfall first.',
    inputSchema: lowStock,
    annotations,
  }, ({ limit }) => read(async () => {
    const items = await repository.findLowStock(limit ?? 25);
    return success({ items, count: items.length });
  }));

  server.registerTool('get_supplier', {
    description: 'Look up a supplier by code and return contact details and lead time.',
    inputSchema: lookupSupplier,
    annotations,
  }, ({ code }) => read(async () => {
    const supplier = await repository.getSupplier(code.toUpperCase());
    return supplier ? success({ supplier }) : failure(`Unknown supplier code: ${code}.`);
  }));

  return server;
}
