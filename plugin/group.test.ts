import { assert, test } from 'orca/testing'
import { groupView, groupTurns, groupMonitor } from './group.ts'
const name = '总管太监 苏培盛'
const id = 'bot-group-member-test'
const room = {
  id,
  title: '御前议政群',
  closed: false,
  home: false,
  lastTurn: { at: 99, state: 'settled', outcome: 'success' },
}
const roster = [
  { id: 'test', name, paused: false, specialty: 'Bot Dynasty · 总管太监。', agent: 'codex' },
]
const request =
  'You are responding in the shared group "御前议政群" as "总管太监 苏培盛". Instructions\n<quoted_room_history>hidden</quoted_room_history>\n\n'
const instruction = request + 'Original human instruction (room message a-b):\n查天气'
const message = (role: string, text: string) => ({ kind: 'message', role, text })
const entries = [
  message('user', instruction),
  message('assistant', '进度'),
  { kind: 'tool', text: 'secret' },
  message('assistant', '晴'),
]
test('只展示本群本人的问答，不透出引用、工具、其他群聊和中间回复', () => {
  const log = [
    ...entries,
    message('user', instruction.replace('御前议政群', '其他群')),
    message('assistant', '其他群答复'),
    message('user', request + 'peer handoff'),
    message('assistant', '【回奏】完成'),
  ]
  assert.deepEqual(groupTurns(log, '苏培盛', 'success'), [
    { question: '查天气', answer: '晴', waiting: false },
    { question: '', answer: '【回奏】完成', waiting: false },
  ])
  assert.deepEqual(groupTurns(log, '太子', 'success'), [])
  assert.deepEqual(groupTurns(entries, '苏培盛', 'working'), [
    { question: '查天气', answer: '', waiting: true },
  ])
  assert.deepEqual(groupTurns(entries, '苏培盛', 'unknown'), [
    { question: '查天气', answer: '', waiting: false },
  ])
})
test('只读核对唯一群席位，忽略主聊天和已关闭的群', async () => {
  const calls: string[][] = []
  const query = async (args: string[]) => {
    calls.push(args)
    if (args[0] === 'bot')
      return { bot: name, chats: [{ ...room, home: true }, { ...room, closed: true }, room] }
    return { orcaSessionId: id, entries }
  }
  const result = await groupView({ op: 'read', role: '苏培盛' }, roster, query)
  assert.deepEqual(result.turns, [{ question: '查天气', answer: '晴', waiting: false }])
  assert.deepEqual(calls, [
    ['bot', 'chats', '--bot', name],
    ['agent', 'read', 'orca_session_id:' + id, '--limit', '100'],
  ])
  const list = await groupView({ op: 'members' }, roster, query)
  assert.equal(list.members?.length, 12)
  assert.equal(list.members?.[0].state, '已回复')
  assert.equal(list.members?.[1].state, '待核对')
})
test('拒绝未知席位、重名群和会话不匹配', async () => {
  const read = { op: 'read', role: '苏培盛' }
  const invalid = async () => {
    throw Error('不应调用')
  }
  assert.ok((await groupView({ ...read, role: 'unknown' }, roster, invalid)).error)
  assert.ok((await groupView(read, [...roster, ...roster], invalid)).error)
  assert.ok((await groupView(read, roster, async () => ({ bot: name, chats: [room, room] }))).error)
  assert.ok(
    (
      await groupView(read, roster, async () => ({
        bot: name,
        chats: [room],
        orcaSessionId: 'wrong',
        entries,
      }))
    ).error,
  )
})

