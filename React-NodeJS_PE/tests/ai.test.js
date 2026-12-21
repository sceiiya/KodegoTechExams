import { describe, expect, it } from 'vitest';
import {
  chooseAiMove,
  findForkMoves,
  findWinningMoves,
  getAiThinkDelay,
  getBestMove,
  getOptimalMoves,
  getUnbeatableMoves,
  STRONG_OPENINGS,
} from '../shared/ai.js';
import {
  applyMove,
  createEmptyBoard,
  evaluateBoard,
  getAvailableMoves,
  opponentMark,
} from '../shared/gameLogic.js';

function play(board, cell, mark) {
  const moved = applyMove(board, cell, mark);
  expect(moved.ok).toBe(true);
  return moved.board;
}

function assertUnbeatable(board, turn, aiMark) {
  const evaluation = evaluateBoard(board);
  if (evaluation.over) {
    expect(evaluation.winner).not.toBe(opponentMark(aiMark));
    return;
  }

  if (turn === aiMark) {
    const options = getUnbeatableMoves(board, aiMark);
    expect(options.length).toBeGreaterThan(0);
    for (const cell of options) {
      expect(getAvailableMoves(board)).toContain(cell);
      const moved = applyMove(board, cell, aiMark);
      expect(moved.ok).toBe(true);
      assertUnbeatable(moved.board, opponentMark(turn), aiMark);
    }
    return;
  }

  for (const cell of getAvailableMoves(board)) {
    const moved = applyMove(board, cell, turn);
    assertUnbeatable(moved.board, opponentMark(turn), aiMark);
  }
}

describe('AI tactics', () => {
  it('takes an immediate winning move on every difficulty', () => {
    const board = ['X', 'X', '', 'O', 'O', '', '', '', ''];
    expect(findWinningMoves(board, 'X')).toEqual([2]);
    expect(getBestMove(board, 'X', () => 0)).toBe(2);
    expect(chooseAiMove(board, 'X', 'easy', () => 0)).toBe(2);
    expect(chooseAiMove(board, 'X', 'medium', () => 0)).toBe(2);
    expect(chooseAiMove(board, 'X', 'unbeatable', () => 0)).toBe(2);
  });

  it('blocks an immediate opponent win on medium and unbeatable', () => {
    const board = ['O', 'O', '', 'X', '', '', '', '', ''];
    expect(findWinningMoves(board, 'O')).toEqual([2]);
    expect(getBestMove(board, 'X', () => 0)).toBe(2);
    expect(chooseAiMove(board, 'X', 'medium', () => 0.99)).toBe(2);
    expect(chooseAiMove(board, 'X', 'unbeatable', () => 0.99)).toBe(2);
  });

  it('lets easy block an immediate threat some of the time', () => {
    const board = ['O', 'O', '', 'X', '', '', '', '', ''];
    expect(chooseAiMove(board, 'X', 'easy', () => 0.1)).toBe(2);
    expect(chooseAiMove(board, 'X', 'easy', () => 0.9)).not.toBeNull();
  });

  it('creates a fork when two winning threats are available', () => {
    const board = ['X', 'O', '', 'O', '', 'X', '', '', ''];
    expect(findWinningMoves(board, 'X')).toEqual([]);
    expect(findForkMoves(board, 'X')).toEqual([8]);
    expect(chooseAiMove(board, 'X', 'medium', () => 0)).toBe(8);
    expect(chooseAiMove(board, 'X', 'unbeatable', () => 0)).toBe(8);
    expect(getUnbeatableMoves(board, 'X')).toEqual([8]);
    expect(findWinningMoves(play(board, 8, 'X'), 'X').length).toBeGreaterThanOrEqual(2);
  });

  it('blocks an opponent fork, including the opposite-corner trap', () => {
    const forkBoard = ['X', 'O', '', 'O', '', 'X', '', 'X', ''];
    expect(findForkMoves(forkBoard, 'X')).toEqual([8]);
    expect(chooseAiMove(forkBoard, 'O', 'medium', () => 0)).toBe(8);
    expect(chooseAiMove(forkBoard, 'O', 'unbeatable', () => 0)).toBe(8);

    const cornerOnly = ['X', '', '', '', '', '', '', '', ''];
    expect(chooseAiMove(cornerOnly, 'O', 'unbeatable', () => 0.99)).toBe(4);
    expect(getOptimalMoves(cornerOnly, 'O')).toEqual([4]);

    const oppositeCorners = ['X', '', '', '', '', '', '', '', 'O'];
    const reply = chooseAiMove(oppositeCorners, 'X', 'unbeatable', () => 0);
    expect([2, 6]).toContain(reply);
  });

  it('never loses as X against any opponent line', () => {
    assertUnbeatable(createEmptyBoard(), 'X', 'X');
  });

  it('never loses as O against any opponent line', () => {
    assertUnbeatable(createEmptyBoard(), 'X', 'O');
  });
});

describe('AI variety and pacing', () => {
  it('varies unbeatable and medium openings across the strong squares', () => {
    const unbeatableOpenings = new Set();
    const mediumOpenings = new Set();

    for (let i = 0; i < 60; i += 1) {
      unbeatableOpenings.add(chooseAiMove(createEmptyBoard(), 'X', 'unbeatable'));
      mediumOpenings.add(chooseAiMove(createEmptyBoard(), 'X', 'medium'));
    }

    expect(unbeatableOpenings.size).toBeGreaterThan(1);
    expect(mediumOpenings.size).toBeGreaterThan(1);
    for (const cell of unbeatableOpenings) {
      expect(STRONG_OPENINGS).toContain(cell);
    }
    for (const cell of mediumOpenings) {
      expect(STRONG_OPENINGS).toContain(cell);
    }
  });

  it('gives easy a broader mix of opening squares', () => {
    const openings = new Set();
    for (let i = 0; i < 80; i += 1) {
      openings.add(chooseAiMove(createEmptyBoard(), 'X', 'easy'));
    }

    expect(openings.size).toBeGreaterThan(3);
    expect([...openings].some((cell) => !STRONG_OPENINGS.includes(cell))).toBe(true);
  });

  it('randomly chooses among equally optimal replies instead of a fixed square', () => {
    const board = ['', '', '', '', 'X', '', '', '', ''];
    const replies = new Set();
    for (let i = 0; i < 40; i += 1) {
      replies.add(chooseAiMove(board, 'O', 'unbeatable'));
    }

    expect(replies.size).toBeGreaterThan(1);
    for (const cell of replies) {
      expect([0, 2, 6, 8]).toContain(cell);
    }
  });

  it('returns a legal move on easy and medium difficulties', () => {
    const board = createEmptyBoard();
    expect(getAvailableMoves(board)).toContain(chooseAiMove(board, 'X', 'easy', () => 0));
    expect(getAvailableMoves(board)).toContain(chooseAiMove(board, 'O', 'medium', () => 0.2));
  });

  it('uses a randomized thinking delay between 350ms and 650ms', () => {
    expect(getAiThinkDelay(() => 0)).toBe(350);
    expect(getAiThinkDelay(() => 0.999)).toBe(650);
    const samples = new Set(Array.from({ length: 20 }, () => getAiThinkDelay()));
    expect(samples.size).toBeGreaterThan(1);
    for (const delay of samples) {
      expect(delay).toBeGreaterThanOrEqual(350);
      expect(delay).toBeLessThanOrEqual(650);
    }
  });
});
