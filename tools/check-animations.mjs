// Checks a folder of animations against the page's list, before it goes to the show.
//
//   node tools/check-animations.mjs <folder> [--frames <folder for pictures>] [--lottie <lottie.min.js>]
//
// The folder is the one the page sees as ../countdown-au27-v2/. The library is taken
// from ../lottie/ beside it, as the page does.
// Exit code: 0 no problem, 1 a problem, 2 a person has to look at saved frames.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { launch, serve, ORIGIN } from './browser.mjs'
import { readZero } from './zero.mjs'

// The countdowns of the show. One without a file has no animation.
const PLANNED = ['+11:00', '+09:00', '+08:00', '+07:00', '+02:00', '+01:00', '+00:00', '-03:00', '-05:00', '-06:00', '-07:00', '-08:00']
// The page starts an animation 64.2 s before midnight ...
const ZERO_AT = 64.2
const ZERO_OFF = 0.2
// ... and moves to the next region about 18 s after it.
const SHOWN_FOR = 82

const { values, positionals } = parseArgs({ options: { frames: { type: 'string' }, lottie: { type: 'string' } }, allowPositionals: true })
const folder = positionals[0] && path.resolve(positionals[0])
if (!folder || positionals.length > 1) stop('Usage: node tools/check-animations.mjs <folder> [--frames <folder for pictures>] [--lottie <lottie.min.js>]')
if (!fs.existsSync(folder)) stop(`No folder ${folder}`)
const library = path.resolve(values.lottie || path.join(folder, '..', 'lottie', 'lottie.min.js'))
if (path.basename(library) !== 'lottie.min.js' || !fs.existsSync(library)) stop(`No lottie.min.js at ${library}. Name it with --lottie.`)

function stop (message) {
  console.error(message)
  process.exit(1)
}

const browser = await launch()
try {
  process.exitCode = await check()
} finally {
  await browser.close()
}

async function check () {
  const context = await browser.newContext({ viewport: { width: 1080, height: 720 } })
  await serve(context, { lottie: path.dirname(library), animations: folder })
  const { hosts, offsets } = await pageLists(context)
  const label = (offset) => `UTC${Number(offset.slice(0, 3)) < 0 ? '' : '+'}${Number(offset.slice(0, 3))}`

  const files = {}
  for (const [offset, src] of Object.entries(hosts)) {
    const name = path.basename(src)
    const listedHere = src === `../countdown-au27-v2/${name}`
    const file = path.join(folder, name)
    const bytes = listedHere && fs.existsSync(file) ? fs.readFileSync(file) : null
    files[offset] = { src, name, listedHere, bytes }
  }

  const problems = []
  const byContent = {}
  let animated = 0
  let look = false
  const planned = offsets.filter((o) => PLANNED.includes(o) || o in hosts)
  for (const offset of planned) {
    const entry = files[offset]
    let result = { verdict: '--', details: ['no animation'] }
    if (entry && !entry.listedHere) {
      result = { verdict: 'FAIL', details: [`listed as ${entry.src}, not in ../countdown-au27-v2/`] }
    } else if (entry && !entry.bytes) {
      result.details = [`no animation (${entry.name} is not in the folder)`]
    } else if (entry) {
      result = await judge(context, entry)
      result.details[0] = `${entry.name}: ${result.details[0]}`
      animated++
      const hash = createHash('sha256').update(entry.bytes).digest('hex')
      ;(byContent[hash] ||= []).push(`${label(offset)} (${entry.name})`)
    }
    if (result.verdict === 'FAIL') problems.push(`${label(offset)}: ${result.details[0]}`)
    look ||= result.verdict === 'LOOK'
    console.log(`${label(offset).padEnd(7)} ${result.verdict.padEnd(5)} ${result.details.join(', ')}`)
  }

  // Two regions showing one picture is one problem, however they are listed.
  for (const same of Object.values(byContent)) if (same.length > 1) problems.push(`the same file for ${same.join(' and ')}`)

  // Any other animation here is most likely a misspelt one.
  const used = new Set(Object.values(files).map((f) => f.name))
  for (const name of fs.readdirSync(folder).sort()) {
    if (used.has(name) || !fs.statSync(path.join(folder, name)).isFile()) continue
    if (/\.json$/i.test(name)) problems.push(`${name} is not one of the expected names; closest: ${closest(name, [...used], folder)}`)
    else console.log(`unused: ${name}`)
  }
  console.log(`${animated} of ${planned.length} countdowns have an animation`)
  for (const problem of problems) console.log(`problem: ${problem}`)
  return problems.length ? 1 : look ? 2 : 0
}

