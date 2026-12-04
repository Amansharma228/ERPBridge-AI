import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLowStockTableQuestion, formatVerifiedLowStockTable } from '../dist/low-stock-table.js';

const row = (overrides={}) => ({
  sku:'LBL-100X50', name:'100 x 50 mm thermal labels', unit:'roll', supplier_code:'SUP-HARBOR',
  on_hand:'28', reserved:'12', available:'16', reorder_point:20, target_stock:40,
  ...overrides
});

test('routes an explicit low-stock table request only', () => {
  assert.equal(isLowStockTableQuestion('Show all low-stock products with quantities in a Markdown table.'), true);
  assert.equal(isLowStockTableQuestion('Give me a table of products running low.'), true);
  assert.equal(isLowStockTableQuestion('How many units should we reorder?'), false);
  assert.equal(isLowStockTableQuestion('Show all products in a table'), false);
});

test('formats validated MCP data with valid Markdown row boundaries', () => {
  const report = formatVerifiedLowStockTable({items:[row()]});
  assert.match(report, /\| SKU \| Product \| On hand \|/);
  assert.match(report, /\n\| --- \| --- \| ---: \|/);
  assert.match(report, /\n\| LBL-100X50 \| 100 x 50 mm thermal labels \| 28 \| 12 \| 16 \| 20 \| 40 \|/);
  assert.match(report, /\*\*1 product\*\*/);
});

test('escapes pipe characters in names instead of breaking the table', () => {
  const report = formatVerifiedLowStockTable({items:[row({name:'Labels | 100x50'})]});
  assert.ok(report.includes('Labels \\| 100x50'));
});

test('does not invent a table if stock accounting is inconsistent', () => {
  assert.throws(() => formatVerifiedLowStockTable({items:[row({available:'17'})]}), /stock accounting/);
  assert.throws(() => formatVerifiedLowStockTable({items:[row({available:'24',reserved:'4'})]}), /low-stock policy/);
});

test('handles empty results without invented data', () => {
  assert.match(formatVerifiedLowStockTable({items:[]}), /No products/);
});

test('rejects missing structured MCP records', () => {
  assert.throws(() => formatVerifiedLowStockTable({count:4}), /Missing structured/);
});
