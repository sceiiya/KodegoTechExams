import {
  applyMove,
  evaluateBoard,
  getAvailableMoves,
  opponentMark,
} from './gameLogic.js';

function randomMove(board, rng = Math.random) {
  const moves = getAvailableMoves(board);
  if (moves.length === 0) return null;
  return moves[Math.floor(rng() * moves.length)];
}

function findWinningMove(board, mark) {
  for (const cell of getAvailableMoves(board)) {
    const result = applyMove(board, cell, mark);
    if (result.ok && result.evaluation.winner === mark) {
      return cell;
    }
  }
  return null;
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

export function getBestMove(board, aiMark) {
  const moves = getAvailableMoves(board);
  if (moves.length === 0) return null;

  let bestScore = -Infinity;
  let bestMove = moves[0];

  for (const cell of moves) {
    const next = applyMove(board, cell, aiMark).board;
    const score = minimax(next, opponentMark(aiMark), aiMark, 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      bestMove = cell;
    }
  }

  return bestMove;
}

export function chooseAiMove(board, aiMark, difficulty = 'unbeatable', rng = Math.random) {
  const level = String(difficulty || 'unbeatable').toLowerCase();
  const humanMark = opponentMark(aiMark);

  if (level === 'easy') {
    return randomMove(board, rng);
  }

  if (level === 'medium') {
    const winning = findWinningMove(board, aiMark);
    if (winning !== null) return winning;

    const blocking = findWinningMove(board, humanMark);
    if (blocking !== null && rng() < 0.75) return blocking;

    if (rng() < 0.45) {
      const smart = getBestMove(board, aiMark);
      if (smart !== null) return smart;
    }

    return randomMove(board, rng);
  }

  return getBestMove(board, aiMark);
}
