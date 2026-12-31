// The page in a headless browser with a faked clock and made-up animations.
// ANIMATIONS=<countdown-au27-v2 folder> and LOTTIE_LIB=<lottie.min.js> run it on real ones.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { launch, serve, ORIGIN, REPO } from '../tools/browser.mjs'
import { animation, folders } from './animation.mjs'
import { regions, hosts } from './lists.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'countdown-test-'))
const names = Object.values(hosts()).map((p) => path.basename(p))
const library = process.env.LOTTIE_LIB
const made = folders(path.join(tmp, 'made'), names, { library })
if (process.env.ANIMATIONS) made.animations = path.resolve(process.env.ANIMATIONS)

let browser
test.before(async () => { browser = await launch() })
test.after(async () => { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }) })

const midnight = (hours) => Date.UTC(2027, 0, 1) - hours * 3600e3
const region = (hours) => regions().find((r) => Number(r.offset.slice(0, 3)) === hours).city
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function open (at, { timezoneId = 'UTC', route, from = made } = {}) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId })
  await serve(context, from)
  if (route) await context.route(route[0], route[1])
  const page = await context.newPage()
  const errors = []
  const requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => requests.push(path.basename(new URL(r.url()).pathname)))
  await page.clock.install({ time: at - 60e3 })
  await page.clock.pauseAt(at)
  await page.goto(`${ORIGIN}/countdown-html/countdown.html`)
  await page.clock.runFor(200)
  return { page, errors, requests, close: () => context.close() }
}

// What a viewer sees.
const look = (page) => page.evaluate(() => {
  const visible = (e) => e && e.getClientRects().length > 0
  const text = Array.from(document.querySelectorAll('.minor-container')).filter(visible).map((e) => e.innerText.replace(/\s+/g, ' ').trim())
  const anim = app.lottieAnim
  return {
    now: Date.now(),
    text: text.join(' | '),
    box: visible(document.getElementById('lottie')),
    drawings: document.querySelectorAll('#lottie svg').length,
    frame: anim && anim.currentFrame,
    loaded: !!(anim && anim.isLoaded)
  }
})

const next = (seen, hours) => assert.ok(seen.text.startsWith(`NEXT REGION: ${region(hours)} in `), `${seen.text} is not the countdown to UTC${hours}`)
const shown = (text) => / in (?:(\d+):)?(\d\d):(\d\d)$/.exec(text).slice(1).reduce((s, part) => s * 60 + Number(part || 0), 0)

// Loading runs in real time, the page's clock does not.
async function loaded (page) {
  for (let i = 0; i < 3000; i++) {
    if ((await look(page)).loaded) return
    await page.clock.runFor(16)
    await sleep(10)
  }
  assert.fail('the animation did not load')
}

async function runUntil (page, at) {
  const now = await page.evaluate(() => Date.now())
  if (at > now) await page.clock.runFor(at - now)
}

// Jumps the clock, then lets it run long enough for the page to catch up.
async function jumpTo (page, at) {
  const now = await page.evaluate(() => Date.now())
  if (at - now > 300) await page.clock.fastForward(at - now - 300)
  await runUntil(page, at)
}

// A hidden page gets no animation frames; its timers go on. An emulation, not a real OBS.
const hide = (page) => page.evaluate(() => {
  const draw = window.requestAnimationFrame
  const waiting = []
  window.requestAnimationFrame = (f) => waiting.push(f)
  window.showAgain = () => { window.requestAnimationFrame = draw; waiting.forEach((f) => draw(f)) }
})
const show = (page) => page.evaluate(() => window.showAgain())

// The animation is where the clock says: it reaches zero 64.2 s after its start.
async function matchesClock (page, hours) {
  await page.clock.runFor(100)
  const seen = await look(page)
  next(seen, hours)
  assert.equal(seen.box, true)
  const zeroIn = 64.2 - seen.frame / 60
  assert.ok(Math.abs(zeroIn - (midnight(hours) - seen.now) / 1000) <= 0.5, `animation ${zeroIn} s before zero, ${seen.text}`)
}

