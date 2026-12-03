
import assert from "node:assert/strict";

import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { createRepository } from "../dist/repository.js";

import { createServer } from "../dist/server.js";

// Mock inventory item
const item = {
  sku: "BLT-M8-30",
  name: "Hex bolt",
  unit: "each",
  supplier_code: "SUP-ATLAS",

  reorder_point: 80,

  // NEW FIELD
  target_stock: 160,

  on_hand: "120",
  reserved: "50",
  available: "70"
};

// Mock database
const database = {
  async query(sql, values) {
    // Ensure SQL uses a parameter
    assert.match(sql, /\$1/);
    assert.equal(values.length, 1);

    // Mock low-stock query
    if (sql.includes("LIMIT")) {
      assert.equal(values[0], 25);

      return {
        rows: [item]
      };
    }

    // Mock supplier query
    if (sql.includes("erpbridge.suppliers")) {
      if (values[0] === "SUP-FAIL") {
        throw new Error("private diagnostic");
      }

      assert.equal(values[0], "SUP-ATLAS");

      return {
        rows: [
          {
            code: "SUP-ATLAS",
            name: "Atlas Vale Industrial",
            email: "orders@atlas-vale.example",
            city: "Pune",
            lead_time_days: 5
          }
        ]
      };
    }

    // Mock product lookup
    if (values[0] === "BLT-M8-30") {
      return {
        rows: [item]
      };
    }

    assert.equal(values[0], "NO-SUCH-SKU");

    return {
      rows: []
    };
  }
};

// Start MCP server with mock database
await serveStdio(() =>
  createServer(createRepository(database))
);
