import { describe, expect, it } from 'vitest';
import {
  assignMarks,
  authenticateMatchPlayer,
  pickOpponent,
  publicMatchView,
  resolveTimeout,
  resultForPlayer,
  sanitizeDisplayName,
  validateMatchMove,
} from '../shared/matchLogic.js';

const baseMatch = {
  id: 'match-1',
  player_x_id: 'p1',
  player_o_id: 'p2',
  player_x_token: 't1',
  player_o_token: 't2',
  player_x_name: 'Ada',
  player_o_name: 'Lin',
  board: ['', '', '', '', '', '', '', '', ''],
  turn: 'X',
  status: 'playing',
  winner: null,
  winning_line: null,
  result_reason: null,
  x_last_seen_at: new Date().toISOString(),
  o_last_seen_at: new Date().toISOString(),
};

describe('matchmaking and move logic', () => {
  it('sanitizes optional display names', () => {
    expect(sanitizeDisplayName('  Nova  ')).toBe('Nova');
    expect(sanitizeDisplayName('')).toBe('Player');
    expect(sanitizeDisplayName('<script>')).toBe('script');
  });

  it('assigns X and O from the paired players', () => {
    const a = { playerId: 'a' };
    const b = { playerId: 'b' };
    expect(assignMarks(a, b, () => 0.1)).toEqual({ x: a, o: b });
    expect(assignMarks(a, b, () => 0.9)).toEqual({ x: b, o: a });
  });

  it('pairs the first waiting opponent and never pairs a player with themselves', () => {
    const waiting = [
      { playerId: 'self', status: 'waiting' },
      { playerId: 'other', status: 'waiting' },
    ];
    expect(pickOpponent(waiting, 'self')?.playerId).toBe('other');
    expect(pickOpponent([{ playerId: 'self', status: 'waiting' }], 'self')).toBeNull();
  });

  it('accepts a legal move and rejects wrong-turn or occupied cells', () => {
    const legal = validateMatchMove({
      match: baseMatch,
      playerId: 'p1',
      token: 't1',
      cell: 4,
    });
    expect(legal.ok).toBe(true);
    expect(legal.board[4]).toBe('X');
    expect(legal.turn).toBe('O');

    const wrongTurn = validateMatchMove({
      match: baseMatch,
      playerId: 'p2',
      token: 't2',
      cell: 0,
    });
    expect(wrongTurn.ok).toBe(false);
    expect(wrongTurn.error).toMatch(/not your turn/i);

    const occupied = validateMatchMove({
      match: { ...baseMatch, board: ['X', '', '', '', '', '', '', '', ''], turn: 'O' },
      playerId: 'p2',
      token: 't2',
      cell: 0,
    });
    expect(occupied.ok).toBe(false);
  });

  it('marks a winning move and maps results for both players', () => {
    const winning = validateMatchMove({
      match: {
        ...baseMatch,
        board: ['X', 'X', '', 'O', 'O', '', '', '', ''],
        turn: 'X',
      },
      playerId: 'p1',
      token: 't1',
      cell: 2,
    });

    expect(winning.status).toBe('x_won');
    expect(winning.winningLine).toEqual([0, 1, 2]);
    expect(resultForPlayer({ status: 'x_won' }, 'X')).toEqual({ result: 'win', label: 'You Won!' });
    expect(resultForPlayer({ status: 'x_won' }, 'O')).toEqual({ result: 'loss', label: 'You Lost' });
    expect(resultForPlayer({ status: 'draw' }, 'X')).toEqual({ result: 'draw', label: 'Draw' });
  });

  it('forfeits a timed-out opponent and hides secrets in the public view', () => {
    const stale = {
      ...baseMatch,
      o_last_seen_at: new Date(Date.now() - 20_000).toISOString(),
    };
    expect(resolveTimeout(stale)).toEqual({
      status: 'x_won',
      winner: 'X',
      resultReason: 'timeout',
    });

    expect(authenticateMatchPlayer(baseMatch, 'p1', 'wrong')).toBeNull();
    const view = publicMatchView(baseMatch, 'p2', 't2');
    expect(view.you).toBe('O');
    expect(view.opponentName).toBe('Ada');
    expect(view.player_x_token).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain('t1');
  });
});
