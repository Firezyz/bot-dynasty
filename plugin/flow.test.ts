import { assert, test } from 'orca/testing'
import { courtService, answerFor } from './flow.ts'
import { officials, botName } from './officials.ts'

function fixture() {
  const storage = new Map<string, string>()
  let reply = '承办：礼部｜文辞'
  let prompt = ''
  let session = ''
  let lost = false
  let waiting = false
  const sent: string[] = []
  const rows = officials.map(([id, name, office]) => ({
    id,
    name: botName(name),
    specialty: 'Bot Dynasty · ' + office + '。',
    agent: 'codex',
    paused: false,
  }))
  const call = async (args: string[]): Promise<Record<string, unknown>> => {
    if (args[0] === 'bot') return { bot: args[3], chats: [{ id: args[3], home: true, homeOf: 'owner' }] }
    if (args[1] === 'send') {
      session = args[2].slice('orca_session_id:'.length)
      sent.push(officials.find((o) => botName(o[1]) === session)?.[1] ?? session)
      prompt = args[3]
      if (lost) throw Error()
      return { status: 'accepted', receipt: { orcaSessionId: session, requestId: 'ticket' } }
    }
    if (args[1] === 'wait')
      return waiting
        ? { status: 'timed_out' }
        : {
            status: 'done',
            outcome: 'success',
            turn: 'own',
            requestId: 'ticket',
            orcaSessionId: session,
          }
    if (args[1] === 'read')
      return {
        orcaSessionId: session,
        entries: [
          { kind: 'message', role: 'user', text: prompt },
          { kind: 'message', role: 'assistant', text: reply },
        ],
      }
    throw Error()
  }
  function mount() {
    return courtService(
      {
        get: async (key) => storage.get(key),
        set: async (_, data) => {
          storage.set(_, data)
        },
      },
      call,
      async () => rows,
      () => {},
      false,
    )
  }
  let court = mount()
  const issue = (dept = '') => court.request({ op: 'issue', title: '宫廷朝堂联调测试', dept })
  async function current() {
    const result = await court.request({ op: 'list' })
    if (!('tasks' in result) || !result.tasks?.length) throw Error('Missing order')
    return result.tasks[0]
  }
  async function act(action: string) {
    const row = await current()
    return court.request({ op: 'act', id: row.id, version: row.updatedAt, action, note: '修订交付物' })
  }
  async function turn(text = '回执') {
    await court.tick()
    reply = text
    await court.tick()
  }
  return {
    send: (input: object) => court.request(input),
    sent,
    rows,
    current,
    issue,
    act,
    turn,
    tick: () => court.tick(),
    restart: () => {
      court = mount()
    },
    wait: (w: boolean) => {
      waiting = w
    },
    lose: () => {
      lost = true
    },
    prompt: () => prompt,
  }
}

test('Real roles handle a multi-department order and return to the emperor', async () => {
  const f = fixture()
  await f.issue()
  assert.ok('error' in (await f.issue()))
  await f.turn('承办：礼部、钦天监｜联办')
  await f.turn()
  await f.turn()
  await f.turn('准奏。可以办理')
  for (let i = 0; i < 4; i++) await f.turn()
  await f.turn('臣呈最终成果')
  assert.deepEqual(f.sent, [
    '苏培盛',
    '太子',
    '中书省',
    '门下省',
    '尚书省',
    '礼部',
    '钦天监',
    '尚书省',
    '苏培盛',
  ])
  const t = await f.current()
  assert.equal(t.state, 'Review')
  assert.equal(t.output, '臣呈最终成果')
  assert.ok(t.todos.every((item) => item.status === 'completed'))
  await f.act('reject')
  await f.tick()
  assert.ok(f.prompt().includes('修订交付物'))
  assert.equal(f.sent.at(-1), '中书省')
})

test('A paused receipt survives restart and cancellation stops all later deliveries', async () => {
  const f = fixture()
  await f.issue('兵部')
  await f.tick()
  f.wait(true)
  await f.tick()
  await f.act('stop')
  await f.tick()
  f.restart()
  f.wait(false)
  await f.act('resume')
  await f.tick()
  assert.equal((await f.current()).targetDept, '兵部')
  assert.equal((await f.current()).org, '太子')
  await f.act('cancel')
  await f.tick()
  assert.deepEqual(f.sent, ['苏培盛'])
  assert.equal((await f.current()).state, 'Cancelled')
})

test('Do not auto-resend a lost acknowledgment or accept an unrelated reply', async () => {
  const f = fixture()
  f.lose()
  await f.issue()
  await f.tick()
  f.restart()
  await f.tick()
  assert.deepEqual(f.sent, ['苏培盛'])
  assert.equal((await f.current()).retrySend, true)
  const message = (role: string, text: string) => ({ kind: 'message', role, text })
  assert.equal(
    answerFor([message('user', 'tag'), message('user', 'other'), message('assistant', 'secret')], 'tag'),
    '',
  )
})

test('Only local, unique and enabled officials are allowed', async () => {
  const f = fixture()
  assert.ok('error' in (await f.issue('其他助手')))
  f.rows.push({ ...f.rows[11] })
  assert.ok('error' in (await f.issue()))
  f.rows.pop()
  f.rows[0].paused = true
  await f.issue()
  await f.turn('承办：户部｜财务')
  await f.tick()
  assert.equal((await f.current()).state, 'Blocked')
  assert.deepEqual(f.sent, ['苏培盛'])
})

