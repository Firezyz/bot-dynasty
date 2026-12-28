import { test } from 'node:test'
import assert from 'node:assert/strict'
import { issue } from './court.ts'
import { recordView, matchesLine, newest } from './journal.ts'
test('对话保留原旨、批示与追问，按时间排列并支持搜索官名和回复', () => {
  const t = issue('请礼部拟贺词', '礼部', 100)
  t.id = 'BD-1'
  t.flow_log?.push({ at: new Date(200).toISOString(), from: '礼部', to: '尚书省', remark: '春意盎然' })
  t.follows = [
    {
      org: '礼部',
      question: '能否更简练？',
      at: new Date(150).toISOString(),
      answer: '春来',
      answeredAt: new Date(300).toISOString(),
    },
  ]
  t.state = 'Done'
  const r = recordView(t, 'Orca 实办')
  assert.equal(r.bucket, 4)
  assert.deepEqual(
    r.lines.map((l) => l.text),
    [t.title, '能否更简练？', '春意盎然', '春来'],
  )
  assert.ok(matchesLine(r.last, '吴襄'))
  assert.ok(matchesLine(r.last, '春来'))
  assert.equal([recordView(issue('核对账目收入', '户部', 260), '演示'), r].sort(newest)[0].key, r.key)
})
