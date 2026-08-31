import { useMemo } from 'react'

export default function StatsPanel({ history, onClear }) {
  const summary = useMemo(() => {
    if (!history.length) return null
    const total = history.length
    const bestScore = Math.max(...history.map((h) => h.score))
    const avgAcc = history.reduce((a, h) => a + h.accuracy, 0) / total
    const reactions = history.flatMap((h) => (h.bestReaction ? [h.bestReaction] : []))
    const fastest = reactions.length ? Math.min(...reactions) : 0
    return { total, bestScore, avgAcc, fastest }
  }, [history])

  const bestByDuration = useMemo(() => {
    const map = {}
    for (const h of history) {
      if (!map[h.duration] || h.score > map[h.duration].score) map[h.duration] = h
    }
    return Object.entries(map).sort((a, b) => Number(a[0]) - Number(b[0]))
  }, [history])

  return (
    <section className="card stats-card">
      <h2>战绩统计</h2>

      {!history.length ? (
        <p className="empty">还没有训练记录，去完成一局 Gridshot 吧！</p>
      ) : (
        <>
          <div className="stat-grid">
            <div>
              <span>总训练</span>
              <b>{summary.total} 局</b>
            </div>
            <div>
              <span>最高得分</span>
              <b>{summary.bestScore}</b>
            </div>
            <div>
              <span>平均准确率</span>
              <b>{(summary.avgAcc * 100).toFixed(1)}%</b>
            </div>
            <div>
              <span>最快反应</span>
              <b>{summary.fastest ? `${Math.round(summary.fastest)}ms` : '—'}</b>
            </div>
          </div>

          {bestByDuration.length > 0 && (
            <div className="field">
              <label>各时长最佳</label>
              <div className="best-list">
                {bestByDuration.map(([dur, h]) => (
                  <div key={dur} className="best-item">
                    <span>{dur}s</span>
                    <b>{h.score}</b>
                    <em>{(h.accuracy * 100).toFixed(0)}%</em>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <label>最近记录</label>
            <div className="history-table">
              <div className="ht-row ht-head">
                <span>时间</span>
                <span>时长</span>
                <span>得分</span>
                <span>命中</span>
                <span>准确率</span>
                <span>平均反应</span>
                <span>连击</span>
              </div>
              {history.map((h) => (
                <div className="ht-row" key={h.id}>
                  <span className="ht-date">
                    {new Date(h.date).toLocaleString('zh-CN', {
                      month: '2-digit',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <span>{h.duration}s</span>
                  <span className="ht-score">{h.score}</span>
                  <span>{h.hits}</span>
                  <span>{(h.accuracy * 100).toFixed(0)}%</span>
                  <span>{h.avgReaction ? `${Math.round(h.avgReaction)}ms` : '—'}</span>
                  <span>×{h.bestCombo}</span>
                </div>
              ))}
            </div>
          </div>

          <button
            className="btn-ghost btn-danger"
            onClick={() => {
              if (window.confirm('确定清空所有训练记录？')) onClear()
            }}
          >
            清空记录
          </button>
        </>
      )}
    </section>
  )
}
