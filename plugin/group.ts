import { object, type summarizeRoster } from './flow.ts'
import { botName, officials } from './officials.ts'

const room = '御前议政群'
type Query = (args: string[]) => Promise<Record<string, unknown>>
type Roster = ReturnType<typeof summarizeRoster>
type Seat = { role: string; state: string; at: number; answer: string }
const roles = ['苏培盛', ...officials.map((o) => o[1]).filter((r) => r !== '苏培盛')]

export type GroupTurn = {
  question: string
  answer: string
  waiting: boolean
  from?: string
  assignment?: string
  continuation?: boolean
}

// Keep only the addressed hand-off and its traceable original instruction.
// A recipient's first context can contain unrelated, older conversations.
// Later contexts contain only the delta since that recipient's last turn.
function groupInput(raw: unknown, role: string, roster: Roster, previous?: GroupTurn) {
  if (
    typeof raw !== 'string' ||
    !raw.startsWith('You are responding in the shared group "' + room + '" as "' + botName(role) + '".')
  )
    return
  const prompt = raw.match(/<quoted_room_history>\s*([\s\S]*?)\s*<\/quoted_room_history>\s*([\s\S]*)$/)
  if (!prompt) return
  const direct = prompt[2].match(
    /^Original human instruction \(room message [a-z0-9-]+\):\s*([\s\S]*)$/i,
  )
  if (direct) return { question: short(direct[1].trim(), 1800) }
  const source = roles.find(
    (key) =>
      key !== role &&
      prompt[2].startsWith(botName(key) + ' mentioned you with @' + botName(role) + ' in its reply'),
  )
  if (!source) return { question: '' }
  let history: unknown
  try {
    history = JSON.parse(prompt[1])
  } catch {
    return { question: '', from: source }
  }
  if (!Array.isArray(history)) return { question: '', from: source }
  const pending = new Map<string, string>()
  let owner = ''
  let handoff: Partial<GroupTurn> & { question: string } = { question: '', from: source }
  for (const line of history) {
    if (!object(line) || !object(line.author) || typeof line.text !== 'string') continue
    const { author, text } = line
    if (author.kind === 'owner') {
      owner = short(text.trim(), 1800)
      continue
    }
    if (author.kind !== 'bot') continue
    const sender = roles.find((key) => botName(key) === author.name)
    if (!sender || !roster.some((r) => r.name === author.name && r.id === author.id && r.specialty))
      continue
    if (text.startsWith(botName(sender) + ' asked ')) continue
    const targets = roles.filter((key) => key !== sender && text.includes('@' + botName(key)))
    const root =
      pending.get(sender) ?? (sender === '苏培盛' || owner.includes('@' + botName(sender)) ? owner : '')
    pending.delete(sender)
    owner = ''
    for (const target of targets) pending.set(target, root)
    if (source === sender && targets.includes(role)) {
      // A reply to our own invitation continues the existing order even
      // when the original owner post has fallen out of the history window.
      const continuation =
        !root &&
        !!previous?.answer.includes('@' + botName(sender)) &&
        /^\s*【(协办复命|封驳|会办·审议)】/.test(text)
      handoff = {
        from: sender,
        question: continuation ? (previous?.question ?? '') : root,
        assignment: short(text.trim(), 2400),
        ...(continuation ? { continuation: true } : {}),
      }
    }
  }
  return handoff
}

async function seat(role: string, roster: Roster, query: Query) {
  const name = botName(role)
  const matches = roster.filter((r) => r.name === name)
  if (matches.length !== 1 || !matches[0].specialty) return
  const data = await query(['bot', 'chats', '--bot', name])
  if (data.bot !== name || !Array.isArray(data.chats)) return
  const rooms = data.chats
    .filter(object)
    .filter(
      (c) =>
        c.home === false &&
        c.closed === false &&
        c.title === room &&
        typeof c.id === 'string' &&
        c.id.startsWith('bot-group-member-'),
    )
  if (rooms.length !== 1) return
  return { chat: rooms[0], paused: matches[0].paused }
}
function short(text: string, max: number) {
  return text.length > max ? text.slice(0, max) + '…（长消息请在群中查看）' : text
}
export function groupTurns(
  entries: unknown,
  role: string,
  status: 'working' | 'success' | 'unknown',
  roster: Roster = [],
) {
  const turns: GroupTurn[] = []
  if (!Array.isArray(entries)) return turns
  let current: (typeof turns)[number] | undefined
  for (const entry of entries.filter(object)) {
    if (entry.kind !== 'message') continue
    if (entry.role === 'user') {
      const input = groupInput(entry.text, role, roster, turns.at(-1))
      current = input ? { ...input, answer: '', waiting: false } : undefined
      if (current) turns.push(current)
    } else if (
      current &&
      entry.role === 'assistant' &&
      typeof entry.text === 'string' &&
      entry.text.trim()
    ) {
      current.answer = short(entry.text.trim(), 10000)
    }
  }
  if (status !== 'success' && current) {
    current.answer = ''
    current.waiting = status === 'working'
  }
  const result = turns.filter((t) => t.question || t.assignment || t.answer || t.waiting).slice(-30)
  // Bound the panel response while preserving the newest reports.
  let remaining = 190000
  for (const t of result.slice().reverse()) {
    t.answer = short(
      t.answer,
      Math.max(400, remaining - t.question.length - (t.assignment?.length ?? 0)),
    )
    remaining -= t.question.length + (t.assignment?.length ?? 0) + t.answer.length
  }
  return result
}

