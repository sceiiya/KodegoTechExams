import {
  applyMove,
  evaluateBoard,
  getAvailableMoves,
  opponentMark,
} from './gameLogic.js';

export const CENTER = 4;
export const CORNERS = [0, 2, 6, 8];
export const EDGES = [1, 3, 5, 7];
export const STRONG_OPENINGS = [CENTER, ...CORNERS];
export const AI_THINK_DELAY_MIN_MS = 350;
export const AI_THINK_DELAY_MAX_MS = 650;

function pickRandom(items, rng = Math.random) {
  if (!items.length) return null;
  const index = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[index];
}

function occupiedCount(board) {
  return board.reduce((count, cell) => count + (cell ? 1 : 0), 0);
}

function cloneAfterMove(board, cell, mark) {
  const result = applyMove(board, cell, mark);
  return result.ok ? result.board : null;
}

export function findWinningMoves(board, mark) {
  const wins = [];
  for (const cell of getAvailableMoves(board)) {
    const next = cloneAfterMove(board, cell, mark);
    if (next && evaluateBoard(next).winner === mark) {
      wins.push(cell);
    }
  }
  return wins;
}

export function findForkMoves(board, mark) {
  const forks = [];
  for (const cell of getAvailableMoves(board)) {
    const next = cloneAfterMove(board, cell, mark);
    if (!next || evaluateBoard(next).over) continue;
    if (findWinningMoves(next, mark).length >= 2) {
      forks.push(cell);
    }
  }
  return forks;
}

function findBlockingMoves(board, opponent) {
  return findWinningMoves(board, opponent);
}

function findForkBlocks(board, aiMark) {
  const opponent = opponentMark(aiMark);
  const opponentForks = findForkMoves(board, opponent);
  if (opponentForks.length === 0) return [];

  const blocks = [];
  for (const cell of getAvailableMoves(board)) {
    const next = cloneAfterMove(board, cell, aiMark);
    if (!next) continue;
    if (evaluateBoard(next).winner === aiMark) {
      blocks.push(cell);
      continue;
    }

    const remainingForks = findForkMoves(next, opponent);
    const opponentWins = findWinningMoves(next, opponent);
    if (remainingForks.length === 0 && opponentWins.length === 0) {
      blocks.push(cell);
    }
  }

  if (blocks.length > 0) return blocks;
  return opponentForks.filter((cell) => getAvailableMoves(board).includes(cell));
}

function isOppositeCornerTrap(board, aiMark) {
  const opponent = opponentMark(aiMark);
  const filled = occupiedCount(board);
  if (filled !== 2) return false;

  const aiCells = [];
  const opponentCells = [];
  for (let i = 0; i < 9; i += 1) {
    if (board[i] === aiMark) aiCells.push(i);
    if (board[i] === opponent) opponentCells.push(i);
  }

  if (aiCells.length !== 1 || opponentCells.length !== 1) return false;
  const aiCell = aiCells[0];
  const opponentCell = opponentCells[0];
  return CORNERS.includes(aiCell)
    && CORNERS.includes(opponentCell)
    && aiCell + opponentCell === 8;
}

function oppositeCornerReplies(board) {
  return CORNERS.filter((cell) => !board[cell]);
}

function minimax(board, currentMark, aiMark, depth, alpha, beta) {
  const evaluation = evaluateBoard(board);
  if (evaluation.winner === aiMark) return 10 - depth;
  if (evaluation.winner === opponentMark(aiMark)) return depth - 10;
  if (evaluation.draw) return 0;

  const maximizing = currentMark === aiMark;
  let best = maximizing ? -Infinity : Infinity;

  for (const cell of getAvailableMoves(board)) {
    const next = applyMove(board, cell, currentMark).board;
    const score = minimax(
      next,
      opponentMark(currentMark),
      aiMark,
      depth + 1,
      alpha,
      beta,
    );

    if (maximizing) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, score);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, score);
    }

    if (beta <= alpha) break;
  }

  return best;
}

function scoreMove(board, aiMark, cell) {
  const next = applyMove(board, cell, aiMark).board;
  return minimax(next, opponentMark(aiMark), aiMark, 1, -Infinity, Infinity);
}

export function getOptimalMoves(board, aiMark) {
  const moves = getAvailableMoves(board);
  if (moves.length === 0) return [];

  let bestScore = -Infinity;
  const bestMoves = [];

  for (const cell of moves) {
    const score = scoreMove(board, aiMark, cell);
    if (score > bestScore) {
      bestScore = score;
      bestMoves.length = 0;
      bestMoves.push(cell);
    } else if (score === bestScore) {
      bestMoves.push(cell);
    }
  }

  return bestMoves;
}

export function scoreHeuristicMove(board, aiMark, cell) {
  const opponent = opponentMark(aiMark);
  const next = cloneAfterMove(board, cell, aiMark);
  if (!next) return -Infinity;

  const evaluation = evaluateBoard(next);
  if (evaluation.winner === aiMark) return 100;
  if (evaluation.draw) return 10;

  let score = 0;
  if (cell === CENTER) score += 6;
  else if (CORNERS.includes(cell)) score += 4;
  else score += 2;

  const createdThreats = findWinningMoves(next, aiMark);
  score += createdThreats.length * 8;
  if (createdThreats.length >= 2) score += 12;

  const opponentWins = findWinningMoves(next, opponent);
  if (opponentWins.length > 0) score -= 20;
  if (findForkMoves(next, opponent).length > 0) score -= 10;

  if (findWinningMoves(board, opponent).includes(cell)) score += 16;
  if (findForkMoves(board, opponent).includes(cell)) score += 9;

  return score;
}

