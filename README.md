<div align="center">

# ERPBridge AI


## 🎥 Live Project Demonstration

[▶ Watch ERPBridge AI — Full Project Demo](https://youtu.be/IDxyWM280w8)

This demonstration showcases:
- Real-time inventory monitoring
- MCP-powered AI Copilot using Ollama and Qwen
- Supplier intelligence and verified reorder recommendations
- Interactive 3D supply network
- Procurement workflows and audit logging

**Note:** The demonstration uses fictional ERP data.


### Inventory intelligence, assisted procurement, and traceable decisions — in one local command center.

**React · TypeScript · Node.js · Model Context Protocol · PostgreSQL · Ollama · Three.js**

An independent, end-to-end **ERP-inspired proof of concept** combining a read-only MCP tool server, a locally hosted AI assistant, inventory-based reorder recommendations, a restricted purchasing workflow, and an interactive operations dashboard.

**[Explore the features](#features)** · **[Architecture](#architecture)** · **[Run locally](#getting-started)** · **[Security model](#security-and-trust-boundaries)**

</div>

![ERPBridge AI command center showing live inventory signals and reorder KPIs](docs/screenshots/command-center.webp)

> [!IMPORTANT]
> **Independent fictional demo.** ERPBridge AI is not affiliated with Microsoft, Dynamics 365, or HOSHŌ DIGITAL. It does **not** currently connect to Microsoft Dynamics 365 Business Central or Dataverse. All sample companies, suppliers, products, and purchase orders are fictional. This is a **local proof of concept**, not a publicly deployed or production-authorized purchasing system.

## The problem

Inventory decisions often require switching between stock records, supplier information, replenishment rules, and approval logs. ERPBridge AI demonstrates how a narrowly scoped AI assistant can help operators ask questions in natural language **without being trusted to invent inventory facts or authorize purchases**.

**Example:** Ask *“How many units should we reorder?”* The system calls a verified MCP inventory tool and applies a deterministic policy, rather than asking a language model to guess the quantities.

## Features

| Area | What it demonstrates |
| --- | --- |
| **MCP tools** | Four read-only tools: `get_inventory`, `find_low_stock`, `get_supplier`, and `suggest_reorder` |
| **Local AI Copilot** | Ollama / Qwen 3 (1.7B) interprets inventory questions; backend restricts accessible MCP tools |
| **Verified business logic** | Reorder threshold and target-stock calculations come from database-backed tools |
| **Operations dashboard** | Inventory KPIs, stock signals, procurement history, searchable data, and CSV audit export |
| **3D supplier network** | Interactive, conceptual supplier relationships rendered using React Three Fiber and Three.js |
| **Purchase-order drafts** | Optional local MCP draft creation with a dedicated write role and idempotent request IDs |
| **Manager review** | Separate local CLI calls a role-restricted PostgreSQL function to approve/reject drafts |
| **Audit history** | Database records draft creation and review decisions; browser presents a read-only history |
| **Frontend performance** | AI Copilot and the 3D scene are loaded as separate JavaScript chunks on demand |

### Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/supply-network.webp" alt="Interactive conceptual 3D supplier network" width="100%" /></td>
    <td width="50%"><img src="docs/screenshots/ai-copilot.webp" alt="AI Copilot user interface" width="100%" /></td>
  </tr>
  <tr>
    <td align="center"><em>Supply network</em></td>
    <td align="center"><em>AI Copilot</em></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/audit-trail.webp" alt="Read-only purchase-order audit trail" width="100%" /></td>
  </tr>
  <tr><td colspan="2" align="center"><em>Procurement audit trail</em></td></tr>
</table>

*Screenshots are from a local demo with fictional data; subsequent animation and loading-state improvements may not appear in every image.*

## Architecture

```mermaid
flowchart TB
    Browser["React / Vite dashboard<br/>127.0.0.1:5173"] -->|"/api requests"| API["Express dashboard API<br/>127.0.0.1:4310"]
    API -->|"read-only SQL"| DB[("PostgreSQL<br/>erpbridge schema")]
    API --> Agent["Server-side AI orchestration"]
    Agent <--> Ollama["Local Ollama<br/>Qwen3:1.7b"]
    Agent -->|"MCP over stdio<br/>allowlisted tools"| ReadMCP["Read-only MCP server"]
    ReadMCP -->|"reader role"| DB
    DraftCLI["Optional draft demo script"] --> DraftMCP["Draft-enabled MCP server"]
    DraftMCP -->|"dedicated drafter role"| DB
    ReviewCLI["Separate manager-review CLI"] -->|"restricted review function"| DB
```

### Business rules

- **Available stock** = on-hand stock − reserved stock (aggregated across warehouses).
- A product needs attention when **available stock ≤ reorder point**. Equality counts.
- **Suggested replenishment** = `max(0, target_stock − available_stock)` for qualifying products.
- The local seed data produces **104 suggested units across four SKUs**: `FUSE-5A` (30), `SENS-M12` (20), `LBL-100X50` (24), and `BOX-420` (30).
- Recommendations **do not automatically create or approve orders**.

## Technology stack

| Layer | Technologies |
| --- | --- |
| UI | React 19, TypeScript, Vite 7, Motion, Recharts, Lucide |
| 3D | Three.js, React Three Fiber |
| API | Node.js 22+, Express 5 |
| AI | Local Ollama, `qwen3:1.7b` |
| Tool protocol | Official MCP server/client SDK, stdio transport, Zod validation |
| Storage | PostgreSQL 15+, `pg` with parameterized SQL |
| Testing | Node.js built-in test runner; mock database fixtures for automated tests |

## Getting started

### Requirements

- **Node.js 22.12+** and npm
- **PostgreSQL 15+** with an `erpbridge` database and an `erpbridge_reader` login
- **Ollama** with `qwen3:1.7b` for AI Copilot functionality (optional for viewing the dashboard)
- Windows PowerShell commands are shown below; the Node.js application is not inherently Windows-only

### 1. Install dependencies

```powershell
# In the repository root
npm.cmd install
npm.cmd --prefix dashboard install
```

### 2. Configure the database

This project uses PostgreSQL SQL migrations, **not an automatic migration runner**. Database roles and their credentials must be provisioned by the local PostgreSQL administrator.

For a **new read-only dashboard demo**, create the `erpbridge` database and `erpbridge_reader` login first. Then apply the files in this order (once each):

1. `db/migrations/001_inventory.sql`
2. `db/seed.sql` — fictional supplier/product/warehouse records
3. `db/migrations/002_reorder_policy.sql`
4. `db/migrations/003_procurement.sql`
5. `db/migrations/006_dashboard_read.sql`

Migrations **004** and **005** configure additional draft and manager-review restrictions; they require the separate `erpbridge_drafter` and `erpbridge_reviewer` roles, respectively. See [Optional local procurement demonstration](#optional-local-procurement-demonstration) before enabling them. **Do not rerun non-idempotent migrations against an existing initialized database.**

For an already initialized Phase 3 database, apply only the dashboard SELECT grant **if not already applied**:

```powershell
& "C:\Program Files\PostgreSQL\15\bin\psql.exe" -U postgres -h 127.0.0.1 -d erpbridge -v ON_ERROR_STOP=1 -f ".\db\migrations\006_dashboard_read.sql"
```

Create your local `.env` from `.env.example`, and replace the placeholder password with the **reader** role's password:

```powershell
Copy-Item .env.example .env
notepad .env
```

```dotenv
# Example only. Never commit the real .env.
DATABASE_URL=postgresql://erpbridge_reader:REPLACE_ME@127.0.0.1:5432/erpbridge
```

### 3. Run the API and React dashboard

In **Terminal 1**:

```powershell
npm.cmd run dashboard:api
```

In **Terminal 2**:

```powershell
npm.cmd run dashboard:web
```

Open **http://127.0.0.1:5173**. The backend listens on **http://127.0.0.1:4310**.

- **LIVE DATABASE** indicates the dashboard received live read-only data.
- **PREVIEW DATA** indicates explicitly labeled fictional fallback data; it is not proof of a database connection.
- The AI Copilot additionally requires the local Ollama service and the `qwen3:1.7b` model.
- The 3D visualization can be disabled if GPU or memory resources are limited.

The API also provides `GET /api/health` for a simple database-connection check.

### 4. Build and run tests

```powershell
npm.cmd run build
npm.cmd run dashboard:build
npm.cmd test
node --test test/reorder-report.test.mjs
node --test test/low-stock-table.test.mjs
```

In the latest documented local run, **21 automated tests passed** (12 MCP/procurement tests, 3 reorder-report tests, and 6 table-formatting tests). Tests use fixtures/mocks; passing them does **not** replace real PostgreSQL permission and browser integration testing.

The React production build may warn about chunks larger than 500 KB. This is a **performance warning**, not a failed build.

### Optional local procurement demonstration

The browser and AI Copilot intentionally **cannot create, approve, reject, or submit purchase orders**.

There are separate, locally operated flows:

- **Draft creation:** when explicitly enabled via `ENABLE_DRAFT_WRITES=true` and a dedicated `DRAFTER_DATABASE_URL`, the main MCP server exposes `create_purchase_order_draft`. The draft repository validates suppliers and product lines, uses a request UUID for safe retries, and stores a `DRAFT` with an audit event. The required drafter role grants and migration 004 must be configured beforehand.
- **Manager review:** the `scripts/review-order.mjs` CLI uses a dedicated `REVIEWER_DATABASE_URL` to invoke `erpbridge.review_purchase_order`, installed by migration 005. It accepts `approve` or `reject` (rejection requires a reason), permits only `DRAFT` transitions, and records the decision in the same database transaction.

```powershell
# Examples after the separate roles, permissions, and .env values are configured
npm.cmd run build
node scripts/try-draft.mjs
node scripts/review-order.mjs 1 approve
```

`1` is only an illustrative order ID; use the ID of an **unreviewed** draft. These operations are **fictional local demonstrations** and do not transmit purchase orders to suppliers. Never give write or reviewer credentials to the browser or AI Copilot.

## Project layout

```text
ERPBridge-AI/
├── dashboard/
│   ├── src/App.tsx                      # App shell and navigation
│   ├── src/components/AssistantPage.tsx # Lazy-loaded AI chat
│   ├── src/components/DeferredSupplyNetwork.tsx
│   └── src/components/SupplyNetwork.tsx # Interactive 3D scene
├── src/
│   ├── server.ts                        # MCP tools and validation
│   ├── repository.ts                    # Inventory queries
│   ├── draft-repository.ts              # Optional transaction-based drafts
│   ├── dashboard-api.ts                 # Local Express API
│   ├── dashboard-agent.ts               # Ollama and read-only tool routing
│   ├── dashboard-mcp.ts                 # Read-only MCP entrypoint
│   ├── reorder-report.ts                # Verified reorder formatting
│   └── low-stock-table.ts              # Verified Markdown table formatting
├── db/
│   ├── migrations/                      # Versioned SQL changes (001–006)
│   └── seed.sql                         # Fictional demo data
├── scripts/                              # Local draft / reviewer CLI tools
├── test/                                 # Node test suites and fixtures
├── docs/screenshots/                     # Local dashboard screenshots
└── README.md
```

## Security and trust boundaries

**Current safeguards**

- Dashboard API binds to **`127.0.0.1`** and reads PostgreSQL using the dedicated **reader** role.
- Dashboard AI uses a **separate read-only MCP entrypoint** and an explicit four-tool allowlist.
- Inputs are validated with Zod; database queries are parameterized; database errors are not returned with internal credentials.
- Optional draft creation uses a **separate drafter role** and a unique request ID; manager review uses a **separate reviewer role** and a restricted database function.
- `.env` and generated/dependency directories are excluded from Git. `.env.example` uses placeholder credentials.

**Not implemented / important limitations**

- No authenticated multi-user web sessions or complete web authorization system.
- No production-grade request throttling, secret management, monitoring, or independent penetration test.
- The local review role represents a **database login**, not a verified human manager.
- Audit records are useful for traceability, but **not a tamper-proof ledger**.
- This is **not a live Business Central / Dataverse connector**, a hosted SaaS product, or a supplier-order submission system.

**Do not publicly expose the local API, MCP processes, PostgreSQL, or reviewer/drafter credentials without a dedicated security redesign.**

## Design and engineering choices

1. **Constrain the model:** business-critical quantities are validated against structured MCP tool output, with deterministic paths for reorder totals and low-stock tables.
2. **Separate authority:** the read-only AI is not given permission to generate purchasing mutations; drafts and approvals remain separate.
3. **Keep it local and inexpensive:** Ollama runs locally; no paid AI API is required.
4. **Support limited hardware:** lazy-load the heavier 3D and chat modules; honor reduced-motion settings and provide a 3D disable option.
5. **Prioritize reviewability:** keep SQL migrations, automated tests, and a chronological procurement trail in the repository.

## Status and next steps

- [x] PostgreSQL-backed inventory and supplier MCP tools
- [x] Ollama-powered local AI Copilot
- [x] Verified reorder recommendations and formatted low-stock tables
- [x] Fictional purchase-order drafts and local reviewer workflow
- [x] 3D dashboard, audit view, and lazy-loaded UI modules
- [ ] Automated browser end-to-end tests and CI
- [ ] Production authentication and authorization
- [ ] Real ERP / Microsoft Business Central or Dataverse integration
- [ ] Public deployment and security hardening

---

**Built as an independent engineering portfolio project by [@Amansharma228](https://github.com/Amansharma228).**
