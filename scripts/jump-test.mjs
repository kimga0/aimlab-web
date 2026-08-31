// 鼠标瞬移修复验证测试 v5：锚定坐标 + 分步移动 + 进度日志
// 用法: node scripts/jump-test.mjs
import { chromium } from 'playwright-core'

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const URL = 'http://localhost:5173/'

const log = (...a) => console.log(...a)

const browser = await chromium.launch({ executablePath: EDGE, headless: true })
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  actionTimeout: 10000,
})
page.on('pageerror', (err) => log('[pageerror]', err.message.slice(0, 300)))

const dist = (a, b) => Math.round(Math.hypot(a.x - b.x, a.y - b.y))

try {
  await page.goto(URL, { waitUntil: 'networkidle' })
  await page.click('.btn-start')
  await page.waitForSelector('.game-canvas', { timeout: 8000 })
  log('canvas ready, waiting for play...')
  await page.waitForTimeout(5200)

  // 锚定：把真实光标移动到已知位置，并记录准星基准
  await page.mouse.move(640, 400)
  await page.waitForTimeout(80)
  let mousePos = { x: 640, y: 400 }
  const base = await page.evaluate(() => {
    const e = window.__engine
    return { x: Math.round(e.crosshair.x), y: Math.round(e.crosshair.y) }
  })
  log(`anchored. mouse=(640,400) crosshair=(${base.x},${base.y})`)

  const snap = () =>
    page.evaluate(() => {
      const eng = window.__engine
      return { x: Math.round(eng.crosshair.x), y: Math.round(eng.crosshair.y), phase: eng.phase }
    })

  const stepMove = async (tx, ty) => {
    const dx = tx - mousePos.x
    const dy = ty - mousePos.y
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 40))
    for (let i = 1; i <= steps; i++) {
      mousePos = { x: mousePos.x + (dx * i) / steps, y: mousePos.y + (dy * i) / steps }
      await page.mouse.move(Math.round(mousePos.x), Math.round(mousePos.y))
      await page.waitForTimeout(5)
    }
  }

  const inject = (delay, mx, my) =>
    page.evaluate(
      ({ d, mx, my }) =>
        new Promise((resolve) => {
          setTimeout(() => {
            window.dispatchEvent(
              new MouseEvent('mousemove', { movementX: mx, movementY: my, bubbles: true }),
            )
            resolve()
          }, d)
        }),
      { d: delay, mx, my },
    )

  // ---- A: 分步移动跟随 ----
  log('\n=== A: 分步移动跟随 ===')
  await stepMove(500, 350)
  await page.waitForTimeout(30)
  const a1 = await snap()
  await stepMove(900, 550)
  await page.waitForTimeout(30)
  const a2 = await snap()
  const expectA = Math.hypot(400, 200) // 两次移动的累计位移
  const gotA = dist(a1, a2)
  log(`移动(400,200)累计位移=${gotA}px (期望≈${Math.round(expectA)})`)
  const moveOk = gotA > expectA * 0.6
  log('移动跟随:', moveOk ? 'OK ✓' : 'FAIL ✗')

  // ---- B: 快速连点期间移动不被冻结 ----
  log('\n=== B: 快速连点期间移动 ===')
  let allMoveOk = true
  for (let i = 0; i < 4; i++) {
    const px = 300 + Math.floor(Math.random() * 500)
    const py = 250 + Math.floor(Math.random() * 300)
    const before = await snap()
    await stepMove(px, py)
    await page.waitForTimeout(10)
    await page.mouse.down()
    await page.waitForTimeout(40)
    await page.mouse.up()
    await page.waitForTimeout(40)
    await stepMove(mousePos.x + 30, mousePos.y + 30) // 连点后立即小幅移动
    await page.waitForTimeout(10)
    const after = await snap()
    const moved = dist(before, after)
    log(`round#${i} 连点前后位移=${moved}px (期望>50)`)
    if (moved <= 50) allMoveOk = false
  }
  log('连点期间移动:', allMoveOk ? 'OK ✓' : 'FAIL ✗')

  // ---- C: 假位移注入验证 ----
  log('\n=== C: 假位移注入（应全部被拦截）===')
  let injectAllBlocked = true
  const cases = [
    { delay: 20, mx: 3000, my: 0, desc: '点击后20ms注入3000px' },
    { delay: 150, mx: 800, my: 0, desc: '点击后150ms注入800px' },
    { delay: 300, mx: 0, my: 2500, desc: '点击后300ms注入2500px' },
  ]
  for (const c of cases) {
    await page.mouse.down()
    await page.mouse.up()
    await inject(c.delay, c.mx, c.my)
    await page.waitForTimeout(30)
    const s1 = await snap()
    await stepMove(mousePos.x + 20, mousePos.y + 20)
    await page.waitForTimeout(20)
    const s2 = await snap()
    const jump = dist(s1, s2)
    log(`${c.desc}: 注入前后位移=${jump}px (期望≈20，若>120说明注入污染了准星)`)
    if (jump > 120) {
      injectAllBlocked = false
      log(`  注入后位置(${s1.x},${s1.y}) -> 小移动后(${s2.x},${s2.y})`)
    }
  }
  log('假位移拦截:', injectAllBlocked ? 'OK ✓' : 'FAIL ✗')

  // ---- D: 诊断摘要 ----
  const diag = await page.evaluate(() => window.__engine?.getDiagSummary())
  log('\n=== D: 诊断摘要 ===')
  log('总事件:', diag?.total, '| 被过滤的可疑大位移:', diag?.suspicious?.length)
  for (const s of (diag?.suspicious || []).slice(-6)) {
    log(`  t=${s.t} mx=${s.mx} my=${s.my} sinceClick=${s.sc}ms 准星(${s.x},${s.y})`)
  }

  log('\n===== 结论 =====')
  log('移动跟随:', moveOk ? 'PASS' : 'FAIL')
  log('连点流畅:', allMoveOk ? 'PASS' : 'FAIL')
  log('假位移拦截:', injectAllBlocked ? 'PASS' : 'FAIL')
} catch (err) {
  log('TEST ERROR:', err.message)
  if (err.stack) log(err.stack.split('\n').slice(0, 6).join('\n'))
} finally {
  await browser.close()
}
