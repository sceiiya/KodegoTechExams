const Scoreboard = ({ leftLabel, rightLabel, leftScore, rightScore, draws, onReset }) => {
  return (
    <section className="scoreboard" aria-label="Scoreboard">
      <div className="score-card">
        <span className="score-label">{leftLabel}</span>
        <strong>{leftScore}</strong>
      </div>
      <div className="score-card score-draws">
        <span className="score-label">Draws</span>
        <strong>{draws}</strong>
      </div>
      <div className="score-card">
        <span className="score-label">{rightLabel}</span>
        <strong>{rightScore}</strong>
      </div>
      {onReset ? (
        <button type="button" className="text-button score-reset" onClick={onReset}>
          Reset scores
        </button>
      ) : null}
    </section>
  );
};

export default Scoreboard;