export function getBestHeuristicMoves(board, aiMark) {
  const moves = getAvailableMoves(board);
  if (moves.length === 0) return [];

  let bestScore = -Infinity;
  const bestMoves = [];

  for (const cell of moves) {
    const score = scoreHeuristicMove(board, aiMark, cell);
    if (score > bestScore) {
      bestScore = score;
      bestMoves.length = 0;
      bestMoves.push(cell);
    } else if (score === bestScore) {
      bestMoves.push(cell);
    }
  }

  return bestMoves;
}

function chooseOpeningMove(board, difficulty, rng) {
  const available = getAvailableMoves(board);
  if (available.length !== 9) return null;

  if (difficulty === 'easy') {
    return pickRandom(available, rng);
  }

  return pickRandom(STRONG_OPENINGS, rng);
}

function chooseFrom(candidates, rng) {
  return pickRandom(candidates, rng);
}

function intersect(primary, secondary) {
  if (!secondary.length) return primary;
  const allowed = new Set(secondary);
  const overlap = primary.filter((cell) => allowed.has(cell));
  return overlap.length > 0 ? overlap : primary;
}

function chooseUnbeatableMove(board, aiMark, rng) {
  const winning = findWinningMoves(board, aiMark);
  if (winning.length > 0) return chooseFrom(winning, rng);

  const blocking = findBlockingMoves(board, opponentMark(aiMark));
  if (blocking.length > 0) return chooseFrom(blocking, rng);

  const opening = chooseOpeningMove(board, 'unbeatable', rng);
  if (opening !== null) return opening;

  let candidates = getOptimalMoves(board, aiMark);

  if (isOppositeCornerTrap(board, aiMark)) {
    candidates = intersect(candidates, oppositeCornerReplies(board));
  }

  const forks = findForkMoves(board, aiMark);
  candidates = intersect(candidates, forks);

  const forkBlocks = findForkBlocks(board, aiMark);
  candidates = intersect(candidates, forkBlocks);

  return chooseFrom(candidates, rng);
}

function chooseMediumMove(board, aiMark, rng) {
  const opponent = opponentMark(aiMark);
  const winning = findWinningMoves(board, aiMark);
  if (winning.length > 0) return chooseFrom(winning, rng);

  const blocking = findBlockingMoves(board, opponent);
  if (blocking.length > 0) return chooseFrom(blocking, rng);

  const opening = chooseOpeningMove(board, 'medium', rng);
  if (opening !== null) return opening;

  const forks = findForkMoves(board, aiMark);
  if (forks.length > 0) return chooseFrom(forks, rng);

  const forkBlocks = findForkBlocks(board, aiMark);
  if (forkBlocks.length > 0 && rng() < 0.85) {
    return chooseFrom(forkBlocks, rng);
  }

  if (rng() < 0.7) {
    return chooseFrom(getOptimalMoves(board, aiMark), rng);
  }

  const positional = getBestHeuristicMoves(board, aiMark)
    .filter((cell) => !findWinningMoves(cloneAfterMove(board, cell, aiMark) || board, opponent).length);
  if (positional.length > 0) return chooseFrom(positional, rng);

  return chooseFrom(getAvailableMoves(board), rng);
}

function chooseEasyMove(board, aiMark, rng) {
  const opponent = opponentMark(aiMark);
  const winning = findWinningMoves(board, aiMark);
  if (winning.length > 0) return chooseFrom(winning, rng);

  const blocking = findBlockingMoves(board, opponent);
  if (blocking.length > 0 && rng() < 0.5) {
    return chooseFrom(blocking, rng);
  }

  const opening = chooseOpeningMove(board, 'easy', rng);
  if (opening !== null) return opening;

  if (rng() < 0.35) {
    const forks = findForkMoves(board, aiMark);
    if (forks.length > 0) return chooseFrom(forks, rng);
  }

  if (rng() < 0.4) {
    return chooseFrom(getBestHeuristicMoves(board, aiMark), rng);
  }

  return chooseFrom(getAvailableMoves(board), rng);
}

export function getBestMove(board, aiMark, rng = Math.random) {
  return chooseUnbeatableMove(board, aiMark, rng);
}

export function getUnbeatableMoves(board, aiMark) {
  const moves = getAvailableMoves(board);
  if (moves.length === 0) return [];

  const winning = findWinningMoves(board, aiMark);
  if (winning.length > 0) return winning;

  const blocking = findBlockingMoves(board, opponentMark(aiMark));
  if (blocking.length > 0) return blocking;

  if (occupiedCount(board) === 0) return [...STRONG_OPENINGS];

  let candidates = getOptimalMoves(board, aiMark);

  if (isOppositeCornerTrap(board, aiMark)) {
    candidates = intersect(candidates, oppositeCornerReplies(board));
  }

  const forks = findForkMoves(board, aiMark);
  candidates = intersect(candidates, forks);

  const forkBlocks = findForkBlocks(board, aiMark);
  candidates = intersect(candidates, forkBlocks);

  return candidates;
}

export function chooseAiMove(board, aiMark, difficulty = 'unbeatable', rng = Math.random) {
  const level = String(difficulty || 'unbeatable').toLowerCase();
  const moves = getAvailableMoves(board);
  if (moves.length === 0) return null;

  if (level === 'easy') return chooseEasyMove(board, aiMark, rng);
  if (level === 'medium') return chooseMediumMove(board, aiMark, rng);
  return chooseUnbeatableMove(board, aiMark, rng);
}

export function getAiThinkDelay(rng = Math.random) {
  const span = AI_THINK_DELAY_MAX_MS - AI_THINK_DELAY_MIN_MS;
  return AI_THINK_DELAY_MIN_MS + Math.floor(rng() * (span + 1));
}
