import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import Board from './components/Board';
import Scoreboard from './components/Scoreboard';
import { chooseAiMove, getAiThinkDelay } from '../shared/ai.js';
import { applyMove, createEmptyBoard, evaluateBoard, opponentMark } from '../shared/gameLogic.js';
import { createPlayerId, FALLBACK_SYNC_MS, viewFromSupabaseMatch } from '../shared/onlineMatch.js';
import { supabaseConfigured } from './lib/supabaseClient';
import {
  fetchMatchRow,
  fetchQueueRow,
  forfeitOnlineMatch,
  joinQueue,
  leaveQueue,
  playOnlineMove,
  subscribeToMatch,
  subscribeToQueue,
} from './lib/online.js';

const SCORE_KEY = 'ttt-scores-v2';

const emptyScores = () => ({
  local: { x: 0, o: 0, draws: 0 },
  ai: { you: 0, ai: 0, draws: 0 },
  online: { you: 0, opponent: 0, draws: 0 },
});

function loadScores() {
  try {
    return { ...emptyScores(), ...JSON.parse(sessionStorage.getItem(SCORE_KEY) || '{}') };
  } catch {
    return emptyScores();
  }
}

function saveScores(scores) {
  sessionStorage.setItem(SCORE_KEY, JSON.stringify(scores));
}

const SITE_URL = 'https://sceiiya-tic-tac-toe.vercel.app/';

const MODE_LABELS = {
  home: null,
  menu: 'Choose a mode',
  local: 'Compete with a Friend',
  ai: 'Battle with AI',
  online: 'Global Multiplayer',
};

const PAGE_SEO = {
  home: {
    title: 'Tic-Tac-Toe · Sceiiya Arcade',
    description: 'Play Tic-Tac-Toe on Sceiiya Arcade. Challenge friends locally, face an unbeatable Minimax AI, or join live global multiplayer.',
  },
  menu: {
    title: 'Choose a Mode · Tic-Tac-Toe · Sceiiya Arcade',
    description: 'Pick Global Multiplayer, Battle with AI, or Compete with a Friend and start a Tic-Tac-Toe match.',
  },
  online: {
    title: 'Global Multiplayer · Tic-Tac-Toe · Sceiiya Arcade',
    description: 'Join the live Tic-Tac-Toe matchmaking queue and play a real-time global multiplayer match.',
  },
  ai: {
    title: 'Battle with AI · Tic-Tac-Toe · Sceiiya Arcade',
    description: 'Play Tic-Tac-Toe against Easy, Medium, or Unbeatable Minimax AI on Sceiiya Arcade.',
  },
  local: {
    title: 'Compete with a Friend · Tic-Tac-Toe · Sceiiya Arcade',
    description: 'Play local pass-and-play Tic-Tac-Toe with turn colors on one device.',
  },
};

function setMetaTag(selector, attributes) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement('meta');
    document.head.appendChild(element);
  }
  Object.entries(attributes).forEach(([key, value]) => {
    element.setAttribute(key, value);
  });
}

function applyPageSeo(mode) {
  const seo = PAGE_SEO[mode] || PAGE_SEO.home;
  document.title = seo.title;
  setMetaTag('meta[name="description"]', { name: 'description', content: seo.description });
  setMetaTag('meta[property="og:title"]', { property: 'og:title', content: seo.title });
  setMetaTag('meta[property="og:description"]', { property: 'og:description', content: seo.description });
  setMetaTag('meta[property="og:url"]', { property: 'og:url', content: SITE_URL });
  setMetaTag('meta[name="twitter:title"]', { name: 'twitter:title', content: seo.title });
  setMetaTag('meta[name="twitter:description"]', { name: 'twitter:description', content: seo.description });
}

