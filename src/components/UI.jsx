import React from "react";

export function HUD({ score, best, running, gameOver, onReset, onPauseToggle, onFlap, onShowLeaderboard }) {
  return (
    <div className="hud-overlay">
      {/* Top bar */}
      <div className="hud-topbar">
        <div className="hud-badge">
          <span className="hud-label">Best:</span> {best}
        </div>
      </div>

      {/* Center overlays */}
    
      {/* Bottom buttons */}
      <div className="hud-bottom">
        <button onClick={onPauseToggle} className="hud-button hud-button-round">
          {running ? "Pause" : "Resume"}
        </button>
        <button onClick={onReset} className="hud-button hud-button-round">Reset</button>
        <button onClick={onFlap} className="hud-button hud-button-round">Flap</button>
        <button onClick={onShowLeaderboard} className="hud-button hud-button-round">🏆</button>
      </div>
    </div>
  );
}

export function Leaderboard({ leaderboard, onClose, currentPlayerId }) {
  return (
    <div className="leaderboard-overlay">
      <div className="leaderboard-panel">
        <div className="leaderboard-header">
          <h2>🏆 Top Scores</h2>
          <button onClick={onClose} className="leaderboard-close">✕</button>
        </div>
        <div className="leaderboard-content">
          {leaderboard.length === 0 ? (
            <p className="leaderboard-empty">No scores yet. Be the first!</p>
          ) : (
            <ol className="leaderboard-list">
              {leaderboard.map((entry, index) => (
                <li 
                  key={entry.id} 
                  className={`leaderboard-item ${entry.playerId === currentPlayerId ? 'leaderboard-item-current' : ''}`}
                >
                  <span className="leaderboard-rank">#{index + 1}</span>
                  <span className="leaderboard-player">{entry.playerId}</span>
                  <span className="leaderboard-score">{entry.score}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