// The expected name fewest letters away; of two as close, the one the folder lacks.
function closest (name, expected, folder) {
  const rank = expected.map((e) => [distance(name.toLowerCase(), e.toLowerCase()), Number(fs.existsSync(path.join(folder, e))), e])
  return rank.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].localeCompare(b[2]))[0][2]
}

// Letters to add, drop or change to turn one text into the other.
function distance (a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

// The list as the show loads it: the page's address without options.
async function pageLists (context) {
  const page = await context.newPage()
  // After the last midnight the page loads no animation by itself.
  await page.clock.setFixedTime(new Date('2027-01-05T00:00:00Z'))
  await page.goto(`${ORIGIN}/countdown-html/countdown.html`)
  const lists = await page.evaluate('({ hosts: CITY_HOSTS, offsets: CITY_OFFSETS.map((r) => r.offset) })')
  await page.close()
  return lists
}

async function judge (context, { name, bytes }) {
  // The first detail of a failure is the reason.
  const fail = (...details) => ({ verdict: 'FAIL', details })
  let data
  try {
    data = JSON.parse(bytes)
  } catch {
    return fail('does not load (not JSON)')
  }

  const page = await context.newPage()
  try {
    const length = await load(page, name)
    if (length === null) return fail('does not load')
    const details = ['loads', `${length.toFixed(2)} s long`]
    if (length > SHOWN_FOR) details.push(`the page cuts it off after ${SHOWN_FOR} s`)

    const { seconds, why } = readZero(data)
    if (seconds === undefined) {
      const saved = await saveFrames(page, name)
      details.push(`zero cannot be read (${why}); look at the frames in ${saved}`)
      return { verdict: 'LOOK', details }
    }
    details.push(`digits reach zero at ${seconds.toFixed(2)} s`)
    // A millisecond of slack for the division by the frame rate.
    if (Math.abs(seconds - ZERO_AT) > ZERO_OFF + 0.001) return fail(`digits reach zero at ${seconds.toFixed(2)} s, must be ${ZERO_AT} s`)
    return { verdict: 'ok', details }
  } finally {
    await page.close()
  }
}

// Plays nothing; returns the length in seconds once lottie has drawn the file, or null.
async function load (page, name) {
  await page.route(`${ORIGIN}/check.html`, (route) => route.fulfill({
    contentType: 'text/html',
    body: '<meta charset="utf-8"><body style="margin:0;background:#667"><div id="box" style="width:1080px;height:720px"></div><script src="lottie/lottie.min.js"></script>'
  }))
  await page.goto(`${ORIGIN}/check.html`)
  const broken = new Promise((resolve) => page.once('pageerror', () => resolve(null)))
  const loaded = page.evaluate((path) => new Promise((resolve) => {
    const anim = window.anim = window.lottie.loadAnimation({ container: document.getElementById('box'), path, renderer: 'svg', loop: false, autoplay: false })
    anim.addEventListener('DOMLoaded', () => resolve(anim.totalFrames / anim.frameRate))
    anim.addEventListener('data_failed', () => resolve(null))
    setTimeout(() => resolve(null), 60000)
  }), `countdown-au27-v2/${encodeURIComponent(name)}`).catch(() => null)
  return Promise.race([loaded, broken])
}

async function saveFrames (page, name) {
  const to = path.resolve(values.frames || fs.mkdtempSync(path.join(os.tmpdir(), 'countdown-frames-')))
  fs.mkdirSync(to, { recursive: true })
  for (const at of [ZERO_AT - ZERO_OFF, ZERO_AT + ZERO_OFF]) {
    await page.evaluate((ms) => window.anim.goToAndStop(ms, false), at * 1000)
    await page.screenshot({ path: path.join(to, `${path.parse(name).name}_${at.toFixed(1)}s.png`) })
  }
  return to
}
