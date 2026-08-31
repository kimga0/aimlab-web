export default function HUD({ phase, stats, settings, locked, onExit }) {
  const s = stats
  const mm = String(Math.floor(s.secondsLeft / 60)).padStart(2, '0')
  const ss = String(s.secondsLeft % 60).padStart(2, '0')

  const copyDiag = () => {
    const eng = window.__engine
    if (!eng || !eng.getDiagSummary) return
    const data = eng.getDiagSummary()
    const text = JSON.stringify(data)
    const done = () =>
      alert(
        `已复制诊断数据（${data.total} 条事件 / ${data.rejected.length} 条被过滤 / ${data.jumps.length} 条跳变）到剪贴板，请粘贴发给开发者。`,
      )
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, () => {
        prompt('复制以下诊断数据发给开发者：', text)
      })
    } else {
      prompt('复制以下诊断数据发给开发者：', text)
    }
  }

  return (
    <div className="hud">
      {settings.pointerLock && !locked && (
        <div className="hud-lock-hint">鼠标未锁定 — 点击画面重新锁定（Esc 会退出锁定）</div>
      )}

      <div className="hud-tl">
        <div className="hud-score">{s.score}</div>
        <div className="hud-sub">
          命中 {s.hits} · 未中 {s.misses}
        </div>
      </div>

      <div className="hud-tc">
        {phase === 'countdown' ? (
          <div className="hud-ready">准备…</div>
        ) : (
          <>
            <div className="hud-timer">
              {mm}:{ss}
            </div>
            <div className="hud-sub">{settings.duration}s 训练</div>
          </>
        )}
      </div>

      <div className="hud-tr">
        {s.combo > 1 && <div className="hud-combo">连击 ×{s.combo}</div>}
        <div className="hud-sub">最佳连击 ×{s.bestCombo}</div>
      </div>

      <div className="hud-bl">
        <div className="hud-sub">准确率 {(s.accuracy * 100).toFixed(1)}%</div>
        <div className="hud-sub">
          平均反应 {s.avgReaction ? `${Math.round(s.avgReaction)}ms` : '—'}
        </div>
        <div className="hud-sub">
          上次反应 {s.lastReaction ? `${Math.round(s.lastReaction)}ms` : '—'}
        </div>
      </div>

      <div className="hud-br">
        <div className="hud-sub">灵敏度 ×{settings.sensitivity.toFixed(2)}</div>
        <div className="hud-btns">
          <button className="btn-ghost hud-exit" onClick={copyDiag} title="复制近期输入事件诊断数据">
            诊断
          </button>
          <button className="btn-ghost hud-exit" onClick={onExit}>
            退出训练
          </button>
        </div>
      </div>
    </div>
  )
}
