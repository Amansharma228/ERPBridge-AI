import assert from 'node:assert/strict';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createRepository } from '../dist/repository.js';
import { createServer } from '../dist/server.js';

const item = {
  sku: 'BLT-M8-30', name: 'Hex bolt', unit: 'each', supplier_code: 'SUP-ATLAS',
  reorder_point: 80, on_hand: '120', reserved: '50', available: '70',
};

const database = {
  async query(sql, values) {
    assert.match(sql, /\$1/);
    assert.equal(values.length, 1);
    if (sql.includes('LIMIT')) {
      assert.equal(values[0], 25);
      return { rows: [item] };
    }
    if (sql.includes('erpbridge.suppliers')) {
      if (values[0] === 'SUP-FAIL') throw new Error('private diagnostic');
      assert.equal(values[0], 'SUP-ATLAS');
      return { rows: [{
        code: 'SUP-ATLAS', name: 'Atlas Vale Industrial',
        email: 'orders@atlas-vale.example', city: 'Pune', lead_time_days: 5,
      }] };
    }
    if (values[0] === 'BLT-M8-30') return { rows: [item] };
    assert.equal(values[0], 'NO-SUCH-SKU');
    return { rows: [] };
  },
};

await serveStdio(() => createServer(createRepository(database)));