export async function groupView(input: unknown, roster: Roster, query: Query) {
  if (!object(input)) return { error: '无效请求' }
  if (input.op === 'members') {
    const members: Seat[] = []
    for (const role of roles) {
      const result: Seat = { role, state: '待核对', at: 0, answer: '' }
      members.push(result)
      try {
        const match = await seat(role, roster, query)
        if (!match) continue
        const { chat, paused } = match
        const last = object(chat.lastTurn) ? chat.lastTurn : null
        const success = last?.state === 'settled' && last.outcome === 'success'
        result.state = paused
          ? '已暂停'
          : success
            ? '已回复'
            : last?.state === 'open'
              ? '处理中'
              : last
                ? '待核对回复'
                : '已入群'
        if (last && typeof last.at === 'number') result.at = last.at
        if (result.at) {
          if (success && typeof chat.lastSaid === 'string') result.answer = short(chat.lastSaid, 180)
        }
      } catch {
        result.state = '读取失败'
      }
    }
    return { members }
  }
  if (input.op !== 'read' || typeof input.role !== 'string' || !roles.includes(input.role))
    return { error: '无效席位' }
  const match = await seat(input.role, roster, query)
  const id = match?.chat.id
  if (typeof id !== 'string') return { error: '请核对该官员和同名群聊' }
  const log = await query(['agent', 'read', 'orca_session_id:' + id, '--limit', '100'])
  if (log.orcaSessionId !== id || !Array.isArray(log.entries)) return { error: '无法核对群聊记录' }
  const last = object(match?.chat.lastTurn) ? match.chat.lastTurn : null
  const status =
    last?.state === 'open'
      ? 'working'
      : last?.state === 'settled' && last.outcome === 'success'
        ? 'success'
        : 'unknown'
  return {
    turns: groupTurns(log.entries, input.role, status, roster),
    limited: !!log.limited || log.entries.filter((e) => object(e) && e.role === 'user').length > 30,
  }
}

// Use the host session list only as a change signal. The member summaries
// always come from the verified bot + room pairs above, never from other
// sessions or an agent's in-progress assistant text.
export function groupMonitor(
  readRoster: (signal: AbortSignal) => Promise<Roster>,
  call: (args: string[], signal: AbortSignal) => Promise<Record<string, unknown>>,
) {
  let cached: Awaited<ReturnType<typeof groupView>> | undefined
  let fingerprint = ''
  let until = 0
  return async (input: unknown, signal: AbortSignal) => {
    const query: Query = (args) => call(args, signal)
    if (!object(input) || input.op !== 'watch') {
      if (object(input) && input.op === 'members') until = 0
      return groupView(input, await readRoster(signal), query)
    }
    const live = await query(['agent', 'list'])
    if (!Array.isArray(live.agents)) throw Error('无法读取群聊动态')
    const key = live.agents
      .filter(object)
      .filter(
        (a) =>
          a.title === room &&
          typeof a.orcaSessionId === 'string' &&
          a.orcaSessionId.startsWith('bot-group-member-'),
      )
      .map((a) => [a.orcaSessionId, a.state, a.state === 'working' ? 0 : a.updatedAt].join('/'))
      .sort()
      .join('|')
    if (cached && key === fingerprint && Date.now() < until) return cached
    const result = await groupView({ op: 'members' }, await readRoster(signal), query)
    if (signal.aborted) throw Error('群聊同步已中止')
    const incomplete = result.members?.some((s) => s.state === '读取失败')
    const active = result.members?.some((s) => s.state === '处理中')
    // If a host truncates its list or chat metadata lags a lifecycle event,
    // reconcile directly. Idle panels normally run just one command per tick.
    until = Date.now() + (incomplete || live.truncated ? 5000 : active ? 12000 : 60000)
    cached = result
    fingerprint = key
    return result
  }
}
