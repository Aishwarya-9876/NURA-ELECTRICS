# Unreliable Letters

MERN client for the Nurae Mobility take-home: recover a 30-letter secret over an unreliable WebSocket, with optional REST recovery, then pass practice and 10-round submissions.

## Stack

| Layer | Tech |
| --- | --- |
| Frontend | React 18 + Vite, advanced CSS VFX (particles, aurora, letter lattice) |
| Backend | Node.js + Express (MVC) |
| Persistence | MongoDB via Mongoose (optional — falls back to in-memory) |
| Interview API | REST + WebSocket at `https://interview-api.nuraemobility.co.in` |

## Project structure

```
code/
├── README.md
├── backend/                 # Express API + solver (MVC)
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── server.js        # App entry
│       ├── cli.js           # Headless test/submit runner
│       ├── config/          # env + Mongo connection
│       ├── models/          # Run schema
│       ├── controllers/     # HTTP handlers
│       ├── routes/          # /api routes
│       ├── middleware/      # error handler
│       └── services/        # WS client, round solver, orchestration
└── frontend/                # React UI
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── pages/           # Dashboard
        ├── components/      # Letter grid, controls, telemetry
        ├── hooks/           # useSolverRun (SSE + poll)
        ├── services/        # REST client
        └── styles/          # Global VFX CSS
```

## How the solver works

The secret is 30 uppercase letters. The server assigns counters `1…30` to the first 30 pings in a round and replies with letter *N* for ping *N*. The link can drop replies, delay them (out of order), duplicate counters, or disconnect mid-flight.

### Fault handling

| Fault | Strategy |
| --- | --- |
| **Dropped responses** | Track counters that never arrive. Before a missing counter ages out of the 5-step recovery window, wait for late frames, then call `GET /messages`. |
| **Delayed / out of order** | Store letters in a fixed 30-slot buffer keyed by `counter`. Drain the socket between pings; deeper drains every 5 pings and before every recovery. |
| **Duplicates** | Keep only the **first** delivery of each counter. |
| **Disconnects (1011)** | Reconnect the shared WebSocket. Use `pingsSent` vs observed counters to infer whether the in-flight ping was counted; recover gaps still inside the window. |
| **Extra pings** | Never send more than 30 pings once 30 counters are assigned. Stop on `round_full`. |

### Recovery discipline

Recovery only sees the **5 most recent** counters. Once the server has counted ping `N + 5`, letter `N` is gone forever. A recovery call is **wasted** (and fails the round) if the letter already arrived or was still in flight.

So the client:

1. Sends pings one at a time (at most 30).
2. Before sending a ping that would push a missing counter out of the window (`assigned >= N + 5`), waits, then recovers `N` only if still missing.
3. After the 30th ping, drains again and recovers only counters still inside the window.
4. Posts exactly one `POST /round/answer` per round.

### Modes

- **Practice** — `POST /test` → one round (always case 1) → answer → pass/fail + feedback.
- **Submission** — `POST /submit` → 10 rounds unattended; each answer response carries `next_round` until `submission_complete`.

## Setup

### Prerequisites

- Node.js 18+
- MongoDB optional (local or Atlas). Without it, run history stays in memory for the process lifetime.

### 1. Backend

```bash
cd backend
cp .env.example .env
# Edit .env and set TOKEN=... from the test site
npm install
npm run dev
```

Backend listens on `http://localhost:5000`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to the backend.

### Environment (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `TOKEN` | Bearer token from the test site (**do not share / commit**) |
| `BASE_URL` | Interview API base (`https://interview-api.nuraemobility.co.in`) |
| `PORT` | Local API port (default `5000`) |
| `MONGODB_URI` | Optional Mongo connection string |
| `CLIENT_ORIGIN` | CORS origin for the React app |
| `RESPONSE_WAIT_MS` | Short drain after each ping |
| `DELAY_DRAIN_MS` | Deeper drain every 5 pings / after disconnect |
| `FINAL_DRAIN_MS` | Drain after the 30th ping |
| `PRE_RECOVERY_WAIT_MS` | Wait before a recovery call to avoid waste |

## Usage

### UI

1. Confirm **API online** and **Token ready** pills.
2. **Run practice** until case 1 passes reliably.
3. **Submit 10 rounds** for the graded submission (client plays all rounds alone).
4. Watch the letter lattice, live telemetry, and round history.

### CLI (no UI)

```bash
cd backend
npm run solve:test      # one practice round
npm run solve:submit    # full 10-round submission
```

Logs stream to the terminal. Exit code `0` means the run passed.

### Backend HTTP API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Token / process health |
| `POST` | `/api/test` | Start practice solve |
| `POST` | `/api/submit` | Start 10-round submission |
| `GET` | `/api/runs` | Recent runs |
| `GET` | `/api/runs/:id` | Run detail |
| `GET` | `/api/runs/:id/stream` | SSE live events |
| `POST` | `/api/runs/:id/stop` | Abort local solver |

## What to upload on the test site

1. Zip the project **without** `node_modules`, `.env`, or build artifacts.
2. Include this README (run instructions + token via env only).
3. Attach the log from your final `npm run solve:submit` (or UI submission).
4. Type the write-up on the site (paste disabled) covering structure, fault handling, recovery/ping discipline, and what you’d change with more time.

## Suggested write-up outline

1. **Structure** — React dashboard for ops/telemetry; Express MVC with a dedicated `RoundSolver` so the algorithm is testable via CLI and UI.
2. **Faults** — buffer-by-counter, first-wins duplicates, reconnect on 1011, window-aware recovery.
3. **Low waste** — ≤30 pings; recover only when a counter is about to expire and after a pre-recovery drain.
4. **With more time** — adaptive wait based on observed latency, parallel multi-connection experiments only if allowed, richer Mongo analytics, automated case-1 soak tests.

## Security note

Your personal `TOKEN` is recorded against every call. Keep it in `backend/.env`, never in the frontend or git. If it leaks, regenerate it on the test site immediately.

## License

Private interview submission — not for redistribution.
