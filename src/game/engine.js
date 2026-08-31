// Gridshot 网格射击引擎：负责 Canvas 渲染、鼠标移动（灵敏度）、命中判定与计时
import { sounds } from './sounds'

const TAU = Math.PI * 2

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v))
}

export class GridshotEngine {
  constructor(canvas, opts) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.settings = opts.settings
    this.onStats = opts.onStats || (() => {})
    this.onRoundEnd = opts.onRoundEnd || (() => {})
    this.onPhase = opts.onPhase || (() => {})
    this.onLockState = opts.onLockState || (() => {})

    this.phase = 'idle' // idle | countdown | playing | over
    this.rafId = 0
    this.lastTs = 0
    this.width = 0
    this.height = 0

    this.crosshair = { x: 0, y: 0 }
    this.targets = []
    this.particles = []
    this.missFlash = null
    this.goFlashAt = 0
    this.countdownValue = 0
    this.countdownTimer = null
    this.roundStartTs = 0
    this.lastTickSecond = -1
    // 点击时间戳与指针锁定状态（用于过滤 Chromium 点击后的假位移）
    this.lastClickTs = -1000
    this.pointerLocked = false
    // 输入诊断缓冲（排查瞬移问题用）
    this.diag = []
    this.lastMoveMag = 0
    // 星空背景星星
    this.stars = []
    // 孤立尖峰检测：大位移挂起等待下一个事件判断（真实甩枪为连续事件，假位移为孤立尖峰）
    this.pendingMove = null
    // 帧间跳变检测
    this.lastFrameX = 0
    this.lastFrameY = 0
    this.lastCrosshairCause = 'init'

    this.stats = {
      hits: 0,
      misses: 0,
      score: 0,
      combo: 0,
      bestCombo: 0,
      reactions: [],
      lastReaction: 0,
      secondsLeft: 0,
    }

