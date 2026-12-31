// The folder check, run as a person runs it, on made-up files under the page's names.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { REPO } from '../tools/browser.mjs'
import { animation, folders } from './animation.mjs'
import { hosts } from './lists.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'countdown-check-'))
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }))

const names = Object.values(hosts()).map((p) => path.basename(p))
let count = 0
// Every file differs from every other one, as in a final folder.
function check (change = () => {}) {
  const made = folders(path.join(tmp, String(count++)), names, { library: process.env.LOTTIE_LIB })
  const dir = made.animations
  change(dir)
  const frames = path.join(path.dirname(dir), 'frames')
  const run = spawnSync(process.execPath, [path.join(REPO, 'tools/check-animations.mjs'), dir, '--frames', frames], { encoding: 'utf8', timeout: 120e3 })
  const lines = run.stdout.split('\n')
  return {
    frames,
    status: run.status,
    out: run.stdout + run.stderr,
    line: (text) => lines.find((l) => l.startsWith('UTC') && l.includes(text)),
    problems: lines.filter((l) => l.startsWith('problem: ')),
    lines
  }
}
const write = (dir, name, data) => fs.writeFileSync(path.join(dir, name), typeof data === 'string' ? data : JSON.stringify(data))

test('twelve good files: one line per planned countdown and no problem', () => {
  const run = check((dir) => write(dir, 'notes.txt', 'not an animation'))
  assert.equal(run.status, 0, run.out)
  assert.equal(names.length, 12)
  assert.equal(run.lines.filter((l) => /^UTC[+-]\d/.test(l)).length, 12, run.out)
  for (const name of names) assert.match(run.line(name), / ok .*loads, 81\.00 s long, digits reach zero at 64\.20 s/)
  assert.ok(run.lines.includes('unused: notes.txt'), run.out)
  assert.deepEqual(run.problems, [])
})

test('the stand-ins: the one problem is that 01 and 02 are the same picture', () => {
  const run = check((dir) => fs.copyFileSync(path.join(dir, names[1]), path.join(dir, names[0])))
  assert.equal(run.status, 1, run.out)
  assert.equal(run.problems.length, 1, run.out)
  assert.ok(run.problems[0].includes(names[0]) && run.problems[0].includes(names[1]), run.out)
})

test('problems: zero too far off and a file that does not load. A missing file is no animation', () => {
  const run = check((dir) => {
    write(dir, names[0], animation({ zero: 64.35, note: 'near' }))
    write(dir, names[1], animation({ zero: 64.5 }))
    fs.rmSync(path.join(dir, names[2]))
    write(dir, names[3], '{"fr":')
  })
  assert.equal(run.status, 1, run.out)
  assert.match(run.line(names[0]), / ok /)
  assert.match(run.line(names[1]), /FAIL.*reach zero at 64\.50 s/)
  assert.match(run.line(names[2]), /no animation/)
  assert.match(run.line(names[3]), /FAIL.*does not load/)
  assert.equal(run.problems.length, 2, run.out)
})

test('a .json file under no expected name is a problem, with the closest name', () => {
  const eet = names.find((n) => n.includes('EET'))
  const typo = eet.replace('Countdown', 'Countown')
  const run = check((dir) => {
    fs.renameSync(path.join(dir, eet), path.join(dir, typo))
    write(dir, 'Copy of ' + names[0].toUpperCase(), animation({ note: 'copy' }))
  })
  assert.equal(run.status, 1, run.out)
  assert.match(run.line('UTC+2'), /no animation/)
  assert.deepEqual(run.problems, [
    `problem: ${typo} is not one of the expected names; closest: ${eet}`,
    `problem: Copy of ${names[0].toUpperCase()} is not one of the expected names; closest: ${names[0]}`
  ])
})

test('digits that cannot be read: the frames around 64.2 s are saved for a person', () => {
  const run = check((dir) => write(dir, names[0], animation({ digits: false })))
  assert.equal(run.status, 2, run.out)
  assert.match(run.line(names[0]), /LOOK.*loads/)
  const saved = fs.readdirSync(run.frames).sort()
  assert.deepEqual(saved, [names[0].replace('.json', '_64.0s.png'), names[0].replace('.json', '_64.4s.png')])
})
