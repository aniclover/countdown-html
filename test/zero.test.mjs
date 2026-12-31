// Reading the moment the digits reach zero from an animation file.
import assert from 'node:assert/strict'
import test from 'node:test'
import { readZero } from '../tools/zero.mjs'
import { animation } from './animation.mjs'

test('zero is one second after the number 1 appears', () => {
  for (const zero of [65, 65.5, 60]) assert.equal(readZero(animation({ zero })).seconds, zero)
})

test('a number 0 marks zero itself', () => {
  const data = animation({ zero: 65 })
  data.layers.push({ ...data.layers[1], nm: 'digit0.png', ip: 65 * 60, op: 70 * 60 })
  assert.equal(readZero(data).seconds, 65)
})

test('anything unexpected is not guessed', () => {
  const without = animation({ digits: false })
  const gap = animation({ zero: 65 })
  gap.layers = gap.layers.filter((l) => l.ip !== 60 * 60)
  const wrongLast = animation({ zero: 65 })
  wrongLast.layers = wrongLast.layers.filter((l) => l.ip !== 64 * 60)
  const uneven = animation({ zero: 65 })
  for (const l of uneven.layers) if (l.ip === 63 * 60) l.ip += 30
  const nested = animation({ zero: 65 })
  nested.assets = [{ id: 'comp', layers: nested.layers.splice(1) }]
  for (const data of [without, gap, wrongLast, uneven, nested]) {
    const read = readZero(data)
    assert.equal(read.seconds, undefined)
    assert.ok(read.why)
  }
})
