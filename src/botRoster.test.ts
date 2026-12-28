import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planRoster, roster } from './botRoster.ts'
import { officials } from './court.ts'

const local = roster.map((r) => ({
  id: 'bot-' + r.id,
  name: r.name,
  specialty: r.purpose,
  agent: 'codex',
}))

test('朝堂全部角色对应独立的 Bot，皇帝无需账号', () => {
  assert.equal(roster.length, 12)
  assert.deepEqual(new Set(roster.map((r) => r.id)), new Set(officials.map((o) => o[0])))
  assert.equal(new Set(roster.map((r) => r.name)).size, 12)
  assert.equal(roster[0].name, '总管太监 苏培盛')
  assert.ok(roster.every((r) => r.name.startsWith(r.office + ' ') && r.name.split(' ').length === 2))
})
test('初始化可安全重跑，部分完成后只补缺失角色', () => {
  assert.ok(planRoster(local).every((r) => r.state === 'ready'))
  const partial = planRoster([...local.slice(1), { id: 'existing', name: '其他助手' }])
  assert.deepEqual(
    partial.filter((r) => r.state === 'missing').map((r) => r.id),
    ['supeisheng'],
  )
})
test('不认领外部同名、重复、暂停和其他主机的 Bot', () => {
  const planned = planRoster([
    { ...local[0], specialty: '其他职责' },
    local[1],
    { ...local[1], id: 'duplicate' },
    { ...local[2], paused: true },
    { ...local[3], on: 'remote' },
  ])
  assert.deepEqual(
    planned.slice(0, 4).map((r) => r.state),
    ['conflict', 'conflict', 'paused', 'missing'],
  )
})

test('初始化文档逐人匹配实际职责，旧名不会重复创建', async () => {
  const { readFileSync } = await import('node:fs')
  const guide = readFileSync(new URL('../docs/bot-initialization.md', import.meta.url), 'utf8')
  for (const row of roster)
    assert.ok(guide.includes('| ' + row.role + ' | ' + row.name + ' | ' + row.purpose + ' |'))
  assert.equal(
    planRoster([{ id: 'old', name: '苏培盛', specialty: 'Bot Dynasty · 司礼太监。' }])[0].state,
    'conflict',
  )
})
