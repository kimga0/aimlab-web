import { useEffect, useRef, useState } from 'react'
import { GridshotEngine } from '../game/engine'
import { initAudio, setVolume } from '../game/sounds'
import HUD from './HUD'
import ResultsOverlay from './ResultsOverlay'

export default function GameScreen({ settings, onExit, onRecord }) {
  const canvasRef = useRef(null)
  const engineRef = useRef(null)
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const [phase, setPhase] = useState('countdown')
  const [stats, setStats] = useState({
    hits: 0,
    misses: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    accuracy: 0,
    avgReaction: 0,
    lastReaction: 0,
    secondsLeft: settings.duration,
  })
  const [results, setResults] = useState(null)
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    initAudio()
    setVolume(settingsRef.current.volume)

    const engine = new GridshotEngine(canvasRef.current, {
      settings: settingsRef.current,
      onPhase: (p) => setPhase(p),
      onStats: (s) => setStats(s),
      onLockState: (v) => setLocked(v),
      onRoundEnd: (res) => {
        setResults(res)
        onRecord(res)
      },
    })
    engineRef.current = engine
    window.__engine = engine // 调试钩子（供“复制诊断”按钮与自动化测试读取）
    setLocked(engine.pointerLocked)
    engine.start()

    return () => {
      delete window.__engine
      engine.destroy()
      engineRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const restart = () => {
    setResults(null)
    engineRef.current?.start()
  }

  return (
    <div className="game-screen">
      <canvas ref={canvasRef} className="game-canvas" />
      {phase !== 'over' && (
        <HUD
          phase={phase}
          stats={stats}
          settings={settings}
          locked={locked}
          onExit={onExit}
        />
      )}
      {phase === 'over' && results && (
        <ResultsOverlay results={results} onRestart={restart} onExit={onExit} />
      )}
    </div>
  )
}