// Runs through one midnight in 100 ms steps and checks digits and animation on the way.
async function throughMidnight (page, hours) {
  const M = midnight(hours)
  let previous = await look(page)
  let atZero = null
  let last = null
  let changes = 0
  while (previous.now < M + 20e3) {
    await page.clock.runFor(100)
    const seen = await look(page)
    if (!seen.text.startsWith(`NEXT REGION: ${region(hours)} `)) return { atZero, last, changes, moved: seen }
    const left = (M - seen.now) / 1000
    if (seen.text !== previous.text) {
      assert.ok(Math.abs(shown(seen.text) - Math.max(left, 0)) <= 0.5, `${seen.text} shown ${left} s before midnight`)
      changes++
    } else if (left > 0) {
      assert.ok(Math.abs(shown(seen.text) - left) <= 1.1, `${seen.text} still shown ${left} s before midnight`)
    }
    if (atZero === null && left <= 0) atZero = seen
    last = previous = seen
  }
  assert.fail('the page did not move on')
}

function finished ({ atZero, last }) {
  assert.ok(atZero.box, 'the animation is not shown at midnight')
  assert.ok(Math.abs(atZero.frame / 60 - 64.2) <= 0.5, `animation at ${atZero.frame / 60} s at midnight`)
  assert.ok(last.frame >= 81 * 60 - 2, `animation only at ${last.frame / 60} s when the page moved on`)
}

test('one midnight: digits follow the clock and the animation finishes', async () => {
  const { page, errors, close } = await open(midnight(-7) - 70e3)
  await loaded(page)
  assert.equal((await look(page)).box, false, 'shown before the last minute')
  const run = await throughMidnight(page, -7)
  assert.ok(run.changes >= 65)
  assert.equal(shown(run.last.text), 0)
  finished(run)
  next(run.moved, -8)
  assert.deepEqual(errors, [])
  await close()
})

test('loaded before: the next region and the time left', async () => {
  const { page, errors, close } = await open(midnight(14) - 2 * 3600e3 - 5 * 60e3)
  const seen = await look(page)
  next(seen, 14)
  assert.ok(Math.abs(shown(seen.text) - (midnight(14) - seen.now) / 1000) <= 1)
  assert.deepEqual(errors, [])
  await close()
})

test('loaded in the last minute: joins the animation where the clock is', async () => {
  for (const before of [40e3, 3e3]) {
    const { page, errors, close } = await open(midnight(1) - before)
    next(await look(page), 1)
    await loaded(page)
    const run = await throughMidnight(page, 1)
    finished(run)
    assert.deepEqual(errors, [])
    await close()
  }
})

test('loaded after the last region, and left open past it: the welcome text only', async () => {
  for (const at of [midnight(-12) + 5e3, midnight(-12) + 3600e3 + 60e3, midnight(-12) + 40 * 3600e3]) {
    const { page, errors, close } = await open(at)
    await page.clock.runFor(2000)
    const seen = await look(page)
    assert.equal(seen.text, 'Welcome to 2027!')
    assert.equal(seen.box, false)
    assert.deepEqual(errors, [])
    await close()
  }
})

test('a computer that sleeps past the end wakes to the welcome text and loads nothing', async () => {
  const { page, errors, requests, close } = await open(midnight(1) - 1800e3)
  await loaded(page)
  await page.clock.fastForward(48 * 3600e3)
  await page.clock.runFor(3000)
  const animations = () => requests.filter((r) => r.endsWith('.json')).length
  const before = animations()
  await page.clock.runFor(3000)
  assert.equal((await look(page)).text, 'Welcome to 2027!')
  assert.equal(animations(), before)
  assert.deepEqual(errors, [])
  await close()
})

test('a finished animation is gone when the next region starts', async () => {
  const { page, errors, close } = await open(midnight(7) - 68e3)
  await loaded(page)
  const { moved } = await throughMidnight(page, 7)
  next(moved, 6)
  assert.equal(moved.box, false)
  assert.equal(moved.drawings, 0)
  assert.deepEqual(errors, [])
  await close()
})

test('a slow load joins at the right point; one slower than the region is dropped', async () => {
  let release
  const held = new Promise((resolve) => { release = resolve })
  const slow = [`**/${path.basename(hosts()['+07:00'])}`, async (r) => { await held; await r.fallback() }]
  const { page, errors, close } = await open(midnight(7) - 68e3, { route: slow })
  await runUntil(page, midnight(7) - 20e3)
  next(await look(page), 7)
  release()
  await loaded(page)
  await runUntil(page, midnight(7))
  const atZero = await look(page)
  assert.ok(Math.abs(atZero.frame / 60 - 64.2) <= 0.5, `animation at ${atZero.frame / 60} s at midnight`)
  assert.deepEqual(errors, [])
  await close()

  let late
  const never = new Promise((resolve) => { late = resolve })
  const stuck = [`**/${path.basename(hosts()['+07:00'])}`, async (r) => { await never; await r.fallback().catch(() => {}) }]
  const second = await open(midnight(7) - 68e3, { route: stuck })
  await runUntil(second.page, midnight(7) + 20e3)
  late()
  await sleep(300)
  await second.page.clock.runFor(1000)
  const seen = await look(second.page)
  next(seen, 6)
  assert.equal(seen.box, false)
  assert.equal(seen.drawings, 0)
  assert.deepEqual(second.errors, [])
  await second.close()
})

