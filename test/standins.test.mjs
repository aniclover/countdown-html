// The script that builds the stand-in folder, on made-up files.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { REPO } from '../tools/browser.mjs'
import { hosts } from './lists.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'countdown-standins-'))
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }))

const OLD = ['01_JPKR', '02_UTC8', '03_WIB', '04_EET', '05_CET', '06_GMT', '07_ART', '08_EST', '09_CST', '10_MST', '11_PST']
const source = path.join(tmp, 'lottie')
fs.mkdirSync(source)
for (const region of OLD) fs.writeFileSync(path.join(source, `AU26_CountdownTimer_${region}.json`), region)

const md5 = (file) => createHash('md5').update(fs.readFileSync(file)).digest('hex')
const build = (...args) => spawnSync(process.execPath, [path.join(REPO, 'tools/build-standins.mjs'), ...args], { encoding: 'utf8' })

test('the folder holds the twelve listed names, and each md5 is printed', () => {
  const run = build(source)
  assert.equal(run.status, 0, run.stderr)
  const out = path.join(tmp, 'countdown-au27-v2')
  const names = Object.values(hosts()).map((src) => {
    assert.ok(src.startsWith('../countdown-au27-v2/'), src)
    return path.basename(src)
  })
  assert.deepEqual(fs.readdirSync(out).sort(), names.sort())
  for (const name of names) assert.ok(run.stdout.includes(`${md5(path.join(out, name))}  ${name}`), run.stdout)
  const same = (a, b) => assert.equal(md5(path.join(out, a)), md5(path.join(source, b)))
  same('AU27_CountdownTimer_01_AEDT.json', 'AU26_CountdownTimer_01_JPKR.json')
  same('AU27_CountdownTimer_02_JPKR.json', 'AU26_CountdownTimer_01_JPKR.json')
  same('AU27_CountdownTimer_12_PST.json', 'AU26_CountdownTimer_11_PST.json')
  assert.equal(fs.readdirSync(source).length, 11)
})

test('a file that is already there and differs is not overwritten', () => {
  const out = path.join(tmp, 'kept')
  fs.mkdirSync(out)
  fs.writeFileSync(path.join(out, 'AU27_CountdownTimer_05_EET.json'), 'final')
  const run = build(source, out)
  assert.equal(run.status, 1)
  assert.deepEqual(fs.readdirSync(out), ['AU27_CountdownTimer_05_EET.json'])
})
