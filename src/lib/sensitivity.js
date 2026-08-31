// 灵敏度对标换算：以"每鼠标计数转动的角度"(yaw 常量) 为基准
// 已知数据：
//   CS2 yaw = 0.022；瓦洛兰特 yaw = 0.07（约为 CS2 的 1/3.18）；
//   三角洲行动 yaw = 0.022（与 CS2 1:1 换算）
// 换算思路：把训练器屏幕视为水平视场角 FOV_H 的"虚拟游戏"，
// 令 1 个鼠标计数在游戏内转动的角度，与在训练器内移动的像素占比一致：
//   训练器灵敏度 = yaw × 游戏灵敏度 × 参考宽度 / 水平视场角(FOV_H)
// 其中水平视场角取决于各游戏的画面比例：
//   CS2 的 FOV 设置(默认 90)即 4:3 下的水平视场角，CS 玩家常用 4:3 → 90°
//   三角洲行动 / 瓦洛兰特 按 16:9 默认 → 106.26°
export const GAMES = {
  cs2: {
    id: 'cs2',
    name: 'CS2',
    yaw: 0.022,
    // CS 默认 FOV=90，即 4:3 画面比例下的水平视场角（常用）
    fovH: 90,
    min: 0.05,
    max: 10,
    step: 0.01,
    default: 1.0,
  },
  delta: {
    id: 'delta',
    name: '三角洲行动',
    yaw: 0.022,
    // 16:9 默认画面比例（90° 垂直视场角折算）
    fovH: 106.26,
    min: 0.05,
    max: 10,
    step: 0.01,
    default: 1.0,
  },
  valorant: {
    id: 'valorant',
    name: '瓦洛兰特',
    yaw: 0.07,
    // 16:9 默认画面比例
    fovH: 106.26,
    min: 0.01,
    max: 5,
    step: 0.01,
    default: 0.318,
  },
}

export const REF_WIDTH = 1920 // 参考分辨率宽度
export const REF_FOV_H = 106.26 // 默认参考水平视场角（16:9，垂直 90°）

export function round3(v) {
  return Math.round(v * 1000) / 1000
}

// 游戏内灵敏度 → 训练器灵敏度
export function gameSensToTrainer(game, sens) {
  const g = GAMES[game]
  if (!g) return sens
  return (g.yaw * sens * REF_WIDTH) / g.fovH
}

// 训练器灵敏度 → 游戏内灵敏度（反向换算，用于切换游戏时保持手感不变）
export function trainerToGameSens(game, trainerSens) {
  const g = GAMES[game]
  if (!g) return trainerSens
  return (trainerSens * g.fovH) / (g.yaw * REF_WIDTH)
}

// 给定某游戏的灵敏度，计算其它游戏的等效灵敏度（同一鼠标移动距离 → 同一转动角度，
// 即通用的 cm/360 换算，与画面比例无关）
export function equivalentSens(game, sens) {
  const g = GAMES[game]
  if (!g) return []
  return Object.entries(GAMES)
    .filter(([id]) => id !== game)
    .map(([id, cfg]) => ({ id, name: cfg.name, sens: (sens * g.yaw) / cfg.yaw }))
}
