export const EMPTY_BOARD = ['', '', '', '', '', '', '', '', ''];

export const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function cloneBoard(board) {
  return Array.isArray(board) ? [...board] : [...EMPTY_BOARD];
}

export function createEmptyBoard() {
  return [...EMPTY_BOARD];
}

export function isValidCell(cell) {
  return Number.isInteger(cell) && cell >= 0 && cell <= 8;
}

export function getAvailableMoves(board) {
  const moves = [];
  for (let i = 0; i < 9; i += 1) {
    if (!board[i]) moves.push(i);
  }
  return moves;
}

export function isBoardFull(board) {
  return board.every((cell) => cell === 'X' || cell === 'O');
}

export function evaluateBoard(board) {
  const squares = cloneBoard(board);

  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (squares[a] && squares[a] === squares[b] && squares[a] === squares[c]) {
      return {
        winner: squares[a],
        line,
        draw: false,
        over: true,
      };
    }
  }

  if (isBoardFull(squares)) {
    return {
      winner: null,
      line: null,
      draw: true,
      over: true,
    };
  }

  return {
    winner: null,
    line: null,
    draw: false,
    over: false,
  };
}

export function opponentMark(mark) {
  return mark === 'X' ? 'O' : 'X';
}

export function applyMove(board, cell, mark) {
  if (!isValidCell(cell)) {
    return { ok: false, error: 'Cell must be an integer from 0 to 8.' };
  }
  if (mark !== 'X' && mark !== 'O') {
    return { ok: false, error: 'Mark must be X or O.' };
  }

  const next = cloneBoard(board);
  if (next[cell]) {
    return { ok: false, error: 'That cell is already occupied.' };
  }

  next[cell] = mark;
  return {
    ok: true,
    board: next,
    evaluation: evaluateBoard(next),
  };
}
