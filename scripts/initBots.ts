import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { inspectBots, orca } from './orcaHost.ts'

const dir = new URL('../.local/', import.meta.url)
const stateFile = new URL('orca-bots.json', dir)
const offersFile = new URL('pending-offers.json', dir)
const options = process.argv.slice(2)
const check = options.includes('--check')

function report() {
  const rows = inspectBots()
  const ready = rows.filter((r) => r.state === 'ready')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const next =
    JSON.stringify(
      {
        roles: Object.fromEntries(
          rows.map((r) => [r.id, { name: r.name, state: r.state, botId: r.botId, agent: r.agent }]),
        ),
      },
      null,
      2,
    ) + '\n'
  if (!existsSync(stateFile) || readFileSync(stateFile, 'utf8') !== next)
    writeFileSync(stateFile, next, { mode: 0o600 })
  console.table(
    rows.map(({ name, office, state, agent }) => ({ name, office, state, agent: agent ?? '-' })),
  )
  console.log('朝堂 Bot 已就绪 ' + ready.length + '/' + rows.length)
  return rows
}

function offerMissing(rows: ReturnType<typeof inspectBots>) {
  const offered = new Set<string>(
    existsSync(offersFile) ? JSON.parse(readFileSync(offersFile, 'utf8')) : [],
  )
  for (const role of rows) {
    if (role.state !== 'missing') continue
    if (offered.has(role.id) && !options.includes('--retry-offers')) {
      console.log(role.name + ' 已提议，等待在 Orca 中接受')
      continue
    }
    orca([
      'bot',
      'create',
      '--offer',
      '--name',
      role.name,
      '--purpose',
      role.purpose,
      '--agent',
      'codex',
    ])
    offered.add(role.id)
    writeFileSync(offersFile, JSON.stringify([...offered], null, 2) + '\n', { mode: 0o600 })
    console.log(role.name + ' 已提议，请在 Orca 中接受')
  }
}

try {
  let rows = report()
  if (!check && rows.some((r) => r.state === 'missing')) {
    if (options.includes('--offer')) {
      offerMissing(rows)
      rows = report()
    } else console.log('从 Orca Bot 聊天中运行 npm run bots:init -- --offer 可按名单申请创建。')
  }
  if (rows.some((r) => r.state !== 'ready')) process.exitCode = 1
} catch (error) {
  console.error(error instanceof Error ? error.message : '无法核对角色')
  console.error(
    '请检查 Orca 和本机 CLI。创建申请只能从现有 Bot 聊天中发起。详见 docs/bot-initialization.md。',
  )
  process.exitCode = 2
}
