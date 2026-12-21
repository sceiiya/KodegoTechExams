# Tic-Tac-Toe

Responsive Tic-Tac-Toe app with three modes:

1. **Global Multiplayer** — Supabase matchmaking queue and Realtime match sync
2. **Battle with AI** — Easy, Medium, and Unbeatable Minimax
3. **Compete with a Friend** — local pass-and-play with turn-based theme colors

## Project layout

- `src/` — React + Vite frontend
- `shared/` — win detection, AI, and online match view helpers
- `supabase/schema.sql` — tables, RPCs, RLS, and Realtime publication
- `tests/` — Vitest coverage for wins, AI, and matchmaking/move logic

## Local development

```bash
pnpm install
pnpm dev
pnpm test
pnpm build
```

## Supabase

Apply `supabase/schema.sql` in the Supabase SQL editor, then set:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

The frontend calls these RPCs:

- `join_ttt_queue`
- `leave_ttt_queue`
- `make_ttt_move`
- `forfeit_ttt_match`

It also subscribes to `ttt_queue` and `ttt_matches` with Supabase Realtime `postgres_changes`.

If the Vite env vars are missing, online mode shows a fallback message and the AI/local modes keep working.

## Vercel

- Project root: `React-NodeJS_PE`
- Frontend: `/`
- Required env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
