import { botName, officials } from '../plugin/officials.ts'

export type Seat = { role: string; state: string; at: number; answer: string }
export function handoffs(member: Seat) {
  if (member.state !== '已回复') return []
  if (/^\s*【回奏】/.test(member.answer)) return ['皇上']
  return officials
    .map((o) => o[1])
    .filter((role) => role !== member.role && member.answer.includes('@' + botName(role)))
}
export function groupFlights(before: Seat[], after: Seat[]) {
  return after.flatMap((member) => {
    const prev = before.find((p) => p.role === member.role)
    if (
      !prev ||
      !member.at ||
      member.at < prev.at ||
      prev.state === '读取失败' ||
      prev.state === '待核对' ||
      (member.at === prev.at && prev.state === member.state)
    )
      return []
    if (member.state === '处理中' && member.role === '苏培盛') return [{ from: '皇上', to: member.role }]
    return handoffs(member).map((to) => ({ from: member.role, to }))
  })
}
export function groupActivity(members: Seat[], now: number) {
  const working = members.filter((m) => m.state === '处理中')
  const latest = members.find((m) => m.at > 0)
  const focus = working[0] ?? latest
  const recent = focus && now - focus.at < 25000
  const visible = working.length > 0 || recent
  const targets = focus ? handoffs(focus) : []
  const person = (role: string) => botName(role).split(' ').at(-1)
  const sender = working.length
    ? members.find(
        (m) => m.at > 0 && Math.abs(m.at - focus.at) < 10000 && handoffs(m).includes(focus.role),
      )
    : undefined
  const name = focus ? person(focus.role) : ''
  const caption = working.length
    ? working.length > 1
      ? working.map((m) => person(m.role)).join('、') + ' 正在办理'
      : (sender ? person(sender.role) + ' → ' : '') + name + ' 正在办理'
    : targets[0] === '皇上'
      ? name + ' 已回奏'
      : targets.length
        ? name + ' → ' + targets.map(person).join('、')
        : focus
          ? name + ' ' + focus.state
          : '百官候旨'
  const speech = working.length
    ? '群议中'
    : targets[0] === '皇上'
      ? '臣已回奏'
      : targets.length
        ? '转交' + person(targets[0])
        : focus?.state
  return { working, focus, caption, speech, visible, context: sender?.answer || focus?.answer || '' }
}
