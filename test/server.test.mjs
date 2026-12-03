import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const client = new Client({ name: 'erpbridge-test', version: '0.1.0' });
before(async () => {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('./fixture.mjs', import.meta.url))],
  }));
});
after(async () => { await client.close(); });

const call = (name, args) => client.callTool({ name, arguments: args });

test('advertises exactly three read-only tools', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), [
    'find_low_stock', 'get_inventory', 'get_supplier',
  ]);
  assert.ok(tools.every(tool => tool.annotations?.readOnlyHint === true));
});

test('returns structured data and normalizes lookup codes', async () => {
  const stock = await call('get_inventory', { sku: 'blt-m8-30' });
  assert.equal(stock.structuredContent?.item.available, '70');
  const low = await call('find_low_stock', {});
  assert.equal(low.structuredContent?.count, 1);
  const supplier = await call('get_supplier', { code: 'sup-atlas' });
  assert.equal(supplier.structuredContent?.supplier.lead_time_days, 5);
});

test('rejects malformed values, out-of-range limits, and extra fields', async () => {
  for (const [name, args] of [
    ['get_inventory', {}],
    ['get_inventory', { sku: 'bad sku' }],
    ['get_supplier', { code: 'SUP-ATLAS', extra: true }],
    ['find_low_stock', { limit: 0 }],
    ['find_low_stock', { limit: 101 }],
    ['find_low_stock', { limit: '25' }],
  ]) {
    const result = await call(name, args);
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /invalid|validation/i);
  }
});

test('reports missing records and hides database exception details', async () => {
  const missing = await call('get_inventory', { sku: 'NO-SUCH-SKU' });
  assert.equal(missing.isError, true);
  assert.match(missing.content[0].text, /Unknown SKU/);

  const unavailable = await call('get_supplier', { code: 'SUP-FAIL' });
  assert.equal(unavailable.isError, true);
  assert.match(unavailable.content[0].text, /database read failed/i);
  assert.doesNotMatch(unavailable.content[0].text, /private diagnostic/);
});
