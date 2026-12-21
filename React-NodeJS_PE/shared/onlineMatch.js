import { evaluateBoard } from './gameLogic.js';
import { sanitizeDisplayName } from './matchLogic.js';

export const FALLBACK_SYNC_MS = 4000;

export function createPlayerId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `player-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function normalizeBoard(board) {
  const source = Array.isArray(board) ? board : [];
  return Array.from({ length: 9 }, (_, index) => {
    const value = source[index];
    return value === 'X' || value === 'O' ? value : '';
  });
}

export function playerMarkForMatch(match, playerId) {
  if (!match || !playerId) return null;
  if (match.player_x_id === playerId) return 'X';
  if (match.player_o_id === playerId) return 'O';
  return null;
}

export function resultForSupabaseMatch(match, mark) {
  if (!match || match.status === 'playing') {
    return { result: null, label: null };
  }
  if (match.status === 'draw') {
    return { result: 'draw', label: 'Draw' };
  }

  const youWon =
    (match.winner === 'X' && mark === 'X') ||
    (match.winner === 'O' && mark === 'O') ||
    (match.status === 'won_x' && mark === 'X') ||
    (match.status === 'won_o' && mark === 'O');

  return youWon
    ? { result: 'win', label: 'You Won!' }
    : { result: 'loss', label: 'You Lost' };
}

export function viewFromSupabaseMatch(match, playerId) {
  const mark = playerMarkForMatch(match, playerId);
  if (!match || !mark) return null;

  const board = normalizeBoard(match.board);
  const evaluation = evaluateBoard(board);
  const outcome = resultForSupabaseMatch(match, mark);
  const yourName = mark === 'X' ? match.player_x_name : match.player_o_name;
  const opponentName = mark === 'X' ? match.player_o_name : match.player_x_name;

  return {
    matchId: match.id,
    board,
    turn: match.current_turn,
    status: match.status,
    winner: match.winner,
    winningLine: match.winning_line || evaluation.line,
    you: mark,
    yourName,
    opponentName,
    yourTurn: match.status === 'playing' && match.current_turn === mark,
    result: outcome.result,
    resultLabel: outcome.label,
    forfeited: match.status === 'forfeit',
  };
}

export function sanitizePlayerName(name) {
  return sanitizeDisplayName(name);
}
