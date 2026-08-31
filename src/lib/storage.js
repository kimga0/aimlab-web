export const DEFAULT_SETTINGS = {
  // 鼠标灵敏度（训练器有效灵敏度：像素/鼠标计数）
  sensitivity: 1.0,
  // 灵敏度对标游戏：custom | cs2 | delta | valorant
  aimGame: 'custom',
  // 所选对标游戏内的灵敏度（用于换算）
  gameSens: 1.0,
  // 准星样式：cross | dot | circle
  crosshairStyle: 'cross',
  crosshairColor: '#00e5ff',
  crosshairSize: 26,
  // 目标半径（px，实际会随窗口自适应缩小）
  targetRadius: 20,
  // 训练时长（秒）
  duration: 60,
  // 音效
  soundEnabled: true,
  volume: 70,
  // 指针锁定：提供无边界鼠标移动
  pointerLock: false,
  // 3D 背景：grid | starfield | glow
  background: 'grid',
  // 网格与同时目标数
  gridCols: 8,
  gridRows: 5,
  activeTargets: 12,
}

export const HISTORY_KEY = 'aimlab-web.history'
export const SETTINGS_KEY = 'aimlab-web.settings'

export function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    /* ignore */
  }
}

export function loadHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

export function saveHistory(history) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  } catch {
    /* ignore */
  }
}
