# StateSync Web (`StateSync Platform`)

**Websites That Resume Themselves — Local-First Cross-Device Operational State Reconstruction Platform**

> **Track:** `SNH-WD-01` · StateSync Web  
> **Core Idea:** Modern web apps only restore *saved database records* and lose working context whenever users switch devices, lose connectivity, switch tabs, crash browsers, or return days later. **StateSync** treats live browser sessions as a **local-first distributed state machine**—reconstructing exact workflow stages, unsaved formulas, selected widgets, screen-independent viewport anchors, half-filled modals, mid-flight server jobs, live RBAC permissions, and dark/light theme across devices and failures.

---

## Complete Coverage of All 8 Operational State Dimensions

| Operational State Dimension | How StateSync Captures & Reconstructs It |
| :--- | :--- |
| **1. UI Position** | Uses **Semantic Viewport Anchoring** (`data-sync-anchor` DOM element ID + normalized `scrollRatio` via `320ms` debouncing) so Laptop → Phone jumps to the exact same component regardless of screen size. |
| **2. Unsaved Work** | Tracks granular field-level widget edits (`title`, `x`, `y`, `type`, `isDirty`, drag-to-swap, inline rename) and **soft tombstones** (`deleted: true`) inside a transactional IndexedDB outbox before any Publish action. |
| **3. Workflow Stage** | Persists and syncs the 4-stage BI workflow (`1: Data Source` → `2: Layout` → `3: KPI Formulas` → `4: Publish`) and completed stage gates. |
| **4. Selected Components** | Syncs active widget selection (`selectedWidgetId`), open/closed inspector drawer state, active inspector tab (`formula`, `style`, `permissions`), and cross-device **Dark/Light Theme** (`uiContext.theme`). |
| **5. Temporary Calculations** | Syncs raw unsaved KPI scratchpad formulas (`SUM(revenue) * 0.85 - refunds`) and temporary filters (`region`, `dateRange`, `minAmount`), recomputing derived previews deterministically client-side to prevent duplicate conflict storms. |
| **6. Navigation State** | Reconstructs the active platform module (**BI Studio** vs. **Incident Review**), `activeRoute` (`/builder`, `/formulas`, `/publish`), sub-tabs (`canvas`, `data`, `alerts`), and breadcrumbs. |
| **7. Permissions & RBAC Drift** | Validates device JWTs against live database roles on reconnect. If an offline `editor` is downgraded to `viewer`, unsaved edits are preserved in **Local Recovery Sandbox Mode** with 1-click JSON export instead of wiped. |
| **8. Partially Completed Actions** | Preserves both unfinished client wizards (`EXPORT_REPORT` Step 2/3 + half-typed form inputs) **and** mid-flight **Resumable Server Export Jobs** (`15% → 45% → 78% → 100%`) that continue executing if the originating device crashes. |

---

## System Architecture: The Two-Plane State Model

StateSync decouples **business-critical domain mutations** from **high-frequency UI micro-state** and runs two distinct application workflows (**BI Studio** and **Incident Review**) on the exact same sync kernel to prove platform generality.

```text
+---------------------------------------------------------------------------------+
|                      CLIENT (React + Zustand + IndexedDB)                       |
|                                                                                 |
|   [BI Studio Module]   [Incident Review Module]   [Ctrl+K]   [Floating Lab]     |
|                                 |                                               |
|                                 v                                               |
|                     [Zustand StateSync Kernel]                                  |
|                     +-----------+-----------+                                   |
|                     |                       |                                   |
|                     v                       v                                   |
|   Plane A: Domain & Pending Actions     Plane B: Ephemeral UI Micro-State       |
|   - Widgets (coords, title, tombstone)  - Semantic scroll (anchorId + ratio)    |
|   - Raw KPI formula & filter inputs     - Active module, route & sub-tabs       |
|   - Incident postmortem drafts/checks   - Selected component & inspector tab    |
|   - Multi-step modals & server jobs     - Synced Light / Dark theme             |
|   - Policy: HLC Causal + 3-Way Merge    - Policy: 320ms Coalesce + HLC LWW      |
|                     |                       |                                   |
|                     v                       v                                   |
|   [IndexedDB: snapshot + outbox + conflicts] <--- [Deterministic Derivation]    |
|                     |                                                           |
|     [WebSocket + HTTP Fallback + 0-Byte BroadcastChannel + sendBeacon Flush]    |
+-----------------------------------------|---------------------------------------+
                                          v
+---------------------------------------------------------------------------------+
|                   BACKEND (FastAPI + Async SQLAlchemy 2.0)                      |
|                                                                                 |
|   [JWT Auth & Live RBAC Gate] -> [Causal HLC + Tombstone Engine] -> [WS Rooms]  |
|                     |                                      |                    |
|                     v                                      v                    |
|   [state_operations: Append-Only Log]      [session_checkpoints + Async Jobs]   |
|   (op_id idempotency + Time-Travel Replay) (O(1) Compacted Recovery Snapshots)  |
+---------------------------------------------------------------------------------+
```

