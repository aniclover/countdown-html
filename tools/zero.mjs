// When the digits of an animation reach zero, read from its layers.
//
// The countdown animations have one layer per shown number, named "...digit7...",
// which starts when the number appears, one second apart. Zero is a second after
// the "1" appears (or where a lone "0" starts). Anything that does not look like
// that gives { why } instead of a time.
export function readZero ({ layers = [], fr, ip: start = 0 }) {
  const steps = []
  const digits = layers
    .filter((l) => !l.hd)
    .map((l) => ({ at: l.ip, digit: /digit[ _]?(\d)(?!\d)/i.exec(l.nm || '')?.[1] }))
    .filter((d) => d.digit !== undefined)
    .sort((a, b) => a.at - b.at)
  for (const { at, digit } of digits) {
    const step = steps[steps.length - 1]
    if (step && at - step.at <= fr / 10) step.digits.push(Number(digit))
    else steps.push({ at, digits: [Number(digit)] })
  }
  if (!steps.length) return { why: 'no digit layers in the main composition' }
  const lone = (step, n) => step && step.digits.length === 1 && step.digits[0] === n
  const zeroStep = lone(steps[steps.length - 1], 0) && lone(steps[steps.length - 2], 1) ? steps.pop() : null
  if (steps.length < 10) return { why: 'fewer than ten numbers found' }
  for (let n = 1; n <= steps.length; n++) {
    const step = steps[steps.length - n]
    if (n < 10 ? !lone(step, n) : !step.digits.includes(n % 10)) return { why: `the digits do not count down to 1 (at frame ${step.at})` }
    const after = n === 1 ? zeroStep : steps[steps.length - n + 1]
    if (after && Math.abs(after.at - step.at - fr) > fr / 10) return { why: `the numbers are not one second apart (at frame ${step.at})` }
  }
  const zero = zeroStep ? zeroStep.at : steps[steps.length - 1].at + fr
  return { seconds: (zero - start) / fr }
}
