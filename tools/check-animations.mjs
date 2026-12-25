// Checks a folder of animations against the page's list, before it goes to the show.
//
//   node tools/check-animations.mjs <folder> [--frames <folder for pictures>]
//
// The folder is the one the page sees as ../lottie/, with lottie.min.js in it.
// Exit code: 0 all good, 1 something fails, 2 a person has to look at saved frames.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { launch, serve, ORIGIN } from './browser.mjs'
import { readZero } from './zero.mjs'

// The countdowns of the show. One without an entry in the page's list has no animation.
const PLANNED = ['+11:00', '+09:00', '+08:00', '+07:00', '+02:00', '+01:00', '+00:00', '-03:00', '-05:00', '-06:00', '-07:00', '-08:00']
// The page starts an animation about 65 s before midnight ...
const ZERO_AT = 65
const ZERO_OFF = 0.2
// ... and moves to the next region about 14 s after it.
const SHOWN_FOR = 79

const { values, positionals } = parseArgs({ options: { frames: { type: 'string' } }, allowPositionals: true })
const folder = positionals[0] && path.resolve(positionals[0])
if (!folder || positionals.length > 1) stop('Usage: node tools/check-animations.mjs <folder> [--frames <folder for pictures>]')
if (!fs.existsSync(path.join(folder, 'lottie.min.js'))) stop(`No lottie.min.js in ${folder}. The page loads it from the animation folder.`)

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
  const context = await browser.newContext({ viewport: { width: 800, height: 800 } })
  await serve(context, { lottie: folder })
  const { hosts, offsets } = await pageLists(context)
  const planned = offsets.filter((o) => PLANNED.includes(o) || o in hosts)

  const files = {}
  for (const [offset, src] of Object.entries(hosts)) {
    const file = path.join(folder, path.basename(src))
    const bytes = src === `../lottie/${path.basename(src)}` && fs.existsSync(file) ? fs.readFileSync(file) : null
    files[offset] = { src, name: path.basename(src), bytes, hash: bytes && createHash('sha256').update(bytes).digest('hex') }
  }

  let failed = false
  let look = false
  for (const offset of planned) {
    const label = `UTC${Number(offset.slice(0, 3)) < 0 ? '' : '+'}${Number(offset.slice(0, 3))}`.padEnd(7)
    const entry = files[offset]
    if (!entry) {
      console.log(`${label} --    no animation`)
      continue
    }
    const { verdict, details } = await judge(context, entry, Object.keys(files).filter((o) => o !== offset && entry.hash && files[o].hash === entry.hash))
    failed ||= verdict === 'FAIL'
    look ||= verdict === 'LOOK'
    console.log(`${label} ${verdict.padEnd(5)} ${entry.name}: ${details.join(', ')}`)
  }

  const used = new Set(['lottie.min.js', ...Object.values(files).map((f) => f.name)])
  for (const name of fs.readdirSync(folder).sort()) {
    if (!used.has(name) && fs.statSync(path.join(folder, name)).isFile()) console.log(`unused: ${name}`)
  }
  return failed ? 1 : look ? 2 : 0
}

// The list as the show loads it: the page's address without options.
async function pageLists (context) {
  const page = await context.newPage()
  // After the last midnight the page loads no animation by itself.
  await page.clock.setFixedTime(new Date('2027-01-05T00:00:00Z'))
  await page.goto(`${ORIGIN}/countdown-html/countdown.html`)
  const lists = await page.evaluate('({ hosts: HOSTS, offsets: CITY_OFFSETS.map((r) => r.offset) })')
  await page.close()
  return lists
}

async function judge (context, { src, name, bytes }, sameAs) {
  const fail = (...details) => ({ verdict: 'FAIL', details })
  if (!bytes) return fail(src === `../lottie/${name}` ? 'not in the folder' : `listed as ${src}, not in ../lottie/`)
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
    const problems = sameAs.length ? [`same file as for ${sameAs.join(', ')}`] : []
    const details = ['loads', `${length.toFixed(2)} s long`]
    if (length > SHOWN_FOR) details.push(`the page cuts it off after ${SHOWN_FOR} s`)

    const { seconds, why } = readZero(data)
    if (seconds === undefined) {
      const saved = await saveFrames(page, name)
      details.push(`zero cannot be read (${why}); look at the frames in ${saved}`)
      return problems.length ? fail(...problems, ...details) : { verdict: 'LOOK', details }
    }
    details.push(`digits reach zero at ${seconds.toFixed(2)} s`)
    // A millisecond of slack for the division by the frame rate.
    if (Math.abs(seconds - ZERO_AT) > ZERO_OFF + 0.001) problems.push(`zero must be ${ZERO_AT} s after the start`)
    return problems.length ? fail(...problems, ...details) : { verdict: 'ok', details }
  } finally {
    await page.close()
  }
}

// Plays nothing; returns the length in seconds once lottie has drawn the file, or null.
async function load (page, name) {
  await page.route(`${ORIGIN}/check.html`, (route) => route.fulfill({
    contentType: 'text/html',
    body: '<meta charset="utf-8"><body style="margin:0;background:#667"><div id="box" style="width:800px;height:800px"></div><script src="lottie/lottie.min.js"></script>'
  }))
  await page.goto(`${ORIGIN}/check.html`)
  const broken = new Promise((resolve) => page.once('pageerror', () => resolve(null)))
  const loaded = page.evaluate((path) => new Promise((resolve) => {
    const anim = window.anim = window.lottie.loadAnimation({ container: document.getElementById('box'), path, renderer: 'svg', loop: false, autoplay: false })
    anim.addEventListener('DOMLoaded', () => resolve(anim.totalFrames / anim.frameRate))
    anim.addEventListener('data_failed', () => resolve(null))
    setTimeout(() => resolve(null), 60000)
  }), `lottie/${encodeURIComponent(name)}`).catch(() => null)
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
