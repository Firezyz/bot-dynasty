import { botName, officials } from '../plugin/officials.ts'
import type { GroupTurn } from '../plugin/group.ts'
import { owner, type Task } from './court.ts'

export function relatedTo(task: Task, role: string) {
  const official = officials.find((o) => o[1] === role)
  const names = new Set([role, botName(role)])
  if (official) for (const value of [official[0], official[2], official[5]]) names.add(value)
  const matches = (label?: string) => !!label && names.has(label.trim())
  return (
    matches(task.org) ||
    matches(owner(task)) ||
    matches(task.templateParams?.steward) ||
    !!task.targetDept?.split(/[、,，]/).some(matches) ||
    !!task.flow_log?.some((event) => matches(event.from) || matches(event.to)) ||
    !!task.follows?.some((f) => matches(f.org))
  )
}

export function groupOrders(turns: GroupTurn[]) {
  const orders: GroupTurn[][] = []
  for (const turn of turns) {
    const prior = orders.at(-1)
    if (prior && turn.continuation && prior[0].question === turn.question) prior.push(turn)
    else orders.push([turn])
  }
  return orders.reverse()
}

export function replyStatus(turn: GroupTurn) {
  if (turn.waiting) return '办理中'
  if (!turn.answer) return '待核对'
  if (/^【回奏】/.test(turn.answer)) return '已回奏'
  if (/^【协办复命】/.test(turn.answer)) return '已复命'
  if (/^【封驳】/.test(turn.answer)) return '已封驳'
  if (officials.some((o) => turn.answer.includes('@' + botName(o[1])))) return '已转交'
  return '已回复'
}
