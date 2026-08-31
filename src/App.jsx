import { useEffect, useState } from 'react'
import Menu from './components/Menu'
import GameScreen from './components/GameScreen'
import { loadSettings, saveSettings, loadHistory, saveHistory } from './lib/storage'
import { initAudio, setVolume, setEnabled } from './game/sounds'

export default function App() {
  const [screen, setScreen] = useState('menu') // menu | game
  const [settings, setSettings] = useState(loadSettings)
  const [history, setHistory] = useState(loadHistory)

  useEffect(() => saveSettings(settings), [settings])
  useEffect(() => saveHistory(history), [history])
  useEffect(() => {
    initAudio()
    setVolume(settings.volume)
    setEnabled(settings.soundEnabled)
  }, [settings.volume, settings.soundEnabled])

  const onChangeSettings = (patch) => setSettings((s) => ({ ...s, ...patch }))

  const onRecord = (res) =>
    setHistory((h) =>
      [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          date: new Date().toISOString(),
          ...res,
        },
        ...h,
      ].slice(0, 300),
    )

  const onClearHistory = () => setHistory([])

  return screen === 'menu' ? (
    <Menu
      settings={settings}
      onChangeSettings={onChangeSettings}
      history={history}
      onClearHistory={onClearHistory}
      onStart={() => setScreen('game')}
    />
  ) : (
    <GameScreen settings={settings} onExit={() => setScreen('menu')} onRecord={onRecord} />
  )
}
