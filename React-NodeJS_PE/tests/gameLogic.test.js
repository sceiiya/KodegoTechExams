import { describe, expect, it } from 'vitest';
import {
  applyMove,
  createEmptyBoard,
  evaluateBoard,
  getAvailableMoves,
} from '../shared/gameLogic.js';

describe('win detection', () => {
  it('detects every winning line for X and O', () => {
    const lines = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ];

    for (const line of lines) {
      const xBoard = createEmptyBoard();
      const oBoard = createEmptyBoard();
      for (const cell of line) {
        xBoard[cell] = 'X';
        oBoard[cell] = 'O';
      }

      expect(evaluateBoard(xBoard)).toMatchObject({ winner: 'X', line, over: true, draw: false });
      expect(evaluateBoard(oBoard)).toMatchObject({ winner: 'O', line, over: true, draw: false });
    }
  });

  it('detects a draw when the board is full with no winner', () => {
    const board = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'];
    expect(evaluateBoard(board)).toEqual({
      winner: null,
      line: null,
      draw: true,
      over: true,
    });
  });

  it('reports an unfinished game on a partial board', () => {
    const board = ['X', 'O', '', '', 'X', '', '', '', 'O'];
    expect(evaluateBoard(board).over).toBe(false);
    expect(getAvailableMoves(board)).toEqual([2, 3, 5, 6, 7]);
  });

  it('rejects occupied cells and keeps the original board unchanged', () => {
    const board = ['X', '', '', '', '', '', '', '', ''];
    const result = applyMove(board, 0, 'O');
    expect(result.ok).toBe(false);
    expect(board[0]).toBe('X');
  });
});