const App = () => {
  const [mode, setMode] = useState('home');
  const [scores, setScores] = useState(loadScores);

  const updateScores = (updater) => {
    setScores((current) => {
      const next = updater(current);
      saveScores(next);
      return next;
    });
  };

  const goHome = () => setMode('home');

  useEffect(() => {
    applyPageSeo(mode);
  }, [mode]);

  return (
    <div className={`app-shell mode-${mode}`}>
      <div className="app-card">
        <header className="app-header">
          <button type="button" className="brand-home" onClick={goHome} aria-label="Go to homepage">
            <img className="header-logo" src="/favicon.svg" alt="" />
            <span className="brand-copy">
              <span className="eyebrow">Sceiiya Arcade</span>
              {mode === 'home' ? (
                <span className="brand-title">
                  <span className="title-brand">Sceiiya Arcade</span>
                  <span className="title-sep" aria-hidden="true"> · </span>
                  <span className="title-game">Tic-Tac-Toe</span>
                </span>
              ) : (
                <h1 className="brand-title">
                  <span className="title-brand">Sceiiya Arcade</span>
                  <span className="title-sep" aria-hidden="true"> · </span>
                  <span className="title-game">Tic-Tac-Toe</span>
                </h1>
              )}
              <span className="subtitle">Play online, challenge the AI, or pass the device to a friend.</span>
            </span>
          </button>
          <div className="header-actions">
            {mode !== 'home' ? (
              <button type="button" className="text-button home-link" onClick={goHome}>
                Home
              </button>
            ) : null}
            {MODE_LABELS[mode] ? (
              <span className="header-mode-pill">{MODE_LABELS[mode]}</span>
            ) : null}
          </div>
        </header>

        <main className="app-main">
          {mode === 'home' ? (
            <HomeLanding onStart={() => setMode('menu')} onSelect={setMode} />
          ) : null}

          {mode === 'menu' ? (
            <ModeMenu onSelect={setMode} />
          ) : null}

          {mode === 'local' ? (
            <LocalGame
              scores={scores.local}
              onScore={updateScores}
              onBack={() => setMode('menu')}
            />
          ) : null}

          {mode === 'ai' ? (
            <AiGame
              scores={scores.ai}
              onScore={updateScores}
              onBack={() => setMode('menu')}
            />
          ) : null}

          {mode === 'online' ? (
            <OnlineGame
              scores={scores.online}
              onScore={updateScores}
              onBack={() => setMode('menu')}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
};

function HomeLanding({ onStart, onSelect }) {
  return (
    <section className="home-landing" aria-label="Tic-Tac-Toe homepage">
      <div className="home-hero">
        <img className="home-logo" src="/favicon.svg" alt="Sceiiya Arcade Tic-Tac-Toe logo" />
        <p className="eyebrow">Sceiiya Arcade</p>
        <h1>Tic-Tac-Toe, ready when you are.</h1>
        <p className="home-lead">
          Jump into a live global match, challenge a tactical Minimax AI, or pass the device for a local duel.
        </p>
        <button type="button" className="primary-button home-cta" onClick={onStart}>
          Start Playing
        </button>
      </div>

      <ul className="home-features">
        <li>
          <strong>Global Multiplayer</strong>
          <span>Live matchmaking and real-time turns.</span>
        </li>
        <li>
          <strong>Unbeatable Minimax AI</strong>
          <span>Easy, Medium, or a perfect opponent.</span>
        </li>
        <li>
          <strong>Local Pass-and-Play</strong>
          <span>Share one device with turn colors.</span>
        </li>
      </ul>

      <div className="home-quick" aria-label="Quick launch modes">
        <button type="button" className="mode-button online" onClick={() => onSelect('online')}>
          <span>Global Multiplayer</span>
          <small>Join the live matchmaking queue</small>
        </button>
        <button type="button" className="mode-button ai" onClick={() => onSelect('ai')}>
          <span>Battle with AI</span>
          <small>Easy, Medium, or Unbeatable</small>
        </button>
        <button type="button" className="mode-button local" onClick={() => onSelect('local')}>
          <span>Compete with a Friend</span>
          <small>Local pass-and-play with turn colors</small>
        </button>
      </div>
    </section>
  );
}

function ModeMenu({ onSelect }) {
  return (
    <section className="mode-picker" aria-label="Game modes">
      <button type="button" className="mode-button online" onClick={() => onSelect('online')}>
        <span>Global Multiplayer</span>
        <small>Join the live matchmaking queue</small>
      </button>
      <button type="button" className="mode-button ai" onClick={() => onSelect('ai')}>
        <span>Battle with AI</span>
        <small>Easy, Medium, or Unbeatable</small>
      </button>
      <button type="button" className="mode-button local" onClick={() => onSelect('local')}>
        <span>Compete with a Friend</span>
        <small>Local pass-and-play with turn colors</small>
      </button>
    </section>
  );
}

function GameLayout({ left, center, right }) {
  return (
    <div className="game-layout">
      <aside className="side-panel side-panel-left" aria-label="Match setup and players">
        {left}
      </aside>
      <div className="hero-panel">{center}</div>
      <aside className="side-panel side-panel-right" aria-label="Scoreboard and actions">
        {right}
      </aside>
    </div>
  );
}

function PanelToolbar({ onBack, label }) {
  return (
    <div className="panel-toolbar">
      <button type="button" className="text-button" onClick={onBack}>Back</button>
      <span className="mode-pill">{label}</span>
    </div>
  );
}

function MatchSummary({ title, detail }) {
  return (
    <div className="match-summary">
      <span className="match-summary-label">Match status</span>
      <strong>{title}</strong>
      {detail ? <p>{detail}</p> : null}
    </div>
  );
}

function LocalGame({ scores, onScore, onBack }) {
  const [board, setBoard] = useState(createEmptyBoard);
  const [turn, setTurn] = useState('X');
  const evaluation = useMemo(() => evaluateBoard(board), [board]);
  const scoredRef = useRef(false);

  useEffect(() => {
    if (!evaluation.over || scoredRef.current) return;
    scoredRef.current = true;
    onScore((current) => {
      const local = { ...current.local };
      if (evaluation.winner === 'X') local.x += 1;
      else if (evaluation.winner === 'O') local.o += 1;
      else local.draws += 1;
      return { ...current, local };
    });
  }, [evaluation, onScore]);

  const resetBoard = () => {
    setBoard(createEmptyBoard());
    setTurn('X');
    scoredRef.current = false;
  };

  const play = (cell) => {
    if (evaluation.over) return;
    const moved = applyMove(board, cell, turn);
    if (!moved.ok) return;
    setBoard(moved.board);
    if (!moved.evaluation.over) {
      setTurn(opponentMark(turn));
    }
  };

  const statusText = evaluation.winner
    ? `Player ${evaluation.winner} wins!`
    : evaluation.draw
      ? 'Draw game'
      : `Player ${turn}'s turn`;

  const resetScores = () => onScore((current) => ({ ...current, local: { x: 0, o: 0, draws: 0 } }));

  return (
    <section className={`game-panel local-theme turn-${(evaluation.winner || turn).toLowerCase()}`}>
      <GameLayout
        left={(
          <>
            <PanelToolbar onBack={onBack} label="Local 2-Player" />
            <div className="player-row">
              <article className={`player-card ${turn === 'X' && !evaluation.over ? 'active' : ''}`}>
                <span>Player X</span>
                <strong>Cyan</strong>
              </article>
              <article className={`player-card ${turn === 'O' && !evaluation.over ? 'active' : ''}`}>
                <span>Player O</span>
                <strong>Coral</strong>
              </article>
            </div>
            <div className="mode-indicator">
              <span className="match-summary-label">Local mode</span>
              <strong>Pass-and-play</strong>
              <p>Turn colors switch with each move on this device.</p>
            </div>
          </>
        )}
        center={(
          <>
            <div className={`turn-badge ${evaluation.over ? 'ended' : ''}`}>{statusText}</div>
            <Board
              board={board}
              winningLine={evaluation.line}
              disabled={evaluation.over}
              onPlay={play}
              turn={evaluation.winner || turn}
            />
          </>
        )}
        right={(
          <>
            <Scoreboard
              leftLabel="X"
              rightLabel="O"
              leftScore={scores.x}
              rightScore={scores.o}
              draws={scores.draws}
              onReset={resetScores}
            />
            <MatchSummary
              title={statusText}
              detail={evaluation.over ? 'Start a new round or reset the session scores.' : 'Cyan is X and Coral is O.'}
            />
            <div className="control-row">
              <button type="button" className="primary-button" onClick={resetBoard}>
                New round
              </button>
              <button type="button" className="secondary-button desktop-reset" onClick={resetScores}>
                Reset scores
              </button>
            </div>
          </>
        )}
      />
    </section>
  );
}

function AiGame({ scores, onScore, onBack }) {
  const [difficulty, setDifficulty] = useState('unbeatable');
  const [playerMark, setPlayerMark] = useState('X');
  const [board, setBoard] = useState(createEmptyBoard);
  const [turn, setTurn] = useState('X');
  const [thinking, setThinking] = useState(false);
  const evaluation = useMemo(() => evaluateBoard(board), [board]);
  const scoredRef = useRef(false);
  const aiMark = opponentMark(playerMark);

  const resetBoard = (nextPlayerMark = playerMark) => {
    setBoard(createEmptyBoard());
    setTurn('X');
    setThinking(false);
    scoredRef.current = false;
    setPlayerMark(nextPlayerMark);
  };

  useEffect(() => {
    if (!evaluation.over || scoredRef.current) return;
    scoredRef.current = true;
    onScore((current) => {
      const ai = { ...current.ai };
      if (evaluation.winner === playerMark) ai.you += 1;
      else if (evaluation.winner === aiMark) ai.ai += 1;
      else ai.draws += 1;
      return { ...current, ai };
    });
  }, [evaluation, onScore, playerMark, aiMark]);

  useEffect(() => {
    if (evaluation.over || turn !== aiMark) return undefined;
    setThinking(true);
    const timer = window.setTimeout(() => {
      const cell = chooseAiMove(board, aiMark, difficulty);
      if (cell !== null) {
        const moved = applyMove(board, cell, aiMark);
        if (moved.ok) {
          setBoard(moved.board);
          if (!moved.evaluation.over) setTurn(playerMark);
        }
      }
      setThinking(false);
    }, getAiThinkDelay());
    return () => window.clearTimeout(timer);
  }, [board, turn, aiMark, playerMark, difficulty, evaluation.over]);

  const play = (cell) => {
    if (evaluation.over || thinking || turn !== playerMark) return;
    const moved = applyMove(board, cell, playerMark);
    if (!moved.ok) return;
    setBoard(moved.board);
    if (!moved.evaluation.over) setTurn(aiMark);
  };

  const statusText = evaluation.winner
    ? evaluation.winner === playerMark
      ? 'You Won!'
      : 'You Lost'
    : evaluation.draw
      ? 'Draw'
      : thinking
        ? 'AI is thinking…'
        : turn === playerMark
          ? 'Your turn'
          : 'AI turn';

  const difficultyLabel = difficulty === 'easy'
    ? 'Easy'
    : difficulty === 'medium'
      ? 'Medium'
      : 'Unbeatable Minimax';

  const resetScores = () => onScore((current) => ({ ...current, ai: { you: 0, ai: 0, draws: 0 } }));

  return (
    <section className="game-panel ai-theme">
      <GameLayout
        left={(
          <>
            <PanelToolbar onBack={onBack} label="Battle with AI" />
            <div className="setup-grid">
              <label>
                Difficulty
                <select value={difficulty} onChange={(event) => { setDifficulty(event.target.value); resetBoard(); }}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="unbeatable">Unbeatable Minimax</option>
                </select>
              </label>
              <label>
                Play as
                <select
                  value={playerMark}
                  onChange={(event) => resetBoard(event.target.value)}
                >
                  <option value="X">X (first)</option>
                  <option value="O">O (second)</option>
                </select>
              </label>
            </div>
            <div className="player-row">
              <article className={`player-card ${turn === playerMark && !evaluation.over ? 'active' : ''}`}>
                <span>You</span>
                <strong>{playerMark}</strong>
              </article>
              <article className={`player-card ${turn === aiMark && !evaluation.over ? 'active' : ''}`}>
                <span>AI</span>
                <strong>{aiMark}</strong>
              </article>
            </div>
          </>
        )}
        center={(
          <>
            <div className={`turn-badge ${evaluation.over ? 'ended' : ''} ${thinking ? 'thinking' : ''}`}>{statusText}</div>
            <Board
              board={board}
              winningLine={evaluation.line}
              disabled={evaluation.over || thinking || turn !== playerMark}
              onPlay={play}
              turn={turn}
            />
          </>
        )}
        right={(
          <>
            <Scoreboard
              leftLabel="You"
              rightLabel="AI"
              leftScore={scores.you}
              rightScore={scores.ai}
              draws={scores.draws}
              onReset={resetScores}
            />
            <MatchSummary
              title={statusText}
              detail={`${difficultyLabel}. Playing as ${playerMark}.`}
            />
            <div className="control-row">
              <button type="button" className="primary-button" onClick={() => resetBoard()}>
                New round
              </button>
              <button type="button" className="secondary-button desktop-reset" onClick={resetScores}>
                Reset scores
              </button>
            </div>
          </>
        )}
      />
    </section>
  );
}

function OnlineGame({ scores, onScore, onBack }) {
  const [displayName, setDisplayName] = useState('');
  const [session, setSession] = useState(null);
  const [queue, setQueue] = useState(null);
  const [match, setMatch] = useState(null);
  const [error, setError] = useState('');
  const [fallback, setFallback] = useState(
    supabaseConfigured
      ? ''
      : 'Online matchmaking is unavailable because VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are not configured. AI and local modes still work.',
  );
  const [busy, setBusy] = useState(false);
  const scoredMatchRef = useRef(null);
  const playerIdRef = useRef(
    sessionStorage.getItem('ttt-player-id') || createPlayerId(),
  );

  useEffect(() => {
    sessionStorage.setItem('ttt-player-id', playerIdRef.current);
  }, []);

  const applyMatchRow = (row) => {
    const view = viewFromSupabaseMatch(row, playerIdRef.current);
    if (view) setMatch(view);
  };

  useEffect(() => {
    if (!session?.queueId || session.matchId) return undefined;

    const unsubscribe = subscribeToQueue(session.queueId, (row) => {
      if (!row) return;
      setQueue(row);
      if (row.status === 'matched' && row.match_id) {
        setSession((current) => (current ? { ...current, matchId: row.match_id } : current));
      }
    });

    return unsubscribe;
  }, [session?.queueId, session?.matchId]);

  useEffect(() => {
    if (!session?.matchId) return undefined;

    let cancelled = false;
    fetchMatchRow(session.matchId)
      .then((row) => {
        if (!cancelled && row) applyMatchRow(row);
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError.message);
      });

    const unsubscribe = subscribeToMatch(session.matchId, (row) => {
      if (row) applyMatchRow(row);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [session?.matchId]);

  useEffect(() => {
    if (!session || (match?.status && match.status !== 'playing')) return undefined;

    const timer = window.setInterval(async () => {
      try {
        if (!session.matchId && session.queueId) {
          const row = await fetchQueueRow(session.queueId);
          if (!row) return;
          setQueue(row);
          if (row.status === 'matched' && row.match_id) {
            setSession((current) => (current ? { ...current, matchId: row.match_id } : current));
          }
          return;
        }

        if (session.matchId) {
          const row = await fetchMatchRow(session.matchId);
          if (row) applyMatchRow(row);
        }
      } catch {
        // Realtime remains the primary sync path; this is only a missed-event safety net.
      }
    }, FALLBACK_SYNC_MS);

    return () => window.clearInterval(timer);
  }, [session, match?.status]);

  useEffect(() => {
    if (!match || match.status === 'playing' || scoredMatchRef.current === match.matchId) return;
    scoredMatchRef.current = match.matchId;
    onScore((current) => {
      const online = { ...current.online };
      if (match.result === 'win') online.you += 1;
      else if (match.result === 'loss') online.opponent += 1;
      else online.draws += 1;
      return { ...current, online };
    });
  }, [match, onScore]);

  const startQueue = async () => {
    setBusy(true);
    setError('');
    try {
      const joined = await joinQueue({
        playerId: playerIdRef.current,
        displayName,
      });
      setSession({
        playerId: playerIdRef.current,
        queueId: joined.queue_id,
        matchId: joined.match_id || null,
      });
      setQueue(joined);
      if (joined.match) {
        applyMatchRow(joined.match);
      } else {
        setMatch(null);
      }
    } catch (joinError) {
      if (joinError.fallback || joinError.code === 'SUPABASE_CONFIG_MISSING') {
        setFallback(joinError.message);
      } else {
        setError(joinError.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const cancelQueue = async () => {
    if (session && !session.matchId) {
      try {
        await leaveQueue(playerIdRef.current);
      } catch {
        // Leaving is best-effort if the queue entry already expired.
      }
    }
    setSession(null);
    setQueue(null);
    setMatch(null);
  };

  const play = async (cell) => {
    if (!session?.matchId || !match?.yourTurn) return;
    try {
      const nextMatch = await playOnlineMove({
        matchId: session.matchId,
        playerId: playerIdRef.current,
        cell,
      });
      setMatch(nextMatch);
    } catch (moveError) {
      setError(moveError.message);
    }
  };

  const requeue = async () => {
    await cancelQueue();
    await startQueue();
  };

  const leaveMatch = async () => {
    if (session?.matchId && match?.status === 'playing') {
      try {
        await forfeitOnlineMatch({
          matchId: session.matchId,
          playerId: playerIdRef.current,
        });
      } catch {
        // The opponent may already have finished the match.
      }
    }
    await cancelQueue();
    onBack();
  };

  const searching = Boolean(session) && !match;
  const ended = Boolean(match && match.status !== 'playing');
  const resetScores = () => onScore((current) => ({ ...current, online: { you: 0, opponent: 0, draws: 0 } }));

  const statusText = !session
    ? 'Ready to find a match'
    : searching
      ? 'Searching for an opponent'
      : ended
        ? match.resultLabel
        : match.yourTurn
          ? 'Your turn'
          : `Waiting for ${match.opponentName}`;

  return (
    <section className={`game-panel online-theme ${match ? '' : 'awaiting-match'}`}>
      <GameLayout
        left={(
          <>
            <PanelToolbar onBack={leaveMatch} label="Global Multiplayer" />

            {fallback ? <p className="notice warning">{fallback}</p> : null}
            {error ? <p className="notice error">{error}</p> : null}

            {!session ? (
              <div className="online-setup">
                <label>
                  Display name <span>(optional)</span>
                  <input
                    value={displayName}
                    maxLength={20}
                    placeholder="Player"
                    onChange={(event) => setDisplayName(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="primary-button"
                  onClick={startQueue}
                  disabled={busy || Boolean(fallback)}
                >
                  {busy ? 'Joining queue…' : 'Find Match'}
                </button>
              </div>
            ) : null}

            {searching ? (
              <div className="queue-panel">
                <div className="pulse-dot" aria-hidden="true" />
                <h2>Searching for an opponent</h2>
                <p>You are in the live global queue as {queue?.player_name || displayName || 'Player'}.</p>
                <button type="button" className="secondary-button" onClick={cancelQueue}>Cancel</button>
              </div>
            ) : null}

            {match ? (
              <div className="player-row">
                <article className={`player-card ${match.yourTurn ? 'active' : ''}`}>
                  <span>You · {match.you}</span>
                  <strong>{match.yourName}</strong>
                </article>
                <article className={`player-card ${!match.yourTurn && match.status === 'playing' ? 'active' : ''}`}>
                  <span>Opponent · {match.you === 'X' ? 'O' : 'X'}</span>
                  <strong>{match.opponentName}</strong>
                </article>
              </div>
            ) : (
              <div className="mode-indicator">
                <span className="match-summary-label">Connection</span>
                <strong>{session ? (searching ? 'In queue' : 'Connecting') : 'Not in a match'}</strong>
                <p>{supabaseConfigured ? 'Live matchmaking via Supabase Realtime.' : 'Online play needs Supabase keys.'}</p>
              </div>
            )}
          </>
        )}
        center={(
          <>
            {match ? (
              <>
                <div className={`turn-badge ${ended ? 'ended' : ''}`}>
                  {ended
                    ? match.resultLabel
                    : match.yourTurn
                      ? 'Your turn'
                      : `Waiting for ${match.opponentName}`}
                </div>

                {ended && match.forfeited ? (
                  <p className="notice">The match ended by forfeit.</p>
                ) : null}

                <Board
                  board={match.board}
                  winningLine={match.winningLine}
                  disabled={!match.yourTurn}
                  onPlay={play}
                  turn={match.turn}
                />
              </>
            ) : (
              <div className="hero-placeholder">
                <div className="turn-badge">{statusText}</div>
                <div className="board board-idle" aria-hidden="true">
                  {Array.from({ length: 9 }, (_, index) => (
                    <span key={index} className="square square-idle" />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        right={(
          <>
            <Scoreboard
              leftLabel="You"
              rightLabel="Opponent"
              leftScore={scores.you}
              rightScore={scores.opponent}
              draws={scores.draws}
              onReset={resetScores}
            />
            <MatchSummary
              title={statusText}
              detail={
                match
                  ? `${match.yourName} vs ${match.opponentName}`
                  : searching
                    ? 'Stay on this screen while the queue finds a player.'
                    : 'Enter an optional name, then find a live opponent.'
              }
            />
            <div className="control-row">
              {!session ? (
                <button
                  type="button"
                  className="primary-button desktop-only-action"
                  onClick={startQueue}
                  disabled={busy || Boolean(fallback)}
                >
                  {busy ? 'Joining queue…' : 'Find Match'}
                </button>
              ) : null}
              {searching ? (
                <button type="button" className="secondary-button desktop-only-action" onClick={cancelQueue}>
                  Cancel search
                </button>
              ) : null}
              {match && ended ? (
                <button type="button" className="primary-button" onClick={requeue}>
                  Rematch
                </button>
              ) : null}
              {match && !ended ? (
                <button type="button" className="secondary-button" onClick={leaveMatch}>
                  Forfeit
                </button>
              ) : null}
              <button type="button" className="secondary-button desktop-reset" onClick={resetScores}>
                Reset scores
              </button>
            </div>
          </>
        )}
      />
    </section>
  );
}

export default App;