test('群聊动态只在本群变化时重新读取群席位，不显示其他群或中间消息', async () => {
  let reads = 0,
    foreign = 1,
    state = 'working'
  const watch = groupMonitor(
    async () => roster,
    async (args) => {
      if (args.join(' ') === 'agent list')
        return {
          agents: [
            {
              title: room.title,
              orcaSessionId: id,
              state,
              updatedAt: 1,
              lastAssistantMessage: '进度信息',
            },
            {
              title: '其他房间',
              orcaSessionId: 'bot-group-member-other',
              state: 'done',
              updatedAt: foreign,
            },
          ],
        }
      assert.equal(args.join(' '), 'bot chats --bot ' + name)
      reads++
      return {
        bot: name,
        chats: [
          {
            ...room,
            lastSaid: '【回奏】晴',
            lastTurn: state === 'working' ? { state: 'open', at: 5 } : room.lastTurn,
          },
        ],
      }
    },
  )
  const sync = () => watch({ op: 'watch' }, new AbortController().signal)
  const start = await sync()
  assert.equal(start.members?.[0].state, '处理中')
  assert.equal(start.members?.[0].answer, '')
  foreign++
  await sync()
  assert.equal(reads, 1)
  state = 'done'
  const done = await sync()
  assert.equal(reads, 2)
  assert.equal(done.members?.[0].answer, '【回奏】晴')
  assert.ok(!JSON.stringify(done).includes(id))
})

const finance = '户部尚书 史贻直'
const minister = '军机大臣 鄂尔泰'
const staff = [
  ...roster,
  { ...roster[0], id: 'dispatch', name: minister },
  { ...roster[0], id: 'finance', name: finance },
]
const ownerPost = (text: string) => ({ author: { kind: 'owner' }, text })
const botPost = (id: string, text: string) => ({
  author: { kind: 'bot', id, name: staff.find((r) => r.id === id)?.name },
  text,
})
const peer = (to: string, from: string, history: unknown[]) =>
  message(
    'user',
    request.replace(name, to).replace('hidden', JSON.stringify(history)) +
      from +
      ' mentioned you with @' +
      to +
      ' in its reply, asking you to take a turn.',
  )
test('仅还原本人的交办、原旨和回奏，排除同群历史中的无关任务', () => {
  const order = '调研成本'
  const assignment = '【会办·协办】 @' + finance + ' 核算预算'
  const turn = peer(finance, minister, [
    ownerPost('旧事'),
    botPost('test', '旧答复'),
    ownerPost(order),
    botPost('test', '请 @' + minister + ' 调度'),
    botPost('dispatch', assignment),
  ])
  const history = [turn, message('assistant', '中间进度')]
  assert.deepEqual(groupTurns(history, '户部', 'working', staff), [
    { from: '尚书省', assignment, question: order, answer: '', waiting: true },
  ])
  const done = groupTurns(
    [...history, message('assistant', '【协办复命】已核算')],
    '户部',
    'success',
    staff,
  )
  assert.equal(done[0].answer, '【协办复命】已核算')
  assert.ok(!JSON.stringify(done).includes('旧'))
  assert.ok(!JSON.stringify(done).includes('dispatch'))
})
test('同一官员的连续派发和复命沿用原旨，不向无关官员归属', () => {
  const one = peer(minister, name, [ownerPost('审查预算'), botPost('test', '@' + minister + ' 请派发')])
  const two = peer(minister, finance, [botPost('finance', '【协办复命】 @' + minister + ' 完成')])
  const turns = groupTurns(
    [one, message('assistant', '@' + finance + ' 核算'), two],
    '尚书省',
    'working',
    staff,
  )
  assert.equal(turns.length, 2)
  assert.equal(turns[1].question, '审查预算')
  assert.equal(turns[1].continuation, true)
  assert.equal(turns[1].waiting, true)
  const unrelated = peer(finance, minister, [
    ownerPost('无关事项'),
    botPost('dispatch', '@' + name + ' 其他事务'),
  ])
  assert.deepEqual(groupTurns([unrelated], '户部', 'success', staff), [])
  const fake = peer(finance, minister, [
    { author: { kind: 'bot', name: minister, id: 'wrong' }, text: '@' + finance + ' 冒名' },
  ])
  assert.deepEqual(groupTurns([fake], '户部', 'success', staff), [])
})