    this._onResize = () => this.resize()
    this._onMouseMove = (e) => this.onMouseMove(e)
    this._onMouseDown = (e) => this.onMouseDown(e)
    this._onMouseUp = () => {
      this.lastClickTs = performance.now()
    }
    this._onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas
      this.onLockState(this.pointerLocked)
    }
    this._onCtxMenu = (e) => e.preventDefault()

    window.addEventListener('resize', this._onResize)
    window.addEventListener('mousemove', this._onMouseMove)
    window.addEventListener('mouseup', this._onMouseUp)
    document.addEventListener('pointerlockchange', this._onPointerLockChange)
    canvas.addEventListener('mousedown', this._onMouseDown)
    canvas.addEventListener('contextmenu', this._onCtxMenu)

    this.resize()
    this.crosshair.x = this.width / 2
    this.crosshair.y = this.height / 2
    this.rafId = requestAnimationFrame((t) => this.loop(t))
  }

  // ---------- 布局 ----------
  resize() {
    const rect = this.canvas.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    this.width = rect.width
    this.height = rect.height
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr))
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr))
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.clampCrosshair()
    this.targetRadius = this.computeRadius()
    this.initStars()
  }

  get playMargins() {
    const w = this.width
    const h = this.height
    return {
      marginX: Math.max(70, w * 0.06),
      marginY: Math.max(112, h * 0.1),
    }
  }

  computeRadius() {
    const w = this.width
    const h = this.height
    return Math.max(6, Math.min(this.settings.targetRadius, w * 0.035, h * 0.05))
  }

  // ---------- 回合流程 ----------
  start() {
    if (this.countdownTimer) clearInterval(this.countdownTimer)
    this.resetRound()
    this.phase = 'countdown'
    this.countdownValue = 3
    this.onPhase('countdown')
    sounds.count()
    this.countdownTimer = setInterval(() => {
      this.countdownValue -= 1
      if (this.countdownValue > 0) {
        sounds.count()
      } else {
        clearInterval(this.countdownTimer)
        this.countdownTimer = null
        this.beginPlaying()
      }
    }, 1000)
    if (this.settings.pointerLock) {
      try {
        const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock()
        if (p && p.catch) p.catch(() => {})
      } catch {
        /* 浏览器不支持或被拒绝时退回相对移动 */
      }
    }
  }

  resetRound() {
    this.targets = []
    this.particles = []
    this.missFlash = null
    this.goFlashAt = 0
    this.roundStartTs = 0
    this.lastTickSecond = -1
    this.stats = {
      hits: 0,
      misses: 0,
      score: 0,
      combo: 0,
      bestCombo: 0,
      reactions: [],
      lastReaction: 0,
      secondsLeft: this.settings.duration,
    }
    this.crosshair.x = this.width / 2
    this.crosshair.y = this.height / 2
    this.lastCrosshairCause = 'reset'
    this.diag.push({ t: Math.round(performance.now()), type: 'reset', ok: 1 })
    if (this.diag.length > 500) this.diag.shift()
  }

  beginPlaying() {
    this.phase = 'playing'
    this.roundStartTs = performance.now()
    this.goFlashAt = performance.now()
    this.onPhase('playing')
    sounds.go()
    this.spawnTargets(this.settings.activeTargets)
    this.pushStats()
  }

  // 随机生成目标位置：与已有目标保持最小间距，避免相互重叠
  randomSpawnPosition() {
    const r = this.targetRadius
    const minDist = r * 2.4
    const { marginX, marginY } = this.playMargins
    const minX = marginX + r
    const maxX = this.width - marginX - r
    const minY = marginY + r
    const maxY = this.height - marginY - r
    if (maxX <= minX || maxY <= minY) {
      return { x: this.width / 2, y: this.height / 2 }
    }
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = minX + Math.random() * (maxX - minX)
      const y = minY + Math.random() * (maxY - minY)
      let ok = true
      for (const t of this.targets) {
        const dx = t.x - x
        const dy = t.y - y
        if (dx * dx + dy * dy < minDist * minDist) {
          ok = false
          break
        }
      }
      if (ok) return { x, y }
    }
    // 兜底：密集情况下允许少量重叠
    return {
      x: minX + Math.random() * (maxX - minX),
      y: minY + Math.random() * (maxY - minY),
    }
  }

  spawnTargets(count) {
    for (let i = 0; i < count; i++) {
      const p = this.randomSpawnPosition()
      this.targets.push({ x: p.x, y: p.y, spawnAt: performance.now() })
    }
  }

  // ---------- 输入 ----------
  onMouseMove(e) {
    if (this.phase !== 'countdown' && this.phase !== 'playing') return
    if (typeof e.movementX !== 'number') {
      // 兜底：不支持 movementX 时使用绝对坐标
      const rect = this.canvas.getBoundingClientRect()
      this.crosshair.x = e.clientX - rect.left
      this.crosshair.y = e.clientY - rect.top
      this.clampCrosshair()
      this.lastCrosshairCause = 'abs'
      return
    }
    const now = performance.now()
    const sinceClick = now - this.lastClickTs
    const mx = e.movementX
    const my = e.movementY
    const mag = Math.hypot(mx, my)

    // 假位移过滤：只拦截“异常大”的位移，绝不误伤正常移动。
    //   1) 点击后短暂窗口内的大位移（>60px）视为点击假位移（小位移放行，保证快速连点流畅）；
    //   2) 非锁定模式下，单事件位移超过屏幕短边 60%（至少 150px）视为异常尖峰
    //      （锁定模式是原始鼠标计数，可能远大于像素，不做此上限，交给孤立尖峰判定）；
    //   3) 大于 120px 的位移先挂起，等下一个事件做“孤立尖峰”判定：
    //      真实甩枪是连续多个大事件（下一个事件也大）→ 放行；
    //      假位移是单个孤立尖峰（下一个事件立即变小）→ 丢弃。
    let rejected = false
    if (this.pointerLocked) {
      if (sinceClick < 40 && mag > 60) rejected = true
    } else {
      if (sinceClick < 90 && mag > 60) {
        rejected = true
      } else {
        const cap = Math.max(150, Math.min(this.width, this.height) * 0.6)
        if (mag > cap) rejected = true
      }
    }
    if (rejected) {
      this.recordDiag('move', mx, my, sinceClick, false)
      return
    }
    if (mag > 120) {
      this.settlePending(mag)
      this.pendingMove = { mx, my, sinceClick, prevMag: this.lastMoveMag, t: now }
      return
    }
    // 小位移立即应用
    this.settlePending(mag)
    this.applyMove(mx, my, sinceClick)
  }

  // 用“下一个事件”判定挂起的大位移是否为孤立尖峰
  settlePending(nextMag) {
    const p = this.pendingMove
    if (!p) return
    this.pendingMove = null
    const pMag = Math.hypot(p.mx, p.my)
    const isolated = pMag > p.prevMag * 5 + 120 && pMag > nextMag * 5 + 120
    if (isolated) {
      this.recordDiag('move', p.mx, p.my, p.sinceClick, false)
    } else {
      this.applyMove(p.mx, p.my, p.sinceClick)
    }
  }

  applyMove(mx, my, sinceClick) {
    this.recordDiag('move', mx, my, sinceClick, true)
    const s = this.settings.sensitivity
    this.crosshair.x += mx * s
    this.crosshair.y += my * s
    this.clampCrosshair()
    this.lastMoveMag = Math.hypot(mx, my)
    this.lastCrosshairCause = 'move'
  }

  // 记录输入事件到诊断缓冲（供“复制诊断”按钮导出，排查假位移）
  recordDiag(type, mx, my, sinceClick, accepted) {
    this.diag.push({
      t: Math.round(performance.now()),
      type,
      mx: Math.round(mx || 0),
      my: Math.round(my || 0),
      sc: Math.round(sinceClick || 0),
      x: Math.round(this.crosshair.x),
      y: Math.round(this.crosshair.y),
      ok: accepted ? 1 : 0,
    })
    if (this.diag.length > 500) this.diag.shift()
  }

  // 导出诊断摘要：被拒绝事件 / 被放行的大位移 / 帧间跳变 / 最新事件
  getDiagSummary() {
    const rejected = this.diag.filter((d) => d.type === 'move' && !d.ok)
    const bigAccepted = this.diag.filter(
      (d) => d.type === 'move' && d.ok && Math.hypot(d.mx, d.my) > 100,
    )
    const jumps = this.diag.filter((d) => d.type === 'jump')
    return {
      phase: this.phase,
      width: this.width,
      height: this.height,
      total: this.diag.length,
      rejected: rejected.slice(-15),
      bigAccepted: bigAccepted.slice(-15),
      jumps: jumps.slice(-15),
      recent: this.diag.slice(-15),
    }
  }

  clampCrosshair() {
    this.crosshair.x = clamp(this.crosshair.x, 0, this.width)
    this.crosshair.y = clamp(this.crosshair.y, 0, this.height)
  }

  onMouseDown(e) {
    if (e.button !== 0) return
    this.lastClickTs = performance.now()
    this.recordDiag('down', e.movementX, e.movementY, 0, true)
    if (this.phase === 'playing') this.handleShot()
    // 鼠标锁定丢失后（如按了 Esc），点击画面重新锁定
    if (
      this.settings.pointerLock &&
      !this.pointerLocked &&
      document.pointerLockElement !== this.canvas &&
      (this.phase === 'playing' || this.phase === 'countdown')
    ) {
      try {
        const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock()
        if (p && p.catch) p.catch(() => {})
      } catch {
        /* ignore */
      }
    }
  }

  handleShot() {
    const { x, y } = this.crosshair
    const r = this.targetRadius
    let hit = -1
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i]
      const dx = t.x - x
      const dy = t.y - y
      if (dx * dx + dy * dy <= r * r) {
        hit = i
        break
      }
    }
    if (hit >= 0) this.onHit(hit)
    else this.onMiss()
  }

  onHit(idx) {
    const t = this.targets[idx]
    const now = performance.now()
    const reaction = now - t.spawnAt
    this.targets.splice(idx, 1)
    this.spawnTargets(1)
    this.stats.hits++
    this.stats.score += 10
    this.stats.combo++
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.stats.combo)
    this.stats.reactions.push(reaction)
    this.stats.lastReaction = reaction
    this.burst(t.x, t.y)
    sounds.hit()
    this.pushStats()
  }

  onMiss() {
    this.stats.misses++
    this.stats.combo = 0
    this.missFlash = { x: this.crosshair.x, y: this.crosshair.y, at: performance.now() }
    sounds.miss()
    this.pushStats()
  }

  burst(x, y) {
    const count = 14
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * TAU
      const speed = 60 + Math.random() * 160
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        born: performance.now(),
        life: 0.35 + Math.random() * 0.25,
        size: 1.5 + Math.random() * 2.5,
        color: this.settings.crosshairColor,
      })
    }
  }

  // ---------- 统计 ----------
  pushStats() {
    const s = this.stats
    const total = s.hits + s.misses
    const avg = s.reactions.length
      ? s.reactions.reduce((a, b) => a + b, 0) / s.reactions.length
      : 0
    this.onStats({
      hits: s.hits,
      misses: s.misses,
      score: s.score,
      combo: s.combo,
      bestCombo: s.bestCombo,
      accuracy: total ? s.hits / total : 0,
      avgReaction: avg,
      lastReaction: s.lastReaction,
      secondsLeft: s.secondsLeft,
    })
  }

  endRound() {
    if (this.phase === 'over') return
    this.phase = 'over'
    this.onPhase('over')
    sounds.end()
    this.exitPointerLock()
    const s = this.stats
    const total = s.hits + s.misses
    const avg = s.reactions.length
      ? s.reactions.reduce((a, b) => a + b, 0) / s.reactions.length
      : 0
    const best = s.reactions.length ? Math.min(...s.reactions) : 0
    this.onRoundEnd({
      duration: this.settings.duration,
      hits: s.hits,
      misses: s.misses,
      score: s.score,
      accuracy: total ? s.hits / total : 0,
      avgReaction: avg,
      bestReaction: best,
      bestCombo: s.bestCombo,
    })
  }

  exitPointerLock() {
    if (document.pointerLockElement === this.canvas) {
      try {
        document.exitPointerLock()
      } catch {
        /* ignore */
      }
    }
  }

  // ---------- 主循环 ----------
  loop(ts) {
    this.rafId = requestAnimationFrame((t) => this.loop(t))
    const dt = Math.min(0.05, this.lastTs ? (ts - this.lastTs) / 1000 : 0)
    this.lastTs = ts

    if (this.phase === 'playing') {
      const elapsed = (ts - this.roundStartTs) / 1000
      const secondsLeft = Math.max(0, Math.ceil(this.settings.duration - elapsed))
      if (secondsLeft !== this.lastTickSecond) {
        this.lastTickSecond = secondsLeft
        this.stats.secondsLeft = secondsLeft
        this.pushStats()
      }
      if (elapsed >= this.settings.duration) this.endRound()
    }

    this.update(dt, ts)
    this.render(ts)

    // 挂起的大位移超时未决（鼠标已停）→ 按真实移动应用，避免甩枪结尾丢失
    if (this.pendingMove && performance.now() - this.pendingMove.t > 60) {
      const p = this.pendingMove
      this.pendingMove = null
      this.applyMove(p.mx, p.my, p.sinceClick)
    }

    // 帧间准星跳变检测（>150px）：记录任何来源的跳变，用于诊断瞬移
    const jx = this.crosshair.x - this.lastFrameX
    const jy = this.crosshair.y - this.lastFrameY
    if (Math.hypot(jx, jy) > 150) {
      this.diag.push({
        t: Math.round(ts),
        type: 'jump',
        dx: Math.round(jx),
        dy: Math.round(jy),
        cause: this.lastCrosshairCause,
        ok: 1,
      })
      if (this.diag.length > 500) this.diag.shift()
    }
    this.lastFrameX = this.crosshair.x
    this.lastFrameY = this.crosshair.y
  }

  update(dt, ts) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += 240 * dt
      if ((ts - p.born) / 1000 > p.life) this.particles.splice(i, 1)
    }
    // 星空背景：星星缓慢漂移（视差）
    if (this.settings.background === 'starfield' && this.stars) {
      for (const s of this.stars) {
        s.x -= s.speed * dt
        if (s.x < -4) s.x = this.width + 4
      }
    }
  }

  render(ts) {
    const ctx = this.ctx
    const { width: w, height: h } = this

    // 3D 背景（可切换：透视网格 / 星空 / 光晕）
    this.renderBackground(ts)

    // 目标
    const r = this.targetRadius
    for (const t of this.targets) {
      const pop = Math.min(1, (ts - t.spawnAt) / 130)
      const scale = 0.4 + 0.6 * (1 - Math.pow(1 - pop, 3))
      const pulse = 1 + 0.03 * Math.sin(ts / 300 + t.x)
      const rr = r * scale * pulse

      // 3D 球体：光源在左上，去白边；透视网格背景时加地面投影增强立体感
      if (this.settings.background === 'grid') {
        ctx.fillStyle = 'rgba(0,0,0,0.3)'
        ctx.beginPath()
        ctx.ellipse(t.x + rr * 0.12, t.y + rr * 0.85, rr * 0.75, rr * 0.22, 0, 0, TAU)
        ctx.fill()
      }
      const lx = t.x - rr * 0.35
      const ly = t.y - rr * 0.35
      const grad = ctx.createRadialGradient(lx, ly, rr * 0.06, t.x, t.y, rr)
      grad.addColorStop(0, '#eafdff')
      grad.addColorStop(0.28, '#4cdcf5')
      grad.addColorStop(0.68, '#12a8cf')
      grad.addColorStop(1, '#0a6d94')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(t.x, t.y, rr, 0, TAU)
      ctx.fill()
      // 高光
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.beginPath()
      ctx.ellipse(lx, ly, rr * 0.18, rr * 0.12, -0.65, 0, TAU)
      ctx.fill()
    }

    // 命中粒子
    for (const p of this.particles) {
      const age = (ts - p.born) / 1000
      ctx.globalAlpha = clamp(1 - age / p.life, 0, 1)
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1

    // 未命中红圈
    if (this.missFlash) {
      const age = (ts - this.missFlash.at) / 1000
      if (age < 0.3) {
        const prog = age / 0.3
        ctx.strokeStyle = `rgba(255,70,70,${(1 - prog).toFixed(3)})`
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(this.missFlash.x, this.missFlash.y, 10 + prog * 26, 0, TAU)
        ctx.stroke()
      } else {
        this.missFlash = null
      }
    }

    // 倒计时数字 / GO!
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (this.phase === 'countdown') {
      ctx.fillStyle = 'rgba(255,255,255,0.92)'
      ctx.font = `bold ${Math.round(h * 0.14)}px 'Segoe UI', system-ui, sans-serif`
      const bounce = 1 + 0.12 * Math.abs(Math.sin(ts / 120))
      ctx.save()
      ctx.translate(w / 2, h / 2)
      ctx.scale(bounce, bounce)
      ctx.fillText(String(Math.max(1, this.countdownValue)), 0, 0)
      ctx.restore()
    } else if (this.phase === 'playing' && ts - this.goFlashAt < 450) {
      const a = 1 - (ts - this.goFlashAt) / 450
      ctx.fillStyle = `rgba(124,255,120,${a.toFixed(3)})`
      ctx.font = `bold ${Math.round(h * 0.1)}px 'Segoe UI', system-ui, sans-serif`
      ctx.fillText('GO!', w / 2, h / 2)
    }
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'

    // 准星
    this.drawCrosshair()
  }

  // ---------- 3D 背景（可切换） ----------
  renderBackground(ts) {
    const bg = this.settings.background || 'glow'
    if (bg === 'grid') this.renderBgGrid(ts)
    else if (bg === 'starfield') this.renderBgStarfield(ts)
    else this.renderBgGlow(ts)
  }

  // 透视网格地面（synthwave 风格，3D 感最强）
  renderBgGrid(ts) {
    const ctx = this.ctx
    const { width: w, height: h } = this
    const horizon = h * 0.62

    // 天空
    const sky = ctx.createLinearGradient(0, 0, 0, horizon)
    sky.addColorStop(0, '#0a1020')
    sky.addColorStop(1, '#16233d')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, horizon)
    // 地平线上方光晕
    const glow = ctx.createRadialGradient(w / 2, horizon, 0, w / 2, horizon, Math.max(w, h) * 0.42)
    glow.addColorStop(0, 'rgba(0,229,255,0.14)')
    glow.addColorStop(1, 'rgba(0,229,255,0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, horizon)

    // 地面
    const ground = ctx.createLinearGradient(0, horizon, 0, h)
    ground.addColorStop(0, '#12203a')
    ground.addColorStop(1, '#060a12')
    ctx.fillStyle = ground
    ctx.fillRect(0, horizon, w, h - horizon)

    // 透视横线（随深度加密）
    ctx.strokeStyle = '#00e5ff'
    ctx.lineWidth = 1
    const depthCount = 13
    for (let i = 1; i <= depthCount; i++) {
      const t = i / depthCount
      const y = horizon + Math.pow(t, 2.3) * (h - horizon)
      ctx.globalAlpha = 0.04 + 0.2 * t
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    // 汇聚线（指向消失点）
    const rayCount = 15
    for (let i = 0; i < rayCount; i++) {
      const spread = Math.abs(i - (rayCount - 1) / 2) / ((rayCount - 1) / 2)
      const x = w / 2 + (i - (rayCount - 1) / 2) * (w / rayCount) * 1.35
      ctx.globalAlpha = 0.05 + 0.1 * (1 - spread)
      ctx.beginPath()
      ctx.moveTo(w / 2, horizon)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    // 地平线亮线
    ctx.strokeStyle = 'rgba(0,229,255,0.4)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, horizon)
    ctx.lineTo(w, horizon)
    ctx.stroke()
  }

  // 视差星空：三层深度的星星缓慢漂移 + 星云
  renderBgStarfield(ts) {
    const ctx = this.ctx
    const { width: w, height: h } = this
    const grad = ctx.createRadialGradient(w / 2, h * 0.3, 0, w / 2, h * 0.3, Math.max(w, h) * 0.9)
    grad.addColorStop(0, '#161f33')
    grad.addColorStop(0.6, '#0c1220')
    grad.addColorStop(1, '#05080f')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    const neb = ctx.createRadialGradient(w * 0.22, h * 0.25, 0, w * 0.22, h * 0.25, Math.max(w, h) * 0.5)
    neb.addColorStop(0, 'rgba(90,60,180,0.10)')
    neb.addColorStop(1, 'rgba(90,60,180,0)')
    ctx.fillStyle = neb
    ctx.fillRect(0, 0, w, h)
    for (const s of this.stars) {
      const tw = 0.55 + 0.45 * Math.sin(ts / 1200 + s.phase)
      ctx.globalAlpha = s.alpha * tw
      ctx.fillStyle = s.size > 1.5 ? '#d9ecff' : '#8fb4e8'
      ctx.beginPath()
      ctx.arc(s.x, s.y, s.size, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  // 柔和光晕：暗色渐变 + 两个缓慢漂移的柔光斑
  renderBgGlow(ts) {
    const ctx = this.ctx
    const { width: w, height: h } = this
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#0e1522')
    grad.addColorStop(1, '#090d15')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    const spots = [
      {
        x: w * 0.28 + Math.sin(ts / 7000) * w * 0.1,
        y: h * 0.3 + Math.cos(ts / 6000) * h * 0.08,
        c: '0,229,255',
        r: Math.max(w, h) * 0.4,
      },
      {
        x: w * 0.75 + Math.cos(ts / 9000) * w * 0.08,
        y: h * 0.55 + Math.sin(ts / 8000) * h * 0.1,
        c: '124,92,255',
        r: Math.max(w, h) * 0.35,
      },
    ]
    for (const sp of spots) {
      const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sp.r)
      g.addColorStop(0, `rgba(${sp.c},0.10)`)
      g.addColorStop(1, `rgba(${sp.c},0)`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
  }

  initStars() {
    const count = Math.min(180, Math.floor((this.width * this.height) / 11000))
    this.stars = []
    for (let i = 0; i < count; i++) {
      const depth = 0.3 + Math.random() * 0.7
      this.stars.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: 0.6 + Math.random() * 1.9,
        depth,
        speed: (1.5 + Math.random() * 7) * depth,
        phase: Math.random() * TAU,
        alpha: 0.25 + Math.random() * 0.6,
      })
    }
  }

  drawCrosshair() {
    const ctx = this.ctx
    const { x, y } = this.crosshair
    const color = this.settings.crosshairColor
    const size = this.settings.crosshairSize
    const style = this.settings.crosshairStyle

    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = 2
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = 4

    if (style === 'dot') {
      ctx.beginPath()
      ctx.arc(x, y, Math.max(2.5, size * 0.09), 0, TAU)
      ctx.fill()
    } else if (style === 'circle') {
      ctx.beginPath()
      ctx.arc(x, y, size * 0.55, 0, TAU)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, y, 1.6, 0, TAU)
      ctx.fill()
    } else {
      const gap = size * 0.22
      const len = size * 0.55
      ctx.beginPath()
      ctx.moveTo(x - gap - len, y)
      ctx.lineTo(x - gap, y)
      ctx.moveTo(x + gap, y)
      ctx.lineTo(x + gap + len, y)
      ctx.moveTo(x, y - gap - len)
      ctx.lineTo(x, y - gap)
      ctx.moveTo(x, y + gap)
      ctx.lineTo(x, y + gap + len)
      ctx.stroke()
    }
    ctx.shadowBlur = 0
  }

  // ---------- 清理 ----------
  destroy() {
    if (this.countdownTimer) clearInterval(this.countdownTimer)
    if (this.rafId) cancelAnimationFrame(this.rafId)
    window.removeEventListener('resize', this._onResize)
    window.removeEventListener('mousemove', this._onMouseMove)
    window.removeEventListener('mouseup', this._onMouseUp)
    document.removeEventListener('pointerlockchange', this._onPointerLockChange)
    this.canvas.removeEventListener('mousedown', this._onMouseDown)
    this.canvas.removeEventListener('contextmenu', this._onCtxMenu)
    this.exitPointerLock()
  }
}
