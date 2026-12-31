// A tiny made-up animation: one red square and, like the real ones, one layer per
// shown number, a second apart. No artwork.
import fs from 'node:fs'
import path from 'node:path'

const FR = 60
const still = (k) => ({ a: 0, k })

function square (nm, ip, op, opacity) {
  return {
    ty: 1, nm, ip, op, st: 0, sr: 1, sw: 100, sh: 100, sc: '#ff0000',
    ks: { o: still(opacity), r: still(0), p: still([400, 400, 0]), a: still([50, 50, 0]), s: still([100, 100, 100]) }
  }
}

// zero: seconds from the start at which the digits reach zero.
export function animation ({ zero = 64.2, length = 81, digits = true, note = '' } = {}) {
  const layers = [square('square', 0, length * FR, 100)]
  for (let n = 1; digits && n <= 60; n++) {
    const ip = Math.round((zero - n) * FR)
    for (const d of String(n)) layers.push(square(`digit${d}.png`, ip, ip + FR + 22, 0))
  }
  return { v: '5.12.1', nm: note, fr: FR, ip: 0, op: length * FR, w: 800, h: 800, assets: [], layers }
}

// The two folders the page expects beside its own: the library in lottie/, the
// animations in countdown-au27-v2/.
export function folders (dir, names, { library } = {}) {
  const lottie = path.join(dir, 'lottie')
  const animations = path.join(dir, 'countdown-au27-v2')
  fs.mkdirSync(lottie, { recursive: true })
  fs.mkdirSync(animations)
  fs.copyFileSync(library || new URL('stub-lottie.js', import.meta.url).pathname, path.join(lottie, 'lottie.min.js'))
  for (const name of names) fs.writeFileSync(path.join(animations, name), JSON.stringify(animation({ note: name })))
  return { lottie, animations }
}
