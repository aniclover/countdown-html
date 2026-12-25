// The folder check, run as a person runs it, on made-up files under the page's names.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { REPO } from '../tools/browser.mjs'
import { animation, folder } from './animation.mjs'
import { hosts } from './lists.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'countdown-check-'))
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }))

const names = Object.values(hosts()).map((p) => path.basename(p))
let count = 0
function check (change = () => {}) {
  const dir = folder(path.join(tmp, String(count++)), names, { library: process.env.LOTTIE_LIB })
  change(dir)
  const run = spawnSync(process.execPath, [path.join(REPO, 'tools/check-animations.mjs'), dir, '--frames', path.join(dir, 'frames')], { encoding: 'utf8', timeout: 120e3 })
  return { dir, status: run.status, out: run.stdout + run.stderr, line: (text) => run.stdout.split('\n').find((l) => l.includes(text)) }
}
const write = (dir, name, data) => fs.writeFileSync(path.join(dir, name), typeof data === 'string' ? data : JSON.stringify(data))

test('the present names: one line per planned countdown, UTC+11 without an animation', () => {
  const run = check((dir) => write(dir, 'next_year.json', animation()))
  assert.equal(run.status, 0, run.out)
  assert.equal(run.out.split('\n').filter((l) => /^UTC[+-]\d/.test(l)).length, names.length + 1, run.out)
  assert.match(run.line('UTC+11'), /no animation/)
  for (const name of names) assert.match(run.line(name), /^UTC.* ok .*loads, 78\.00 s long, digits reach zero at 65\.00 s/)
  assert.match(run.line('next_year.json'), /unused/)
})

test('failures: zero too far off, missing, unreadable JSON, the same file twice', () => {
  const run = check((dir) => {
    write(dir, names[0], animation({ zero: 65.15, note: 'near' }))
    write(dir, names[1], animation({ zero: 65.3 }))
    fs.rmSync(path.join(dir, names[2]))
    write(dir, names[3], '{"fr":')
    fs.copyFileSync(path.join(dir, names[5]), path.join(dir, names[4]))
  })
  assert.equal(run.status, 1, run.out)
  assert.match(run.line(names[0]), / ok /)
  assert.match(run.line(names[1]), /FAIL.*reach zero at 65\.30 s/)
  assert.match(run.line(names[2]), /FAIL.*not in the folder/)
  assert.match(run.line(names[3]), /FAIL.*does not load/)
  assert.match(run.line(names[4]), /FAIL.*same file/)
  assert.match(run.line(names[5]), /FAIL.*same file/)
})

test('digits that cannot be read: the frames around 65 s are saved for a person', () => {
  const run = check((dir) => write(dir, names[0], animation({ digits: false })))
  assert.equal(run.status, 2, run.out)
  assert.match(run.line(names[0]), /LOOK.*loads/)
  const saved = fs.readdirSync(path.join(run.dir, 'frames')).sort()
  assert.deepEqual(saved, [names[0].replace('.json', '_64.8s.png'), names[0].replace('.json', '_65.2s.png')])
})
