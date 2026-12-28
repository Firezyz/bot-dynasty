import { assert, test } from 'orca/testing'
import { courtService, answerFor } from './flow.ts'
import { officials, botName } from './officials.ts'

function fixture() {
  let value: string | null = null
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
        get: async () => value,
        set: async (_, data) => {
          value = data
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
  assert.ok((await f.issue()).error)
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
  assert.ok((await f.issue('其他助手')).error)
  f.rows.push({ ...f.rows[11] })
  assert.ok((await f.issue()).error)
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
  assert.ok((await f.act('approve')).error)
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
  assert.ok((await f.act('reject')).error)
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
