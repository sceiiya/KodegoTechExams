import { applyMove, createEmptyBoard, evaluateBoard, isValidCell } from './gameLogic.js';

export const QUEUE_STALE_MS = 20_000;
export const MATCH_TIMEOUT_MS = 12_000;
export const POLL_INTERVAL_MS = 750;

export function sanitizeDisplayName(name) {
  const cleaned = String(name ?? '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 20);
  return cleaned || 'Player';
}

export function assignMarks(playerA, playerB, rng = Math.random) {
  const aIsX = rng() < 0.5;
  return {
    x: aIsX ? playerA : playerB,
    o: aIsX ? playerB : playerA,
  };
}

export function pickOpponent(waitingPlayers, selfId) {
  return (
    waitingPlayers.find(
      (player) => player.playerId !== selfId && player.status === 'waiting',
    ) || null
  );
}

export function isStale(lastSeenAt, now = Date.now(), timeoutMs = MATCH_TIMEOUT_MS) {
  const seen = lastSeenAt instanceof Date ? lastSeenAt.getTime() : new Date(lastSeenAt).getTime();
  if (Number.isNaN(seen)) return true;
  return now - seen > timeoutMs;
}

export function authenticateMatchPlayer(match, playerId, token) {
  if (!match || !playerId || !token) return null;
  if (match.player_x_id === playerId && match.player_x_token === token) {
    return { mark: 'X', name: match.player_x_name, opponentName: match.player_o_name };
  }
  if (match.player_o_id === playerId && match.player_o_token === token) {
    return { mark: 'O', name: match.player_o_name, opponentName: match.player_x_name };
  }
  return null;
}

export function validateMatchMove({ match, playerId, token, cell }) {
  const player = authenticateMatchPlayer(match, playerId, token);
  if (!player) {
    return { ok: false, status: 401, error: 'Invalid match credentials.' };
  }
  if (match.status !== 'playing') {
    return { ok: false, status: 409, error: 'This match is already over.' };
  }
  if (match.turn !== player.mark) {
    return { ok: false, status: 409, error: 'It is not your turn.' };
  }
  if (!isValidCell(cell)) {
    return { ok: false, status: 400, error: 'Cell must be an integer from 0 to 8.' };
  }

  const board = Array.isArray(match.board) ? match.board : createEmptyBoard();
  const moved = applyMove(board, cell, player.mark);
  if (!moved.ok) {
    return { ok: false, status: 409, error: moved.error };
  }

  const evaluation = moved.evaluation;
  let status = 'playing';
  let winner = null;
  let winningLine = null;
  let resultReason = null;
  let nextTurn = player.mark === 'X' ? 'O' : 'X';

  if (evaluation.winner) {
    status = evaluation.winner === 'X' ? 'x_won' : 'o_won';
    winner = evaluation.winner;
    winningLine = evaluation.line;
    resultReason = 'win';
    nextTurn = match.turn;
  } else if (evaluation.draw) {
    status = 'draw';
    resultReason = 'draw';
    nextTurn = match.turn;
  }

  return {
    ok: true,
    player,
    board: moved.board,
    turn: nextTurn,
    status,
    winner,
    winningLine,
    resultReason,
  };
}

export function resolveTimeout(match, now = Date.now()) {
  if (!match || match.status !== 'playing') return null;

  const xStale = isStale(match.x_last_seen_at, now, MATCH_TIMEOUT_MS);
  const oStale = isStale(match.o_last_seen_at, now, MATCH_TIMEOUT_MS);

  if (xStale && oStale) {
    return {
      status: 'draw',
      winner: null,
      resultReason: 'timeout',
    };
  }
  if (xStale) {
    return {
      status: 'o_won',
      winner: 'O',
      resultReason: 'timeout',
    };
  }
  if (oStale) {
    return {
      status: 'x_won',
      winner: 'X',
      resultReason: 'timeout',
    };
  }
  return null;
}

export function resultForPlayer(match, mark) {
  if (!match || match.status === 'playing') {
    return { result: null, label: null };
  }
  if (match.status === 'draw') {
    return { result: 'draw', label: 'Draw' };
  }

  const youWon =
    (match.status === 'x_won' && mark === 'X') ||
    (match.status === 'o_won' && mark === 'O');

  return youWon
    ? { result: 'win', label: 'You Won!' }
    : { result: 'loss', label: 'You Lost' };
}

export function publicMatchView(match, playerId, token) {
  const player = authenticateMatchPlayer(match, playerId, token);
  if (!player) return null;

  const board = Array.isArray(match.board) ? match.board : createEmptyBoard();
  const evaluation = evaluateBoard(board);
  const outcome = resultForPlayer(match, player.mark);

  return {
    matchId: match.id,
    board,
    turn: match.turn,
    status: match.status,
    winner: match.winner,
    winningLine: match.winning_line || evaluation.line,
    resultReason: match.result_reason,
    you: player.mark,
    yourName: player.name,
    opponentName: player.opponentName,
    yourTurn: match.status === 'playing' && match.turn === player.mark,
    result: outcome.result,
    resultLabel: outcome.label,
  };
}

export function publicQueueView(row, matchView = null) {
  if (!row) return null;
  return {
    playerId: row.player_id,
    displayName: row.display_name,
    status: row.status,
    matchId: row.match_id,
    match: matchView,
  };
}
