import { homedir } from 'node:os'
import { join } from 'node:path'
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { inspectBots } from './orcaHost.ts'
import { updateSoul } from '../src/groupRules.ts'

const apply = process.argv.includes('--apply')
const base = join(homedir(), '.orca', 'bots')
const rows = inspectBots()
if (rows.some((r) => r.state !== 'ready')) throw Error('请先检查 npm run bots:check，未修改任何角色。')
const plan = []
for (const item of readdirSync(base, { withFileTypes: true })) {
  if (!item.isDirectory()) continue
  const dir = join(base, item.name)
  const botFile = join(dir, 'bot.json')
  if (!lstatSync(botFile, { throwIfNoEntry: false })?.isFile()) continue
  const meta = JSON.parse(readFileSync(botFile, 'utf8'))
  const row = rows.find((r) => r.botId === meta.id && r.name === meta.name)
  if (!row) continue
  const path = join(dir, 'SOUL.md')
  if (!lstatSync(path).isFile()) throw Error('角色身份文件不可用')
  const prev = readFileSync(path, 'utf8')
  if (!prev.includes('Bot Dynasty · ' + row.office + '。')) throw Error('请核对 ' + row.name + ' 的身份')
  plan.push({ name: row.name, path, prev, next: updateSoul(prev, row.role) })
}
if (plan.length !== rows.length || new Set(plan.map((p) => p.name)).size !== rows.length)
  throw Error('Bot 身份文件不唯一，请核对本机目录。')
for (const p of plan) {
  if (p.next !== p.prev && apply) {
    if (readFileSync(p.path, 'utf8') !== p.prev) throw Error('身份内容有变，请重新核对')
    writeFileSync(p.path, p.next)
  }
  console.log(p.name, p.prev === p.next ? '已一致' : apply ? '已更新' : '待应用')
}
