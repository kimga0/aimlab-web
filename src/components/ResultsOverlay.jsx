export default function ResultsOverlay({ results, onRestart, onExit }) {
  const r = results

  return (
    <div className="overlay">
      <div className="card results-card">
        <div className="results-title">训练完成</div>
        <div className="results-score">{r.score}</div>
        <div className="results-score-label">得分</div>

        <div className="results-grid">
          <div>
            <span>命中</span>
            <b>{r.hits}</b>
          </div>
          <div>
            <span>未命中</span>
            <b>{r.misses}</b>
          </div>
          <div>
            <span>准确率</span>
            <b>{(r.accuracy * 100).toFixed(1)}%</b>
          </div>
          <div>
            <span>平均反应</span>
            <b>{r.avgReaction ? `${Math.round(r.avgReaction)}ms` : '—'}</b>
          </div>
          <div>
            <span>最快反应</span>
            <b>{r.bestReaction ? `${Math.round(r.bestReaction)}ms` : '—'}</b>
          </div>
          <div>
            <span>最佳连击</span>
            <b>×{r.bestCombo}</b>
          </div>
        </div>

        <div className="results-actions">
          <button className="btn-primary" onClick={onRestart}>
            再来一局
          </button>
          <button className="btn-ghost" onClick={onExit}>
            返回菜单
          </button>
        </div>
      </div>
    </div>
  )
}
