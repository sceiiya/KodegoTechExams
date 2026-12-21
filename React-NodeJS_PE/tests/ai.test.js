import { describe, expect, it } from 'vitest';
import { chooseAiMove, getBestMove } from '../shared/ai.js';
import {
  applyMove,
  createEmptyBoard,
  evaluateBoard,
  getAvailableMoves,
  opponentMark,
} from '../shared/gameLogic.js';

function assertUnbeatable(board, turn, aiMark) {
  const evaluation = evaluateBoard(board);
  if (evaluation.over) {
    expect(evaluation.winner).not.toBe(opponentMark(aiMark));
    return;
  }

  if (turn === aiMark) {
    const cell = chooseAiMove(board, aiMark, 'unbeatable');
    expect(cell).not.toBeNull();
    const moved = applyMove(board, cell, aiMark);
    expect(moved.ok).toBe(true);
    assertUnbeatable(moved.board, opponentMark(turn), aiMark);
    return;
  }

  for (const cell of getAvailableMoves(board)) {
    const moved = applyMove(board, cell, turn);
    assertUnbeatable(moved.board, opponentMark(turn), aiMark);
  }
}

describe('AI minimax', () => {
  it('takes an immediate winning move', () => {
    const board = ['X', 'X', '', 'O', 'O', '', '', '', ''];
    expect(getBestMove(board, 'X')).toBe(2);
  });

  it('blocks an immediate opponent win', () => {
    const board = ['O', 'O', '', 'X', '', '', '', '', ''];
    expect(getBestMove(board, 'X')).toBe(2);
  });

  it('never loses as X against any opponent line', () => {
    assertUnbeatable(createEmptyBoard(), 'X', 'X');
  });

  it('never loses as O against any opponent line', () => {
    assertUnbeatable(createEmptyBoard(), 'X', 'O');
  });

  it('returns a legal move on easy and medium difficulties', () => {
    const board = createEmptyBoard();
    expect(getAvailableMoves(board)).toContain(chooseAiMove(board, 'X', 'easy', () => 0));
    expect(getAvailableMoves(board)).toContain(chooseAiMove(board, 'O', 'medium', () => 0.2));
  });
});
