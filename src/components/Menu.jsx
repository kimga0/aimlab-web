import SettingsPanel from './SettingsPanel'
import StatsPanel from './StatsPanel'

export default function Menu({ settings, onChangeSettings, history, onClearHistory, onStart }) {
  return (
    <div className="menu">
      <header className="menu-header">
        <h1 className="logo">
          AIM<span>LAB</span> <em>WEB</em>
        </h1>
        <p className="tagline">Gridshot 网格射击训练 · 提升你的瞄准精度与反应速度</p>
      </header>

      <div className="menu-cols">
        <section className="card train-card">
          <h2>开始训练</h2>
          <div className="mode-card">
            <div className="mode-icon">◎</div>
            <div>
              <div className="mode-name">Gridshot 终极</div>
              <div className="mode-desc">
                目标在画面内随机出现，点击命中即刷新。连续命中获得连击，60
                秒内打出的分数越高越好。更多模式开发中…
              </div>
            </div>
          </div>
          <div className="field">
            <label>训练时长</label>
            <div className="chips">
              {[30, 60, 90, 120].map((d) => (
                <button
                  key={d}
                  className={settings.duration === d ? 'chip active' : 'chip'}
                  onClick={() => onChangeSettings({ duration: d })}
                >
                  {d}s
                </button>
              ))}
            </div>
          </div>
          <button className="btn-primary btn-start" onClick={onStart}>
            开始训练 →
          </button>
        </section>

        <SettingsPanel settings={settings} onChange={onChangeSettings} />
        <StatsPanel history={history} onClear={onClearHistory} />
      </div>
    </div>
  )
}