---

## Key Distributed-Systems Guarantees

* **Hybrid Logical Clocks (HLC):** Every mutation carries a fixed-width `<13-digit physical_ms>:<5-digit logical_counter>:<device_id>` stamp. Lexicographical string comparison yields exact total causal ordering across Python, TypeScript, and SQL even with skewed device clocks.
* **Derived-State Isolation (No Duplicate Conflicts):** Only raw user inputs (`calculations.draftFormula`, `calculations.activeFilters`) are synced; evaluated KPI previews and validation errors recompute deterministically via `recomputeDerivedState()`, ensuring one formula collision always produces exactly one conflict prompt.
* **Soft Tombstones & Edit-vs-Delete Guard:** Deleting a widget sets `deleted: true` instead of removing the JSON key. If Device A edits `widgets.w2.title` offline while Device B deletes `w2` online, the server detects the tombstone and surfaces an explicit **Edit-vs-Delete Tombstone Conflict** (Choose *Accept Deletion* or *Restore Widget + Keep Edit*) instead of resurrecting broken ghost cards.
* **Hybrid Auto-Merge + 3-Way Causal Conflict Resolver:** Disjoint offline edits (e.g., Laptop A moves Widget #1 while Tablet B renames Widget #2) auto-merge seamlessly. True concurrent edits to the same domain field halt blind overwrites and launch a **3-Way Visual Diff Modal** (Original Base vs. Local Offline Draft vs. Remote Synced Value).
* **Zero-Network Sibling Tab Sync (`BroadcastChannel`):** Opening multiple tabs in the same browser synchronizes state in `<1 ms` with `0` network bytes and surfaces an **`Instant Tab Sync (0 Bytes)`** toast + live telemetry counter.
* **Crash-Safe Local-First Persistence (`IndexedDB` + `sendBeacon`):** Three transactional object stores (`snapshot_store`, `outbox_ops`, `conflict_queue`) hydrate sessions in milliseconds after hard tab crashes, paired with `pagehide` and `visibilitychange` exit flushes.
* **Resumable Mid-Flight Backend Jobs:** Triggering an export in Step 3 launches a server-side async job (`POST /api/workspaces/{id}/jobs/export`) that streams `JOB_PROGRESS` updates (`15% → 45% → 78% → 100%`) over WebSockets and persists progress to the workspace checkpoint so closing the laptop mid-job resumes smoothly on a phone.
* **Event-Sourced Time-Travel Replay & 7-Day Cold Return:** Scrub chronologically from `seq #0` to `seq #N` with Play/Pause playback to watch state reconstruct from the append-only log, or trigger **7-Day Return** to wipe IndexedDB and cold-hydrate from the backend's `O(1)` compacted checkpoint.
* **Why Hybrid Two-Plane Instead of Pure CRDTs?** Character-level CRDTs silently merge conflicting business formulas into corrupted arithmetic syntax and cannot enforce server-side RBAC revocations. StateSync combines CRDT-style automatic merging on disjoint fields with deterministic 3-way human merging on same-field collisions, live RBAC sandbox protection, and `O(1)` checkpoints.

---

## Production-Grade UX & Polish

* **QR Code Mobile Hand-Off:** Scan a high-contrast SVG QR code (`qrcode.react`) from any phone to reconstruct exact operational context in seconds, with an editable network origin for hotspot/LAN judging demos.
* **Cross-Device Synced Dark Mode:** Toggling Light/Dark mode writes to `uiContext.theme`, switching every connected device live while keeping the QR container pure white for reliable camera scanning.
* **Interactive Studio Canvas:** Linear/Stripe-inspired dot-grid canvas with `Inter` + `JetBrains Mono` typography, `tabular-nums` alignment, razor-thin 2px top sync progress bar, overlapping live device presence avatars, `"Updated by [Device]"` card badges, double-click inline widget renaming, drag-to-swap cards, seeded per-widget charts and 3-row mini-tables, and non-blocking event toasts.
* **User-Friendly Controls & Mobile Parity:** Includes a global **`Ctrl + K` Command Palette**, an interactive **`?` Quick Guide + Live Architecture & Proof** modal (displaying real-time cold-boot ms, bandwidth saved %, state convergence hash, and conflict/RBAC/tab-sync counters), a **Vercel-style floating Sync Lab pill**, and a mobile slide-over Inspector drawer.

---

## Tech Stack

* **Frontend:** React, TypeScript, Vite, Tailwind CSS v4 (`@tailwindcss/vite`), Zustand, `idb` (IndexedDB), `qrcode.react`, `lucide-react`, WebSockets, BroadcastChannel API, Beacon API.
* **Backend:** Python 3.12, FastAPI, Uvicorn, Async SQLAlchemy 2.0, Pydantic v2, PyJWT, native FastAPI WebSockets.
* **Database:** PostgreSQL (`asyncpg` + native `JSONB`) with zero-setup Async SQLite (`aiosqlite`) fallback via SQLAlchemy type variants.

---

## Repository Structure

```text
statesync-web/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI lifecycle, REST API, /history, /jobs/export, WS rooms
│   │   ├── config.py            # Pydantic environment settings
│   │   ├── database.py          # Async SQLAlchemy engine & session factory
│   │   ├── models.py            # Workspace, WorkspaceMember, StateOperation, SessionCheckpoint
│   │   ├── schemas.py           # Strict request/response & conflict Pydantic models
│   │   ├── auth.py              # JWT issuance + live DB RBAC role verification
│   │   ├── hlc.py               # Server Hybrid Logical Clock parser & comparator
│   │   ├── sync_engine.py       # Idempotent delta engine, tombstone guard, conflict detector
│   │   └── ws_manager.py        # Workspace-scoped WebSocket rooms & device presence
│   ├── .env                     # Database URL & JWT secret
│   └── requirements.txt
└── frontend/
    ├── index.html               # Google Fonts (Inter + JetBrains Mono)
    ├── vite.config.ts           # Vite + React + Tailwind v4 + LAN host exposure
    ├── package.json
    └── src/
        ├── index.css            # Tailwind v4, dot-grid canvas, animations, synced Dark Mode
        ├── App.tsx              # Root shell, synced theme hook, Ctrl+K & Guide orchestration
        ├── types/state.ts       # Full OperationalState, ExportJob, IncidentReview & Metrics types
        ├── sync/
        │   ├── device.ts        # Device identity, LAN API discovery, ?device= multi-device mode
        │   ├── hlc.ts           # Client Hybrid Logical Clock generator & causal merge
        │   ├── idb.ts           # IndexedDB persistence (snapshot, outbox, conflict_queue)
        │   ├── patch.ts         # Immutable patcher, deterministic formula derivation, FNV-1a hash
        │   └── transport.ts     # WebSocket backoff, HTTP push, /history, /jobs/export, Beacon
        ├── store/
        │   └── useWorkspaceStore.ts   # Local-first Zustand kernel, metrics, 7-day return & replay
        └── components/
            ├── TopBar.tsx               # 2px sync bar, hash, device avatars, theme, ⌘K, QR & Guide
            ├── WorkflowStepper.tsx      # 2-module platform switcher, 4-stage stepper & Inspector toggle
            ├── ResumeBanner.tsx         # Semantic Resume Narrative, real telemetry & RBAC sandbox bar
            ├── DashboardCanvas.tsx      # Dot-grid canvas, semantic scroll, tombstones, job progress bar
            ├── IncidentReviewModule.tsx # 2nd operational workflow module sharing the StateSync kernel
            ├── InspectorPanel.tsx       # Desktop sidebar / mobile slide-over (Formula, Widget, RBAC)
            ├── PartialActionModal.tsx   # Multi-step resumable Export Wizard & Add Widget modal
            ├── ConflictModal.tsx        # 3-Way Causal & Edit-vs-Delete Tombstone Conflict Resolver
            ├── ChaosInspector.tsx       # Vercel-style floating Sync Lab, Outbox, HLC log & Time-Travel
            ├── QrHandoffModal.tsx       # Scannable QR mobile hand-off modal with LAN origin input
            ├── ToastStack.tsx           # Auto-dismissing distributed & 0-byte tab-sync toasts
            ├── CommandPalette.tsx       # Global Ctrl+K / ⌘K searchable action launcher
            └── QuickGuideModal.tsx      # Interactive ? guide + Live Architecture & Benchmarks proof
```

---

## API & WebSocket Protocol

| Method / Protocol | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check. |
| `POST` | `/api/auth/session` | Issues a device-scoped JWT and returns current live workspace role. |
| `GET` | `/api/workspaces/{id}/resume` | Returns compacted snapshot, field HLC map, live role, active devices, and semantic `resume_summary`. |
| `GET` | `/api/workspaces/{id}/history` | Returns the ordered append-only `state_operations` log (`seq #0..N`) for Time-Travel Replay. |
| `POST` | `/api/workspaces/{id}/jobs/export` | Starts a resumable async server export job (`15% → 45% → 78% → 100%`) persisted to the checkpoint. |
| `POST` | `/api/workspaces/{id}/sync/push` | Batch pushes queued outbox ops (HTTP fallback & `sendBeacon` target); returns per-op `ACK`, `CONFLICT`, `LWW_IGNORED`, or `PERMISSION_DENIED`. |
| `POST` | `/api/workspaces/{id}/admin/role` | Updates a member's live RBAC role (`admin` / `editor` / `viewer`) and broadcasts `ROLE_CHANGED`. |
| `POST` | `/api/workspaces/{id}/reset` | Resets workspace state, operations log, and permissions to a clean demo seed across all devices. |
| `WS` | `/ws/workspaces/{id}?token=...` | Real-time bidirectional channel (`OP_PUSH`, `OP_ACK`, `OPS_BROADCAST`, `JOB_PROGRESS`, `PRESENCE_UPDATE`, `ROLE_CHANGED`, `WORKSPACE_RESET`, `PING`/`PONG`). |

---

## Quick Start (Local Development)

### Prerequisites
* Python 3.12+
* Node.js 18+ & npm
* *(Optional)* PostgreSQL 15+ (defaults cleanly to zero-setup Async SQLite out of the box)

### 1. Start the Backend (`FastAPI`)

```bash
cd backend
python -m venv venv

# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# macOS / Linux:
# source venv/bin/activate

pip install -r requirements.txt
```

Configure `backend/.env`:
```env
# Option A: Zero-setup Async SQLite (instant local run)
DATABASE_URL=sqlite+aiosqlite:///./statesync_local.db

# Option B: Production PostgreSQL (after running CREATE DATABASE statesync;)
# DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/statesync

JWT_SECRET=statesync-hackathon-super-secret-key-2026
JWT_ALGORITHM=HS256
```

Run the server:
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
* Health Check: `http://localhost:8000/health`
* Swagger Docs: `http://localhost:8000/docs`

### 2. Start the Frontend (`React + Vite`)

Open a second terminal:
```bash
cd frontend
npm install
npm run dev
```
* Local App: `http://localhost:5173`
* LAN / Hotspot Multi-Device URL: `http://<your-laptop-ip>:5173` *(automatically connects to `http://<your-laptop-ip>:8000` for real phone/tablet hand-off)*

---

## 7-Point Live Hackathon Demo Script

1. **Crash Recovery & Resumable Server Job:** Switch to **Stage 3 (KPI Formulas)**, open **Export**, advance to **Step 2**, type half an email, and close/reopen the tab (`Ctrl+W` → `Ctrl+Shift+T`) to prove instant IndexedDB recovery. Then advance to **Step 3**, click **Run Resumable Server Job**, and hit **Crash** at `15%`—watch the progress bar resume live through `45% → 78% → 100%` with a downloadable artifact.
2. **QR Hand-Off, Semantic Scroll & Synced Dark Mode:** Scroll down to the Metric Lineage section, click **QR** in the Top Bar (paste your Vite `Network` IP while on your mobile hotspot), and scan on a phone—or click **2nd Device**. Click **Resume Here** to jump to the exact semantic anchor on mobile, then click the **Moon** icon to watch Dark Mode sync live across devices.
3. **0-Byte Tab-Switch Sync (`BroadcastChannel`):** Duplicate `http://localhost:5173` in a second browser tab on the same machine and edit a filter or widget—watch the **`Instant Tab Sync (0 Bytes)`** toast appear immediately.
4. **Offline Split-Brain — Auto-Merge + Single-Modal 3-Way Conflict + Tombstone Guard:**
   * Take Laptop A **Offline** in the floating Sync Lab. Nudge Widget #1 (`→`), select **Laptop Draft (90%)**, and double-click Widget #3 to rename it.
   * On Device B (online), rename Widget #2 (disjoint field), select **Tablet Draft (80%)** (same-field clash), and click the trash icon on Widget #3 (edit-vs-delete clash).
   * Bring Laptop A **Online**: Widget #1 and #2 **auto-merge silently**, the formula triggers **1 clean 3-Way Conflict Modal**, and Widget #3 triggers the **Edit-vs-Delete Tombstone Conflict**. Resolve both and point out the matching green-pulsing `hash:...` in both Top Bars.
5. **Platform Generality (2nd Workflow Module):** Switch the top-left module toggle to **Incident Review**, edit the Root Cause draft, and toggle checklist approvals to show an entirely different app running on the same `StateSync` kernel.
6. **Live RBAC Permission Drift Sandbox:** Put Laptop A **Offline** and edit a widget. On Device B, open Inspector → **RBAC** → **Viewer**. Bring Laptop A **Online** to trigger **Local Recovery Sandbox Mode** with **Export JSON**. Switch back to **Editor**.
7. **Time-Travel Replay, 7-Day Cold Return & Live Architecture Proof:** Click **Replay** in the floating Sync Lab to watch state reconstruct from `seq #0`, click **7-Day** to prove `O(1)` compacted checkpoint hydration after cache wipe, and open **`?` → Architecture & Proof** during Q&A to show real measured latency, bandwidth savings, and conflict/RBAC counters. Between rounds, press **`Ctrl + K`** → **Reset Workspace** for a clean slate.