test('Two vetoes must reach the emperor before any department executes', async () => {
  const f = fixture()
  await f.issue('工部')
  await f.turn()
  await f.turn()
  for (let i = 0; i < 2; i++) {
    await f.turn()
    await f.turn('封驳，请补充')
  }
  assert.equal((await f.current()).veto, true)
  assert.ok('error' in (await f.act('approve')))
  await f.tick()
  assert.ok(!f.sent.includes('工部'))
})

test('Only explicit imperial approval closes a completed order', async () => {
  const f = fixture()
  await f.issue()
  await f.turn('承办：工部｜运维')
  await f.turn()
  await f.turn()
  await f.turn('准奏')
  for (let i = 0; i < 4; i++) await f.turn()
  f.restart()
  await f.tick()
  assert.equal((await f.current()).state, 'Review')
  await f.act('approve')
  assert.equal((await f.current()).state, 'Done')
  assert.ok('error' in (await f.act('reject')))
})

test('Ambiguous steward replies cannot choose a department', async () => {
  const f = fixture()
  await f.issue()
  await f.turn('不应转工部，请陛下澄清')
  await f.tick()
  assert.deepEqual(f.sent, ['苏培盛'])
  assert.equal((await f.current()).state, 'Blocked')
})

test('All seven handlers can receive the same order across twelve named home chats', async () => {
  const f = fixture()
  await f.issue()
  await f.turn('承办：礼部、吏部、户部、兵部、刑部、工部、钦天监｜会办')
  await f.turn()
  await f.turn()
  await f.turn('准奏')
  for (let i = 0; i < 10; i++) await f.turn('已呈结果')
  assert.deepEqual([...new Set(f.sent)].sort(), officials.map((o) => o[1]).sort())
  const result = await f.current()
  assert.equal(result.state, 'Review')
  assert.equal(result.todos.filter((item) => item.status === 'completed').length, 7)
  assert.equal(f.sent.length, 14)
})

test('A continued conversation survives a restart without reopening or reassigning an approved order', async () => {
  const f = fixture()
  await f.issue('礼部')
  await f.turn()
  await f.turn()
  await f.turn()
  await f.turn('准奏')
  for (let i = 0; i < 4; i++) await f.turn('春风送暖')
  await f.act('approve')
  const approved = await f.current()
  const ask = { op: 'follow', id: approved.id, org: '苏培盛', question: '刚才的贺词是什么？' }
  assert.ok('error' in (await f.send({ ...ask, org: '兵部' })))
  assert.ok('error' in (await f.send({ ...ask, org: '其他助手' })))
  assert.ok('error' in (await f.send({ ...ask, question: '  ' })))
  assert.ok('id' in (await f.send(ask)))
  assert.ok('error' in (await f.send(ask)))
  await f.tick()
  assert.ok(f.prompt().includes('春风送暖'))
  assert.ok(f.prompt().includes('刚才的贺词是什么？'))
  f.restart()
  await f.tick()
  const first = await f.current()
  assert.equal(first.follows[0].answer, '春风送暖')
  await f.send({ ...ask, org: '礼部', question: '再给一个对句。' })
  await f.turn('细雨迎新')
  assert.ok(f.prompt().includes('刚才的贺词是什么？'))
  const last = await f.current()
  assert.equal(last.follows[1].answer, '细雨迎新')
  assert.equal(last.state, 'Done')
  assert.equal(last.updatedAt, approved.updatedAt)
  assert.deepEqual(last.flow_log, approved.flow_log)
  assert.deepEqual(f.sent.slice(-2), ['苏培盛', '礼部'])
  assert.ok(!JSON.stringify(last).includes('ticket'))
  const raw = await f.send({ op: 'exchange', id: last.id, index: 1 })
  assert.ok('prompt' in raw && raw.prompt.includes('承办') && !raw.prompt.includes('【Bot Dynasty'))
})

test('Failed question delivery stays separate from a paused workflow and is not retried', async () => {
  const f = fixture()
  await f.issue()
  await f.act('stop')
  const t = await f.current()
  f.lose()
  await f.send({ op: 'follow', id: t.id, org: '苏培盛', question: '进度如何？' })
  await f.tick()
  f.restart()
  await f.tick()
  const row = await f.current()
  assert.ok(row.follows[0].error)
  assert.equal(row.state, 'Blocked')
  assert.deepEqual(f.sent, ['苏培盛'])
})

test('Legacy lookup matches only the exact order, question and reply in the named home chat', async () => {
  const legacy = {
    id: 'BD-legacy',
    title: '拟定一条简讯',
    flow_log: [{ from: '礼部', to: '尚书省', remark: '本旨答复' }],
  }
  const msg = (role: string, text: string) => ({ role, text, kind: 'message' })
  const entries = [
    msg('user', 'private'),
    msg('assistant', 'unrelated'),
    msg('user', '【Bot Dynasty BD-legacy · 1 · nonce】指令原文\n原旨 "拟定一条简讯"'),
    msg('assistant', '本旨答复'),
    msg('user', 'another'),
    msg('assistant', 'another reply'),
  ]
  const court = courtService(
    {
      get: async (key) => (key === 'dynasty.orders.v1' ? JSON.stringify([legacy]) : null),
      set: async () => {},
    },
    async (args) =>
      args[0] === 'bot'
        ? { bot: '礼部尚书 吴襄', chats: [{ home: true, homeOf: 'owner', id: 'home' }] }
        : { orcaSessionId: 'home', entries },
    async () => fixture().rows,
    () => {},
    false,
  )
  const req = { op: 'exchange', id: legacy.id, index: 0 }
  assert.deepEqual(await court.request(req), {
    prompt: '指令原文\n原旨 "拟定一条简讯"',
    reply: '本旨答复',
  })
  legacy.title = '其他任务'
  assert.ok('error' in (await court.request(req)))
})
