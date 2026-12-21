# Tic-Tac-Toe

A responsive Tic-Tac-Toe game with a Sceiiya Arcade homepage and three modes: Global Multiplayer with a live matchmaking queue backed by Supabase Realtime, Battle with AI, and local pass-and-play with a friend.

**Live demo:** https://sceiiya-tic-tac-toe.vercel.app/

## Game Modes

### Global Multiplayer
- Players join a live matchmaking queue and are paired automatically
- Moves and the final match result are synced to both players in real time through Supabase Realtime `postgres_changes` subscriptions on `ttt_queue` and `ttt_matches`
- Server-side validation of moves and results through Postgres RPC functions
- Leaving or disconnecting during a match ends it by forfeit, and players can re-queue with **Play Again / Re-queue**

### Battle with AI
- Difficulty levels: **Easy**, **Medium**, and **Unbeatable Minimax**
- Choose to play as X or O
- The AI varies its openings, looks for wins, blocks, and forks, and pauses briefly before each move

### Compete with a Friend
- Local pass-and-play on one device
- The turn indicator and the UI accent color switch with each turn to show whose move it is
- Session scoreboard for X wins, O wins, and draws

## Tech Stack

- React 18 + Vite
- Supabase (Postgres + Realtime) via `@supabase/supabase-js`
- Plain CSS with a stacked mobile layout and a desktop three-column board layout
- Vitest for unit tests, ESLint for linting
- Deployed on Vercel (project root `React-NodeJS_PE`, SPA rewrites via `vercel.json`)

## Environment Variables

| Variable | Description |
|----------|-------------|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon / publishable key |

Copy `.env.example` to `.env` and fill in the values. If they are missing, online mode shows a fallback message while the AI and local modes keep working.

## Supabase Setup

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL editor. It creates the `ttt_queue` and `ttt_matches` tables, the RPC functions, row-level security policies, and the Realtime publication.
3. Set the environment variables above locally and in the Vercel project settings.

The frontend calls these RPCs:

- `join_ttt_queue`
- `leave_ttt_queue`
- `make_ttt_move`
- `forfeit_ttt_match`

## Local Development

```bash
git clone https://github.com/sceiiya/KodegoTechExams.git
cd KodegoTechExams/React-NodeJS_PE
git checkout prime

pnpm install
cp .env.example .env   # add your Supabase values
pnpm dev
```

## Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `pnpm dev` | `vite` | Start the development server |
| `pnpm build` | `vite build` | Build to `dist/` |
| `pnpm preview` | `vite preview` | Preview the production build |
| `pnpm test` | `vitest run` | Run unit tests |
| `pnpm lint` | `eslint src shared tests ...` | Run ESLint |

## Project Layout

```
React-NodeJS_PE/
├── src/            # React + Vite frontend (components, Supabase client, online helpers)
├── shared/         # Win detection, AI, and online match view helpers
├── supabase/       # schema.sql: tables, RPCs, RLS, Realtime publication
├── tests/          # Vitest tests for wins, AI, and matchmaking/move logic
├── .env.example
└── vercel.json
```
