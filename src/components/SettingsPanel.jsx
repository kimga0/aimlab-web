import { useEffect, useState } from 'react'
import {
  GAMES,
  gameSensToTrainer,
  trainerToGameSens,
  equivalentSens,
  round3,
} from '../lib/sensitivity'

const GAME_CHOICES = [
  { id: 'custom', label: '自定义' },
  { id: 'cs2', label: 'CS2' },
  { id: 'delta', label: '三角洲' },
  { id: 'valorant', label: '瓦洛兰特' },
]

const CROSSHAIR_STYLES = [
  { value: 'cross', label: '十字' },
  { value: 'dot', label: '圆点' },
  { value: 'circle', label: '圆圈' },
]

const COLOR_SWATCHES = ['#00e5ff', '#ff4d6d', '#ffffff', '#7dff9a', '#ffd166']

const TARGET_PRESETS = [5, 8, 12, 16, 20]

const BACKGROUNDS = [
  { id: 'grid', label: '透视网格' },
  { id: 'starfield', label: '星空' },
  { id: 'glow', label: '光晕' },
]

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v))
}

// 数值输入框：支持直接键入，失焦/回车时钳制并提交
function NumberField({ value, min, max, step, onCommit, ariaLabel }) {
  const [text, setText] = useState(String(value))
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) setText(String(value))
  }, [value, focused])

  const commit = () => {
    const v = Number(text)
    if (Number.isFinite(v)) onCommit(clamp(v, min, max))
    else setText(String(value))
  }

  return (
    <input
      type="number"
      className="num-input"
      min={min}
      max={max}
      step={step}
      aria-label={ariaLabel}
      value={text}
      onFocus={() => setFocused(true)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        commit()
        setFocused(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit()
          e.target.blur()
        }
      }}
    />
  )
}

