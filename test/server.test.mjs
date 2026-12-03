
import assert from "node:assert/strict";

import { before, after, test } from "node:test";

import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/client";

import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

// MCP client used for testing
const client = new Client({
  name: "erpbridge-test",
  version: "0.1.0"
});

// Connect before running tests
before(async () => {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,

      args: [
        fileURLToPath(
          new URL("./fixture.mjs", import.meta.url)
        )
      ]
    })
  );
});

// Close connection after tests
after(async () => {
  await client.close();
});

// Helper to execute MCP tools
const call = (name, args) =>
  client.callTool({
    name,
    arguments: args
  });

// ==========================================
// TEST 1: TOOL DISCOVERY
// ==========================================

test("advertises exactly four read-only tools", async () => {
  const { tools } = await client.listTools();

  assert.deepEqual(
    tools.map(tool => tool.name).sort(),
    [
      "find_low_stock",
      "get_inventory",
      "get_supplier",
      "suggest_reorder"
    ]
  );

  assert.ok(
    tools.every(
      tool => tool.annotations?.readOnlyHint === true
    )
  );
});

// ==========================================
// TEST 2: STRUCTURED DATA
// ==========================================

test(
  "returns structured data and normalizes lookup codes",
  async () => {
    const stock = await call(
      "get_inventory",
      { sku: "blt-m8-30" }
    );

    assert.equal(
      stock.structuredContent?.item.available,
      "70"
    );

    const low = await call(
      "find_low_stock",
      {}
    );

    assert.equal(
      low.structuredContent?.count,
      1
    );

    const supplier = await call(
      "get_supplier",
      { code: "sup-atlas" }
    );

    assert.equal(
      supplier.structuredContent?.supplier.lead_time_days,
      5
    );
  }
);

// ==========================================
// TEST 3: INPUT VALIDATION
// ==========================================

test(
  "rejects malformed values, limits, and extra fields",
  async () => {
    for (const [name, args] of [
      ["get_inventory", {}],
      ["get_inventory", { sku: "bad sku" }],

      [
        "get_supplier",
        { code: "SUP-ATLAS", extra: true }
      ],

      ["find_low_stock", { limit: 0 }],
      ["find_low_stock", { limit: 101 }],
      ["find_low_stock", { limit: "25" }],

      // NEW TOOL VALIDATION
      ["suggest_reorder", { limit: 0 }],
      ["suggest_reorder", { limit: 101 }]
    ]) {
      const result = await call(name, args);

      assert.equal(result.isError, true);

      assert.match(
        result.content[0].text,
        /invalid|validation/i
      );
    }
  }
);

// ==========================================
// TEST 4: DATABASE ERROR HANDLING
// ==========================================

test(
  "reports missing records and hides database errors",
  async () => {
    const missing = await call(
      "get_inventory",
      { sku: "NO-SUCH-SKU" }
    );

    assert.equal(missing.isError, true);

    assert.match(
      missing.content[0].text,
      /Unknown SKU/
    );

    const unavailable = await call(
      "get_supplier",
      { code: "SUP-FAIL" }
    );

    assert.equal(unavailable.isError, true);

    assert.match(
      unavailable.content[0].text,
      /database read failed/i
    );

    assert.doesNotMatch(
      unavailable.content[0].text,
      /private diagnostic/
    );
  }
);

// ==========================================
// TEST 5: SUGGEST REORDER (NEW)
// ==========================================

test(
  "calculates suggested reorder quantities",
  async () => {
    const result = await call(
      "suggest_reorder",
      {}
    );

    assert.equal(result.isError, undefined);

    assert.equal(
      result.structuredContent?.count,
      1
    );

    const item =
      result.structuredContent?.items?.[0];

    assert.equal(item.target_stock, 160);

    assert.equal(item.available, "70");

    assert.equal(
      item.suggested_quantity,
      "90"
    );

    assert.match(
      result.structuredContent?.policy,
      /no purchase order created/i
    );
  }
);
