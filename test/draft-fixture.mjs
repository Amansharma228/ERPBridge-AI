import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from '../dist/server.js';

const repository = {
  async getInventory() { return undefined; },
  async findLowStock() { return []; },
  async getSupplier() { return undefined; }
};
const drafter = {
  async createDraft(input, actor) {
    return {
      order_id: '42', status: 'DRAFT', supplier_code: input.supplier_code,
      created_by: actor, items: input.items, already_existed: false,
      notice: 'Fictional ERP draft only. No supplier order was sent.'
    };
  }
};
await serveStdio(() => createServer(repository, drafter));
