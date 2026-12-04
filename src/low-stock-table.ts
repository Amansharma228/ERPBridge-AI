/** Deterministic Markdown table rendering from verified MCP low-stock records. */
export function isLowStockTableQuestion(question: string): boolean {
  const requestsTable = /\b(table|tabular|columns|spreadsheet)\b/i.test(question);
  const lowStock = /\b(low[\s-]?stock|running low|short on stock|below (?:the )?reorder|at or below (?:the )?reorder|reorder (?:point|threshold))\b/i.test(question);
  return requestsTable && lowStock;
}

function plainText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 160) {
    throw new Error(`Invalid ${field}`);
  }
  // Escape Markdown table delimiters; strip unexpected newlines and control chars.
  return value.trim().replace(/[\r\n\t]+/g, ' ').replace(/[\x00-\x1f\x7f]/g, '').replace(/\|/g, '\\|');
}
function count(value: unknown, field: string): bigint {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new Error(`Invalid ${field}`);
  }
  return BigInt(value);
}
function threshold(value: unknown, field: string): bigint {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid ${field}`);
  }
  return BigInt(value);
}

export function formatVerifiedLowStockTable(payload: unknown): string {
  if (!payload || typeof payload !== 'object' || !('items' in payload)) {
    throw new Error('Missing structured inventory data');
  }
  const items = (payload as { items?: unknown }).items;
  if (!Array.isArray(items) || items.length > 100) throw new Error('Invalid inventory items');
  if (items.length === 0) {
    return 'No products are currently at or below their reorder points (fictional ERP data).';
  }
  const header = '| SKU | Product | On hand | Reserved | Available | Reorder point | Target stock |';
  const rule = '| --- | --- | ---: | ---: | ---: | ---: | ---: |';
  const rows = items.map(row => {
    if (!row || typeof row !== 'object') throw new Error('Invalid inventory row');
    const r = row as Record<string, unknown>;
    const sku = plainText(r.sku, 'sku');
    const name = plainText(r.name, 'name');
    const onHand = count(r.on_hand, 'on_hand');
    const reserved = count(r.reserved, 'reserved');
    const available = count(r.available, 'available');
    const point = threshold(r.reorder_point, 'reorder_point');
    const target = threshold(r.target_stock, 'target_stock');
    if (reserved > onHand || onHand - reserved !== available || available > point) {
      throw new Error('Inventory row violates stock accounting or low-stock policy');
    }
    return `| ${sku} | ${name} | ${onHand} | ${reserved} | ${available} | ${point} | ${target} |`;
  });
  const coverage = items.length === 100 ? '\n\nShowing up to 100 qualifying products; additional products may exist.' : '';
  return `**Verified low-stock inventory** (fictional ERP data)\n\n${header}\n${rule}\n${rows.join('\n')}\n\n**${items.length} product${items.length === 1 ? '' : 's'}** at or below the reorder point.${coverage}`;
}
