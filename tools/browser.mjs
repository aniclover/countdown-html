// Opens the page in a headless browser. Nothing is served over the network:
// every request is answered from this repository and the two folders beside it.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const ORIGIN = 'http://countdown.test'

export async function launch () {
  // PLAYWRIGHT: path of an installed playwright or playwright-core, if it is not in node_modules.
  // CHROMIUM: path of a browser, if Playwright's own one is not installed.
  const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')
  return chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
}

// lottie, animations: the folders the page sees as ../lottie/ and ../countdown-au27-v2/
export async function serve (context, { lottie, animations }) {
  await context.route(ORIGIN + '/**', async (route) => {
    const [top, ...rest] = decodeURIComponent(new URL(route.request().url()).pathname).slice(1).split('/')
    const root = { 'countdown-html': REPO, lottie, 'countdown-au27-v2': animations }[top]
    const file = root && path.join(root, ...rest)
    if (file && fs.existsSync(file)) await route.fulfill({ path: file })
    else await route.fulfill({ status: 404, body: '' })
  })
}
