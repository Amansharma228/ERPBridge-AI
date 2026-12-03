# ERPBridge AI · Command Center

Premium React dashboard for the **existing** ERPBridge MCP / PostgreSQL / local Ollama application. This is an **independent fictional demo**, not affiliated with HOSHŌ DIGITAL or Microsoft.

## What's new

- Animated dark enterprise dashboard with responsive navigation and real interactive Three.js / React Three Fiber supplier network
- Live inventory and supplier directory, reorder recommendations, current procurement orders, and audit events
- Interactive search, stock filters, product inspector, order detail and audit CSV export
- Local Qwen-based AI Copilot calling four **read-only MCP tools**
- Read-only Express API, with **preview-mode demo data** clearly identified when the API is offline
- Reduced-motion preference and 3D disable switch for slower PCs

**Manager approvals remain in your existing separate `scripts/review-order.mjs` workflow.** The browser cannot approve or create purchase orders. This is deliberate: the project doesn't have browser user authentication yet.

## Requirements

- Windows with Node.js **22.12+** (your previously reported 22.14.0 is supported)
- PostgreSQL 15, with migrations 001–005 already applied
- Existing ignored `.env` containing `DATABASE_URL` using the `erpbridge_reader` account
- Optional Ollama with `qwen3:1.7b` for AI Copilot

All new libraries are free and open-source. No external API key or paid service is required.

## 1. Safely merge with your working repository

1. In VS Code, open your current `ERPBridge-AI` project.
2. Run `git status` and, if needed, commit any uncommitted work before merging.
3. Extract the ZIP and copy the new `dashboard/` folder, `src/dashboard-*.ts` files, `db/migrations/006_dashboard_read.sql`, and `README-DASHBOARD.md` into the corresponding directories.
4. Replace **only** `package.json` and `.gitignore` with the copies from the ZIP. **Do not replace your existing `src/server.ts`, `src/index.ts`, or `.env`**; they're not changed in this update.
5. Your `package-lock.json` will be automatically updated when you install the new backend dependencies.

If using the **complete** project ZIP instead, it contains a copy of your uploaded project plus the new dashboard work. Do not overwrite your local `.env` with anything from an archive.

## 2. Grant your EXISTING read-only role dashboard visibility

Open PowerShell in the project folder:

```powershell
& "C:\Program Files\PostgreSQL\15\bin\psql.exe" -U postgres -h 127.0.0.1 -d erpbridge -v ON_ERROR_STOP=1 -f ".\db\migrations\006_dashboard_read.sql"
```

This grants **SELECT only** on procurement and audit tables to `erpbridge_reader`; no write privileges. The account already has SELECT on the inventory view and suppliers.

## 3. Install dependencies

Open a PowerShell terminal in the project root:

```powershell
npm.cmd install
npm.cmd --prefix dashboard install
```

First installs Express and existing backend modules; second installs React, Vite, Motion, Three.js, Recharts, and Lucide.

## 4. Run the dashboard locally

Use **two separate VS Code terminals**.

**Terminal A — read-only API**

```powershell
npm.cmd run dashboard:api
```

Expected: `ERPBridge read-only dashboard API: http://127.0.0.1:4310`

**Terminal B — React dashboard**

```powershell
npm.cmd run dashboard:web
```

Open **http://127.0.0.1:5173** in your browser.

- Green `LIVE DATABASE` badge = real PostgreSQL response.
- Amber `PREVIEW DATA` badge = API not connected, so seeded fictional examples are shown instead. Use the refresh button after you start the API.
- AI Copilot uses your local Ollama. If AI errors, verify `ollama run qwen3:1.7b` in another terminal, exit with `/bye`, and retry.
- The 3D scene can be disabled from its top-right icon for low-memory devices.

You can test the backend with:

```powershell
npm.cmd test
```

## 5. Build and use the production-mode local preview

```powershell
npm.cmd run dashboard:build
npm.cmd run dashboard:api
```

Then open **http://127.0.0.1:4310**. Express serves `dashboard/dist` when present. This is **local-only**, not a public deployment; the API binds to `127.0.0.1` deliberately.

## Project structure

```text
ERPBridge-AI/
├── src/                      Original MCP, agent and procurement files (unchanged)
│   ├── dashboard-mcp.ts      Read-only MCP entrypoint for web AI
│   ├── dashboard-agent.ts    Ollama + MCP tool-calling bridge
│   └── dashboard-api.ts      Express read-only API, static serving
├── db/migrations/
│   └── 006_dashboard_read.sql  SELECT-only grant to existing reader role
├── dashboard/
│   ├── package.json         React, Motion, Three.js, Recharts, Lucide, Vite
│   ├── vite.config.ts       Proxy /api to local Express
│   └── src/                 App, styles, 3D component, typed demo data
└── README-DASHBOARD.md
```

## Notes on security and performance

- The dashboard API intentionally uses **only `DATABASE_URL`**, a read-only database login. Reviewer/drafter URLs are never used.
- The AI launches `dashboard-mcp.js`, not the draft-enabled MCP entry point. `createServer()` receives **no writer repository**. Allowed tools are also allowlisted.
- No approval or create-order browser endpoint is exposed. Do not deploy this publicly before adding authentication, authorization, throttling, monitoring, security headers, and a full security review.
- The supplier graph is an **abstract topology**, not actual warehouse geography.
- Charts display current data only; they do not invent historical trends or time savings.
- Animations respect `prefers-reduced-motion`. The 3D toggle helps slower computers, including 8 GB RAM laptops.
- Google Fonts are optional; browser fallback fonts work when offline.
- Unlike the existing 12 tests, the new web UI has not been verified in your local Windows environment yet. Run both installs and the builds to validate it.

## Official library documentation

- Vite: https://vite.dev/guide/
- Motion: https://motion.dev/docs/react
- React Three Fiber: https://r3f.docs.pmnd.rs/getting-started/installation
- Recharts: https://recharts.org/