export default function SettingsPanel({ settings, onChange }) {
  const set = (patch) => onChange(patch)
  const gameCfg = settings.aimGame !== 'custom' ? GAMES[settings.aimGame] : null

  const switchGame = (id) => {
    if (id === 'custom') {
      set({ aimGame: 'custom' })
      return
    }
    const cfg = GAMES[id]
    // 保持当前训练器手感不变，反算新游戏的等效灵敏度
    const gs = clamp(round3(trainerToGameSens(id, settings.sensitivity)), cfg.min, cfg.max)
    set({ aimGame: id, gameSens: gs })
  }

  const changeGameSens = (gs) => {
    set({ gameSens: gs, sensitivity: round3(gameSensToTrainer(settings.aimGame, gs)) })
  }

  return (
    <section className="card">
      <h2>设置</h2>

      <div className="field">
        <label>灵敏度对标</label>
        <div className="chips">
          {GAME_CHOICES.map((g) => (
            <button
              key={g.id}
              className={settings.aimGame === g.id ? 'chip active' : 'chip'}
              onClick={() => switchGame(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>

        {settings.aimGame === 'custom' ? (
          <>
            <label>
              鼠标灵敏度 <span className="val">×{settings.sensitivity.toFixed(2)}</span>
            </label>
            <div className="sens-row">
              <input
                type="range"
                min="0.1"
                max="5"
                step="0.05"
                value={settings.sensitivity}
                onChange={(e) => set({ sensitivity: Number(e.target.value) })}
              />
              <NumberField
                value={settings.sensitivity}
                min={0.1}
                max={5}
                step={0.01}
                onCommit={(v) => set({ sensitivity: v })}
                ariaLabel="训练器灵敏度数值"
              />
            </div>
          </>
        ) : (
          <>
            <label>
              {gameCfg.name} 游戏内灵敏度{' '}
              <span className="val">{settings.gameSens.toFixed(2)}</span>
            </label>
            <div className="sens-row">
              <input
                type="range"
                min={gameCfg.min}
                max={gameCfg.max}
                step={gameCfg.step}
                value={settings.gameSens}
                onChange={(e) => changeGameSens(Number(e.target.value))}
              />
              <NumberField
                value={settings.gameSens}
                min={gameCfg.min}
                max={gameCfg.max}
                step={gameCfg.step}
                onCommit={(v) => changeGameSens(v)}
                ariaLabel={`${gameCfg.name} 游戏内灵敏度数值`}
              />
            </div>
            <div className="sens-equivalents">
              {equivalentSens(settings.aimGame, settings.gameSens).map((eq) => (
                <span key={eq.id}>
                  {eq.name} {round3(eq.sens).toFixed(2)}
                </span>
              ))}
            </div>
          </>
        )}
        <div className="hint">
          训练器灵敏度 ×{settings.sensitivity.toFixed(2)} · CS2 按常用 4:3
          画面（90° 视场角）换算，三角洲 / 瓦洛兰特按 16:9（106.26°）；游戏内
          三角洲 = CS2，瓦洛兰特 ≈ CS2 × 0.314
        </div>
      </div>

      <div className="field">
        <label>准星样式</label>
        <div className="chips">
          {CROSSHAIR_STYLES.map((s) => (
            <button
              key={s.value}
              className={settings.crosshairStyle === s.value ? 'chip active' : 'chip'}
              onClick={() => set({ crosshairStyle: s.value })}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label>准星颜色</label>
        <div className="swatches">
          {COLOR_SWATCHES.map((c) => (
            <button
              key={c}
              className={settings.crosshairColor === c ? 'swatch active' : 'swatch'}
              style={{ background: c }}
              onClick={() => set({ crosshairColor: c })}
            />
          ))}
          <input
            type="color"
            className="swatch custom"
            value={settings.crosshairColor}
            onChange={(e) => set({ crosshairColor: e.target.value })}
            title="自定义颜色"
          />
        </div>
      </div>

      <div className="field">
        <label>
          准星大小 <span className="val">{settings.crosshairSize}px</span>
        </label>
        <input
          type="range"
          min="12"
          max="44"
          step="1"
          value={settings.crosshairSize}
          onChange={(e) => set({ crosshairSize: Number(e.target.value) })}
        />
      </div>

      <div className="field">
        <label>
          目标大小 <span className="val">半径 {settings.targetRadius}px</span>
        </label>
        <input
          type="range"
          min="12"
          max="36"
          step="1"
          value={settings.targetRadius}
          onChange={(e) => set({ targetRadius: Number(e.target.value) })}
        />
      </div>

      <div className="field">
        <label>
          同时目标数 <span className="val">{settings.activeTargets} 个</span>
        </label>
        <div className="chips">
          {TARGET_PRESETS.map((n) => (
            <button
              key={n}
              className={settings.activeTargets === n ? 'chip active' : 'chip'}
              onClick={() => set({ activeTargets: n })}
            >
              {n} 个
            </button>
          ))}
        </div>
        <input
          type="range"
          min="3"
          max="30"
          step="1"
          value={settings.activeTargets}
          onChange={(e) => set({ activeTargets: Number(e.target.value) })}
        />
      </div>

      <div className="field">
        <label>背景</label>
        <div className="chips">
          {BACKGROUNDS.map((b) => (
            <button
              key={b.id}
              className={settings.background === b.id ? 'chip active' : 'chip'}
              onClick={() => set({ background: b.id })}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label>音效</label>
        <button
          className={`toggle ${settings.soundEnabled ? 'on' : ''}`}
          onClick={() => set({ soundEnabled: !settings.soundEnabled })}
        >
          {settings.soundEnabled ? '开' : '关'}
        </button>
      </div>

      <div className="field">
        <label>
          音量 <span className="val">{settings.volume}%</span>
        </label>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={settings.volume}
          disabled={!settings.soundEnabled}
          onChange={(e) => set({ volume: Number(e.target.value) })}
        />
      </div>

      <div className="field">
        <label>
          指针锁定 <span className="hint">无边界移动，需浏览器授权</span>
        </label>
        <button
          className={`toggle ${settings.pointerLock ? 'on' : ''}`}
          onClick={() => set({ pointerLock: !settings.pointerLock })}
        >
          {settings.pointerLock ? '开' : '关'}
        </button>
      </div>
    </section>
  )
}
