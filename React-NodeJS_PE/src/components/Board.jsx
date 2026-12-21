const Board = ({ board, winningLine, disabled, onPlay, turn }) => {
  return (
    <div className={`board ${turn ? `board-turn-${turn.toLowerCase()}` : ''}`} role="grid" aria-label="Tic-Tac-Toe board">
      {board.map((value, index) => {
        const winning = Array.isArray(winningLine) && winningLine.includes(index);
        return (
          <button
            key={index}
            type="button"
            className={`square ${value ? `mark-${value.toLowerCase()}` : ''} ${winning ? 'winning' : ''}`}
            onClick={() => onPlay(index)}
            disabled={disabled || Boolean(value)}
            aria-label={value ? `Cell ${index + 1}, ${value}` : `Cell ${index + 1}, empty`}
          >
            {value}
          </button>
        );
      })}
    </div>
  );
};

export default Board;
