// Create a new fictional draft for testing approval/rejection.
// Existing try-draft.mjs deliberately reuses a fixed request_id, so this
// helper creates a fresh one and does not modify the original script.
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const mcp = new Client({ name: 'review-demo-draft', version: '0.1.0' });
try {
  await mcp.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/index.js', import.meta.url))]
  }));
  const result = await mcp.callTool({
    name: 'create_purchase_order_draft',
    arguments: {
      request_id: randomUUID(),
      supplier_code: 'SUP-HARBOR',
      items: [
        { sku: 'LBL-100X50', quantity: 24 },
        { sku: 'BOX-420', quantity: 30 }
      ]
    }
  });
  console.log(JSON.stringify(result.structuredContent ?? result.content, null, 2));
  if (result.isError) process.exitCode = 1;
} finally {
  await mcp.close();
}
