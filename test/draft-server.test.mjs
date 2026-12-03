import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const client = new Client({ name: 'draft-test', version: '0.1.0' });
before(async () => {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('./draft-fixture.mjs', import.meta.url))]
  }));
});
after(async () => { await client.close(); });

const good = {
  request_id: 'd6f2ee92-a8af-4df5-9aef-64d4ef6dcc9e',
  supplier_code: 'SUP-ORBIT',
  items: [{ sku: 'FUSE-5A', quantity: 30 }]
};

test('draft MCP tool is discoverable and marked as a write', async () => {
  const { tools } = await client.listTools();
  const draft = tools.find(tool => tool.name === 'create_purchase_order_draft');
  assert.ok(draft);
  assert.equal(draft.annotations.readOnlyHint, false);
  assert.equal(draft.annotations.idempotentHint, true);
});

test('valid request produces a fictional DRAFT without approval', async () => {
  const result = await client.callTool({ name: 'create_purchase_order_draft', arguments: good });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.draft.status, 'DRAFT');
  assert.equal(result.structuredContent.draft.created_by, 'local-demo-operator');
});

test('invalid request is rejected before draft insertion', async () => {
  for (const bad of [
    { ...good, request_id: 'not-a-uuid' },
    { ...good, items: [] },
    { ...good, items: [{ sku: 'FUSE-5A', quantity: -1 }] },
    { ...good, status: 'APPROVED' }
  ]) {
    const result = await client.callTool({
      name: 'create_purchase_order_draft', arguments: bad
    });
    assert.equal(result.isError, true);
  }
});