test('OBS hides the source when the animation should start: shown again, it matches the clock', async () => {
  const { page, errors, close } = await open(midnight(1) - 80e3)
  await loaded(page)
  await hide(page)
  await runUntil(page, midnight(1) - 30e3)
  await show(page)
  await page.clock.runFor(100)
  const seen = await look(page)
  assert.equal(seen.box, true)
  const zeroIn = 64.2 - seen.frame / 60
  assert.ok(Math.abs(zeroIn - (midnight(1) - seen.now) / 1000) <= 0.5, `animation ${zeroIn} s before zero, ${seen.text}`)
  assert.deepEqual(errors, [])
  await close()
})

test('hidden and shown twice: each time the animation matches the clock', async () => {
  const { page, errors, close } = await open(midnight(1) - 80e3)
  await loaded(page)
  for (const [from, to] of [[-75e3, -50e3], [-40e3, -10e3]]) {
    await runUntil(page, midnight(1) + from)
    await hide(page)
    await runUntil(page, midnight(1) + to)
    await show(page)
    await matchesClock(page, 1)
  }
  finished(await throughMidnight(page, 1))
  assert.deepEqual(errors, [])
  await close()
})

test('hidden until after midnight: the animation shows the greeting part, then goes', async () => {
  const { page, errors, close } = await open(midnight(1) - 80e3)
  await loaded(page)
  await hide(page)
  await runUntil(page, midnight(1) + 7e3)
  await show(page)
  await matchesClock(page, 1)
  await runUntil(page, midnight(1) + 19e3)
  const moved = await look(page)
  next(moved, 0)
  assert.equal(moved.box, false)
  assert.deepEqual(errors, [])
  await close()
})

test('hidden across a change of region: nothing left of the old one, the new one matches', async () => {
  // Shown again before the next animation starts, and only after it should have.
  for (const shownAt of [midnight(0) - 30 * 60e3, midnight(0) - 20e3]) {
    const { page, errors, close } = await open(midnight(1) - 80e3)
    await loaded(page)
    await runUntil(page, midnight(1) - 50e3)
    await hide(page)
    await jumpTo(page, midnight(1) + 20e3)
    await loaded(page)
    await jumpTo(page, shownAt)
    await show(page)
    if (shownAt < midnight(0) - 70e3) {
      await page.clock.runFor(100)
      assert.equal((await look(page)).box, false)
      await jumpTo(page, midnight(0) - 20e3)
    }
    await matchesClock(page, 0)
    assert.equal((await look(page)).drawings, 1)
    assert.deepEqual(errors, [])
    await close()
  }
})

test('a failed load leaves text and digits', async () => {
  // Outside: given a cut-off file, lottie.min.js 5.13 throws inside its own loader
  // (it reads responseText of a 'json' request). Nothing of it shows on the page.
  const fromLottie = /responseText/
  const cases = [
    { answer: (r) => r.abort() },
    { answer: (r) => r.fulfill({ status: 404, body: '' }) },
    { answer: (r) => r.fulfill({ body: '{"fr":' }), allowed: library && fromLottie }
  ]
  for (const { answer, allowed } of cases) {
    const { page, errors, close } = await open(midnight(0) - 68e3, { route: ['**/*Timer*', answer] })
    await runUntil(page, midnight(0) - 10e3)
    const seen = await look(page)
    next(seen, 0)
    assert.ok(Math.abs(shown(seen.text) - 10) <= 1, seen.text)
    assert.equal(seen.drawings, 0)
    assert.equal(seen.box, false)
    await runUntil(page, midnight(0) + 20e3)
    next(await look(page), -1)
    assert.deepEqual(errors.filter((e) => !(allowed && allowed.test(e))), [])
    await close()
  }
})

test('without the lottie library the digits keep running', async () => {
  const { page, errors, close } = await open(midnight(0) - 70e3, { route: ['**/lottie.min.js', (r) => r.abort()] })
  await runUntil(page, midnight(0) - 30e3)
  const seen = await look(page)
  next(seen, 0)
  assert.ok(Math.abs(shown(seen.text) - 30) <= 1, seen.text)
  assert.deepEqual(errors, [])
  await close()
})

