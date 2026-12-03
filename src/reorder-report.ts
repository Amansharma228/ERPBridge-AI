/** Deterministic, read-only replenishment intent and report formatting. */
export function isReorderQuantityQuestion(question: string): boolean {
  const q = question.trim();
  const quantity = /\b(?:how many|how much|quantit(?:y|ies)|units?|amounts?)\b/i.test(q);
  const restock = /\b(?:re-?order(?:ing)?|re-?stock(?:ing)?|replenish(?:ment|ing)?)\b/i.test(q);
  const shouldOrder = /\b(?:should|need to|have to)\b.{0,45}\b(?:order|purchase|buy)\b/i.test(q);
  const explicitRecommendation = /\b(?:suggest|recommend|calculate)\b.{0,65}\b(?:re-?order|re-?stock|replenish)\b/i.test(q) ||
    /\b(?:re-?order|re-?stock|replenishment)\b.{0,30}\b(?:suggestions?|recommendations?|quantit(?:y|ies)|amounts?)\b/i.test(q);
  // A specific-SKU question should go through the regular agent so that a
  // global stock report is not accidentally presented as a single-SKU answer.
  const specificSku = /\b(?:SKU\s*:?\s*)?[A-Z0-9]{2,}(?:-[A-Z0-9]+)+\b/i.test(q);
  return !specificSku && ((quantity && (restock || shouldOrder)) || explicitRecommendation);
}

export function formatVerifiedReorderReport(payload: unknown): string {
  if (!payload || typeof payload !== 'object' || !('items' in payload)) {
    throw new Error('Missing structured reorder data');
  }
  const items = (payload as { items?: unknown }).items;
  if (!Array.isArray(items)) throw new Error('Invalid reorder items');
  if (items.length === 0) {
    return 'No products are currently at or below their reorder points. Suggested total: 0 units. No purchase order was created.';
  }

  let total = 0n;
  const lines: string[] = [];
  for (const row of items) {
    if (!row || typeof row !== 'object') throw new Error('Invalid reorder row');
    const r = row as Record<string, unknown>;
    if (typeof r.sku !== 'string' || typeof r.name !== 'string' ||
        typeof r.available !== 'string' || !/^\d+$/.test(r.available) ||
        typeof r.suggested_quantity !== 'string' || !/^\d+$/.test(r.suggested_quantity) ||
        typeof r.reorder_point !== 'number' || !Number.isSafeInteger(r.reorder_point) ||
        typeof r.target_stock !== 'number' || !Number.isSafeInteger(r.target_stock)) {
      throw new Error('Reorder row has invalid fields');
    }
    const available = BigInt(r.available);
    const threshold = BigInt(r.reorder_point);
    const target = BigInt(r.target_stock);
    const suggested = BigInt(r.suggested_quantity);
    if (available > threshold || suggested !== (target > available ? target - available : 0n)) {
      throw new Error('Reorder quantity did not match the business policy');
    }
    total += suggested;
    lines.push(`${lines.length + 1}. ${r.name} (${r.sku}) — ${suggested} units (available ${available}; target ${target})`);
  }
  const coverage = items.length === 100 ? '\nNote: Showing up to 100 qualifying products; additional products may exist.' : '';
  return `Verified reorder recommendations (fictional ERP data):\n\n${lines.join('\n')}\n\nTotal suggested: ${total} units.\nPolicy: reorder at or below the threshold, replenishing up to target stock.\nSuggestions only; no purchase order was created.${coverage}`;
}
