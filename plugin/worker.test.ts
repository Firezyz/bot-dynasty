import type { JsonValue } from 'orca/worker'
import { assert, mountWorker, test } from 'orca/testing'
import * as worker from './worker.ts'

test('Only the five Edict operations and valid local ports are accepted', async () => {
  const runtime = await mountWorker(worker)
  try {
    const cases: Record<string, JsonValue>[] = [
      { route: 'agent-config' },
      { route: 'live-status', port: 0 },
      { route: 'create-task', body: { title: '短' } },
      { route: 'review-action', body: { taskId: '1', action: 'resume' } },
    ]
    for (const request of cases) {
      const value = await runtime.request('edict', { port: 7891, token: '', ...request })
      assert.deepEqual(value, { ok: false, error: '传旨请求格式有误' })
    }
    assert.deepEqual(runtime.refusals, [])
  } finally {
    await runtime.deactivate()
  }
})

test('Only routes an approved payload to loopback and strips extra metadata', async () => {
  const runtime = await mountWorker(worker)
  const before = globalThis.fetch
  const calls: { url: string; options?: RequestInit }[] = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url: String(url), options })
      return Response.json({ ok: true, taskId: 'JJC-test', internal: 'not for the frame' })
    }
    const title = '整理本周工作进展',
      targetDept = '礼部'
    const answer = await runtime.request('edict', {
      route: 'create-task',
      port: 7891,
      token: '',
      body: { title, targetDept, org: '其他', params: { routeReason: '拟文' } },
    })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'http://127.0.0.1:7891/api/create-task')
    assert.equal(calls[0].options?.redirect, 'error')
    assert.deepEqual(JSON.parse(String(calls[0].options?.body)), {
      title,
      targetDept,
      params: { steward: '苏培盛', routeReason: '拟文' },
    })
    assert.deepEqual(answer, { ok: true, taskId: 'JJC-test' })
  } finally {
    globalThis.fetch = before
    await runtime.deactivate()
  }
})

test('Report a lost acknowledgment without retrying the command', async () => {
  const runtime = await mountWorker(worker)
  const before = globalThis.fetch
  let attempts = 0
  try {
    globalThis.fetch = async () => {
      attempts++
      throw new Error('offline')
    }
    const answer = await runtime.request('edict', {
      route: 'task-action',
      port: 7891,
      token: '',
      body: { taskId: 'JJC-test', action: 'stop' },
    })
    assert.equal(attempts, 1)
    assert.deepEqual(answer, { ok: false, error: 'Edict 未确认操作，请核对圣旨簿后再试' })
  } finally {
    globalThis.fetch = before
    await runtime.deactivate()
  }
})

test('Only expose local court roles and the role marker', () => {
  const bots = [
    {
      id: 'a',
      name: '宝亲王 弘历',
      specialty: 'Bot Dynasty · 宝亲王。私密内容',
      agent: 'codex',
      path: 'private',
    },
    { id: 'b', name: '宝亲王 弘历', onClient: 'remote' },
    { id: 'c', name: '其他助手' },
    { id: 'd', name: '总管太监 苏培盛', paused: true, specialty: '其他。' },
  ]
  assert.deepEqual(worker.summarizeRoster({ ok: true, result: { bots } }), [
    { id: 'a', name: '宝亲王 弘历', specialty: 'Bot Dynasty · 宝亲王。', agent: 'codex', paused: false },
    { id: 'd', name: '总管太监 苏培盛', specialty: '', agent: '', paused: true },
  ])
})
