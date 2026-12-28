import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'vite'

const host =
  process.env.ORCA_CLI_COMMAND ||
  (process.env.ORCA_DEV_REPO_ROOT ? 'orca-dev' : process.platform === 'linux' ? 'orca-ide' : 'orca')
const run = (bin, args) => execFileSync(bin, args, { stdio: 'inherit' })
const orca = (action, path) => run(host, ['plugin', action, path, '--json'])
const read = (file) => readFileSync(file, 'utf8')

orca('types', 'plugin')
run('node_modules/.bin/tsc', ['--noEmit'])
run('node_modules/.bin/tsc', ['-p', 'scripts'])
run('node_modules/.bin/tsc', ['-p', 'plugin'])
await build({
  mode: 'orca',
  base: './',
  build: { outDir: 'plugin/panel', emptyOutDir: true, modulePreload: false },
})
const notices = ['react', 'react-dom', 'scheduler', 'lucide-react'].map((dep) => {
  const dir = 'node_modules/' + dep
  return dep + ' ' + JSON.parse(read(dir + '/package.json')).version + '\n\n' + read(dir + '/LICENSE')
})
writeFileSync('plugin/THIRD-PARTY.txt', notices.join('\n\n'))
orca('test', 'plugin')
orca('check', 'plugin')
const folder = 'bot-dynasty'
const path = resolve('release', folder)
rmSync(path, { recursive: true, force: true })
mkdirSync(path, { recursive: true })
for (const file of [
  'panel',
  'orca-plugin.json',
  'worker.ts',
  'officials.ts',
  'flow.ts',
  'group.ts',
  'README.md',
  'THIRD-PARTY.txt',
  'icon.png',
])
  cpSync('plugin/' + file, path + '/' + file, { recursive: true })
cpSync('docs/bot-initialization.md', path + '/bot-initialization.md')
const html = read(path + '/panel/index.html')
if (/(?:src|href)="(?:\/|https?:)/.test(html)) throw new Error('Panel resources must be relative')
for (const file of readdirSync(path + '/panel/assets').filter((f) => f.endsWith('.css'))) {
  if (!read(path + '/panel/assets/' + file).includes('../audience.png'))
    throw new Error('Missing relative audience background')
}
orca('validate', path)
const zip = 'bot-dynasty-' + JSON.parse(read(path + '/orca-plugin.json')).version + '.zip'
rmSync('release/' + zip, { force: true })
execFileSync('zip', ['-Xqr', zip, folder], {
  cwd: 'release',
  env: { ...process.env, COPYFILE_DISABLE: '1' },
})
console.log('Packaged release/' + zip)
