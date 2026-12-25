// The page's lists, read from its source.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { REPO } from '../tools/browser.mjs'

const source = fs.readFileSync(path.join(REPO, 'countdown.html'), 'utf8')

function literal (name, close) {
  const found = new RegExp(`(?:const|var) ${name} = ([\\[{][\\s\\S]*?\\n {6}\\${close})`).exec(source)
  if (!found) throw new Error(`${name} is not in countdown.html`)
  return vm.runInNewContext(`(${found[1]})`)
}

export const regions = () => literal('CITY_OFFSETS', ']')
export const hosts = () => literal('CITY_HOSTS', '}')
