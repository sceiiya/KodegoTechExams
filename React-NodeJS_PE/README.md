# Tic-Tac-Toe

Responsive Tic-Tac-Toe app with three modes:

1. **Global Multiplayer** — live matchmaking queue backed by Vercel serverless functions and Postgres
2. **Battle with AI** — Easy, Medium, and Unbeatable Minimax
3. **Compete with a Friend** — local pass-and-play with turn-based theme colors

## Project layout

- `src/` — React + Vite frontend
- `shared/` — win detection, AI, and match/move rules used by the UI, API, and tests
- `api/` — Vercel serverless endpoints
- `tests/` — Vitest coverage for wins, AI, and matchmaking/move logic

## Local development

```bash
pnpm install
pnpm dev
pnpm test
pnpm build
```

The Vite dev server also serves the `/api/*` routes. Online matchmaking needs `DATABASE_URL`.

## Vercel

- Project root: `React-NodeJS_PE`
- Frontend: `/`
- API:
  - `GET /api/health`
  - `POST /api/queue` join the global queue
  - `GET /api/queue?playerId=&token=` poll queue / heartbeat
  - `POST /api/leave` leave the queue
  - `GET /api/match?matchId=&playerId=&token=` poll a match / heartbeat
  - `POST /api/move` play a validated move
  - `POST /api/forfeit` concede a live match

Required environment variable for online play:

```bash
DATABASE_URL=postgres://...
```

On first request the API creates `ttt_queue` and `ttt_matches` with `CREATE TABLE IF NOT EXISTS`. Pairing uses a transaction with `SELECT ... FOR UPDATE SKIP LOCKED`.

If `DATABASE_URL` is missing, online mode shows a fallback message and the AI/local modes keep working.
