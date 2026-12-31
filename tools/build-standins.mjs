// Builds countdown-au27-v2/ with last year's animations under this year's names, to
// stand in until the final files arrive. Copies only; the source is not changed.
//
//   node tools/build-standins.mjs <lottie folder> [<new folder>]
//
// Without <new folder> it is countdown-au27-v2/ beside the lottie folder.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

// New name: the present file it is a copy of.
const FILES = {
  '01_AEDT': '01_JPKR', // Melbourne has no picture yet
  '02_JPKR': '01_JPKR',
  '03_UTC8': '02_UTC8',
  '04_WIB': '03_WIB',
  '05_EET': '04_EET',
  '06_CET': '05_CET',
  '07_GMT': '06_GMT',
  '08_ART': '07_ART',
  '09_EST': '08_EST',
  '10_CST': '09_CST',
  '11_MST': '10_MST',
  '12_PST': '11_PST'
}

function stop (message) {
  console.error(message)
  process.exit(1)
}

const [from, to = from && path.join(from, '..', 'countdown-au27-v2')] = process.argv.slice(2)
if (!from) stop('Usage: node tools/build-standins.mjs <lottie folder> [<new folder>]')

const md5 = (bytes) => createHash('md5').update(bytes).digest('hex')
const copies = Object.entries(FILES).map(([name, source]) => ({
  source: path.join(from, `AU26_CountdownTimer_${source}.json`),
  name: `AU27_CountdownTimer_${name}.json`
}))

// Look at everything first, so that a refusal leaves nothing half done.
for (const { source, name } of copies) {
  if (!fs.existsSync(source)) stop(`Missing: ${source}`)
  const target = path.join(to, name)
  if (fs.existsSync(target) && !fs.readFileSync(target).equals(fs.readFileSync(source))) {
    stop(`${target} is there already and differs. Nothing was written.`)
  }
}

fs.mkdirSync(to, { recursive: true })
for (const { source, name } of copies) {
  const target = path.join(to, name)
  fs.copyFileSync(source, target)
  console.log(`${md5(fs.readFileSync(target))}  ${name}`)
}
console.log(`Built ${path.resolve(to)}`)
