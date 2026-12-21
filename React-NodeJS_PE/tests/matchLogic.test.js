import { describe, expect, it } from 'vitest';
import {
  assignMarks,
  pickOpponent,
  sanitizeDisplayName,
} from '../shared/matchLogic.js';
import {
  normalizeBoard,
  resultForSupabaseMatch,
  viewFromSupabaseMatch,
} from '../shared/onlineMatch.js';
import { applyMove, createEmptyBoard, evaluateBoard } from '../shared/gameLogic.js';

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

  it('normalizes Supabase null boards and maps live match views', () => {
    expect(normalizeBoard([null, 'X', null, 'O', null, null, null, null, null])).toEqual([
      '', 'X', '', 'O', '', '', '', '', '',
    ]);

    const view = viewFromSupabaseMatch(
      {
        id: 'match-1',
        player_x_id: 'p1',
        player_x_name: 'Ada',
        player_o_id: 'p2',
        player_o_name: 'Lin',
        board: ['X', null, null, null, null, null, null, null, null],
        current_turn: 'O',
        status: 'playing',
        winner: null,
        winning_line: null,
      },
      'p2',
    );

    expect(view.you).toBe('O');
    expect(view.yourTurn).toBe(true);
    expect(view.opponentName).toBe('Ada');
    expect(view.board[0]).toBe('X');
  });

  it('accepts a legal move and rejects occupied cells', () => {
    const board = createEmptyBoard();
    const legal = applyMove(board, 4, 'X');
    expect(legal.ok).toBe(true);
    expect(legal.board[4]).toBe('X');

    const occupied = applyMove(legal.board, 4, 'O');
    expect(occupied.ok).toBe(false);
  });

  it('marks a winning move and maps results for both players', () => {
    const board = ['X', 'X', '', 'O', 'O', '', '', '', ''];
    const winning = applyMove(board, 2, 'X');
    expect(winning.evaluation.winner).toBe('X');
    expect(winning.evaluation.line).toEqual([0, 1, 2]);
    expect(evaluateBoard(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']).draw).toBe(true);

    expect(resultForSupabaseMatch({ status: 'won_x', winner: 'X' }, 'X')).toEqual({
      result: 'win',
      label: 'You Won!',
    });
    expect(resultForSupabaseMatch({ status: 'won_x', winner: 'X' }, 'O')).toEqual({
      result: 'loss',
      label: 'You Lost',
    });
    expect(resultForSupabaseMatch({ status: 'draw', winner: null }, 'X')).toEqual({
      result: 'draw',
      label: 'Draw',
    });
    expect(resultForSupabaseMatch({ status: 'forfeit', winner: 'O' }, 'O')).toEqual({
      result: 'win',
      label: 'You Won!',
    });
  });
});
