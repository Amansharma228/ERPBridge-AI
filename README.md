# ERPBridge AI — Phase 1

A minimal, independent **MCP (Model Context Protocol) inventory server** using Node.js, TypeScript, and PostgreSQL. Uses fictional demo data and **is not affiliated with HOSHŌ DIGITAL or Microsoft**.

## What is included?

- Read-only MCP tools: `get_inventory(sku)`, `find_low_stock(limit?)`, `get_supplier(code)`
- PostgreSQL view that computes stock availability across warehouses
- Input validation, parameterized SQL, and a runtime database role with only read access
- Automated tests using an in-memory SQL fake (do not require PostgreSQL)
- Example migration and seed data for local demonstrations

## Requirements

- Node.js 22.1+ and npm
- PostgreSQL and its `psql`, `createuser`, and `createdb` CLI tools for real database integration
- Optional: MCP Inspector (install through npx)

## Setup on Windows (PowerShell)

Open this extracted directory in VS Code, then open Terminal > New Terminal.

```powershell
node -v
npm -v
npm install
npm test
```

The test suite uses a fake database, so the first `npm test` **does not** require PostgreSQL.

Create a separate read-only database user, for example via your PostgreSQL admin credentials (change the administrator username if necessary):

```powershell
createuser -h 127.0.0.1 -U postgres -P erpbridge_reader
createdb -h 127.0.0.1 -U postgres erpbridge
psql -h 127.0.0.1 -U postgres -d erpbridge -v ON_ERROR_STOP=1 -f db/migrations/001_inventory.sql
psql -h 127.0.0.1 -U postgres -d erpbridge -v ON_ERROR_STOP=1 -f db/seed.sql
Copy-Item .env.example .env
notepad .env
```

Set `DATABASE_URL` in `.env` with the password you assigned to the runtime role. Do not commit `.env`.

```powershell
npm run build
npm start
```

The stdio server waits for an MCP client to connect; this is expected. Stop it with Ctrl+C.

## Tool verification with MCP Inspector

From the project root, after setting up PostgreSQL and `.env`:

```powershell
npx -y @modelcontextprotocol/inspector --cli node dist/index.js --method tools/list
npx -y @modelcontextprotocol/inspector --cli node dist/index.js --method tools/call --tool-name get_inventory --tool-arg sku=BLT-M8-30
npx -y @modelcontextprotocol/inspector --cli node dist/index.js --method tools/call --tool-name find_low_stock
npx -y @modelcontextprotocol/inspector --cli node dist/index.js --method tools/call --tool-name get_supplier --tool-arg code=SUP-ATLAS
```

## Expected test inventory

- `BLT-M8-30`: 175 on hand, 35 reserved, 140 available
- Low-stock SKUs: `FUSE-5A`, `SENS-M12`, `LBL-100X50`, `BOX-420` (in descending shortage order)
- Supplier `SUP-ATLAS`: Atlas Vale Industrial, lead time 5 days

## Directory structure

- `src/index.ts`: MCP server entry point, environment and PostgreSQL pool
- `src/server.ts`: tool registration, validation and response handling
- `src/repository.ts`: database queries
- `db/migrations/001_inventory.sql`: schema, inventory view, and permissions
- `db/seed.sql`: fictional demo records
- `test`: MCP client/server integration tests with a SQL fake

## Phase 1 limitations

This is **not** a real Dynamics 365 Business Central integration, an AI agent, or a purchasing platform. Phase 2 will add a tool-calling AI client after these read-only MCP tools have been tested locally.

Source: Code generated from the earlier Codex scaffold supplied in this chat. This archive was prepared separately because that Codex session could not write to its Windows workspace.
