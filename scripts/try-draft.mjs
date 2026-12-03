import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fileURLToPath } from 'node:url';

// Deliberately stable for testing idempotent retries: running again should
// return the same order ID with already_existed=true.
const request_id = 'd6f2ee92-a8af-4df5-9aef-64d4ef6dcc9e';
const client = new Client({ name: 'erpbridge-draft-smoke', version: '0.1.0' });
try {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/index.js', import.meta.url))]
  }));
  const result = await client.callTool({
    name: 'create_purchase_order_draft',
    arguments: {
      request_id,
      supplier_code: 'SUP-ORBIT',
      items: [
        { sku: 'FUSE-5A', quantity: 30 },
        { sku: 'SENS-M12', quantity: 20 }
      ]
    }
  });
  console.log(JSON.stringify(result.structuredContent ?? result.content, null, 2));
  if (result.isError) process.exitCode = 1;
} finally {
  await client.close();
}