test('the computer clock may be in any time zone, in daylight time or not', async () => {
  for (const timezoneId of ['Australia/Melbourne', 'America/Santiago', 'America/St_Johns', 'Asia/Kolkata', 'Europe/London', 'Pacific/Kiritimati', 'Etc/GMT+12']) {
    const { page, errors, close } = await open(midnight(2) - 90e3, { timezoneId })
    const seen = await look(page)
    next(seen, 2)
    assert.ok(Math.abs(shown(seen.text) - 90) <= 1, `${timezoneId}: ${seen.text}`)
    assert.deepEqual(errors, [])
    await close()
  }
})

test('left open for a day: every region in turn, with its animation or none', { timeout: 600e3 }, async () => {
  const listed = hosts()
  const { page, errors, requests, close } = await open(midnight(14) - 3600e3)
  for (let hours = 14; hours >= -12; hours--) {
    const name = region(hours)
    const offset = regions().find((r) => r.city === name).offset
    // The clock jumps from one look to the next: 70 s and 30 s before midnight, midnight, 12 s after.
    await jumpTo(page, midnight(hours) - 70e3)
    next(await look(page), hours)
    if (listed[offset]) await loaded(page)
    for (const left of [30e3, 0, -12e3]) {
      await jumpTo(page, midnight(hours) - left)
      const seen = await look(page)
      next(seen, hours)
      assert.ok(Math.abs(shown(seen.text) - Math.max(left, 0) / 1000) <= 1, seen.text)
      assert.equal(seen.box, !!listed[offset], `${name}: animation box`)
      assert.equal(seen.drawings, listed[offset] ? 1 : 0, `${name}: drawings`)
      if (listed[offset] && left === 0) assert.ok(Math.abs(seen.frame / 60 - 64.2) <= 1, `${name}: animation at ${seen.frame / 60} s at midnight`)
      if (listed[offset] && left < 0) assert.ok(seen.frame / 60 >= 76, `${name}: animation at ${seen.frame / 60} s after midnight`)
    }
    await jumpTo(page, midnight(hours) + 19e3)
  }
  await page.clock.runFor(2000)
  assert.equal((await look(page)).text, 'Welcome to 2027!')
  // A region's drawing loop must end with it, or each one keeps its animation in memory.
  const frames = await page.evaluate(() => {
    const draw = window.requestAnimationFrame
    window.framesAsked = 0
    window.requestAnimationFrame = (f) => { window.framesAsked++; return draw(f) }
  }).then(() => page.clock.runFor(1000)).then(() => page.evaluate(() => window.framesAsked))
  assert.equal(frames, 0)
  assert.deepEqual(requests.filter((r) => r.endsWith('.json')), Object.values(listed).map((p) => path.basename(p)))
  assert.deepEqual(errors, [])
  await close()
})

test('a listed file that is missing: text and digits through its midnight, nothing else', async () => {
  const from = folders(path.join(tmp, 'missing'), names, { library })
  fs.rmSync(path.join(from.animations, path.basename(hosts()['+01:00'])))
  const { page, errors, close } = await open(midnight(1) - 70e3, { from })
  const run = await throughMidnight(page, 1)
  assert.ok(run.changes >= 65)
  assert.equal(shown(run.last.text), 0)
  for (const seen of [run.atZero, run.last]) {
    assert.equal(seen.box, false)
    assert.equal(seen.drawings, 0)
  }
  next(run.moved, 0)
  // The next region's animation is loaded ahead of its time, out of sight.
  await loaded(page)
  assert.equal((await look(page)).box, false)
  assert.deepEqual(errors, [])
  await close()
})

test("new files in the folder play after a reload, with the same page", async () => {
  const from = folders(path.join(tmp, 'swap'), names, { library })
  const file = path.join(from.animations, path.basename(hosts()['+08:00']))
  const source = fs.readFileSync(path.join(REPO, 'countdown.html'))
  const { page, errors, close } = await open(midnight(8) - 68e3, { from })
  await loaded(page)
  assert.equal(await page.evaluate(() => app.lottieAnim.totalFrames), 81 * 60)
  fs.writeFileSync(file, JSON.stringify(animation({ length: 80, note: 'new' })))
  await page.reload()
  await page.clock.runFor(200)
  await loaded(page)
  await runUntil(page, midnight(8) - 30e3)
  assert.equal(await page.evaluate(() => app.lottieAnim.totalFrames), 80 * 60)
  assert.equal((await look(page)).box, true)
  assert.deepEqual(fs.readFileSync(path.join(REPO, 'countdown.html')), source)
  assert.deepEqual(errors, [])
  await close()
})
