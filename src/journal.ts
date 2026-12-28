import { botName } from '../plugin/officials.ts'
import { closed, forReview, owner, stages, type Task } from './court.ts'

export type Source = 'Orca 实办' | 'Edict' | '演示'
export type Line = {
  sender: string
  at: string
  text: string
  label: string
  index?: number
  busy?: boolean
}
export type RecordView = ReturnType<typeof recordView>

export const filters = ['全部', '办理中', '待御批', '已暂停', '已归档']
export function recordView(t: Task, source: Source) {
  const real = source === 'Orca 实办'
  const lines: Line[] = []
  const first = t.flow_log?.[0]
  lines.push({ sender: '皇上', text: t.title, label: '颁旨', at: first?.at ?? t.updatedAt })
  t.flow_log?.forEach((e, i) => {
    if (i === 0 && e.from === '皇上') return
    const control =
      real && !e.exchange && (e.from === e.to || e.from === '皇上' || e.remark.startsWith('撤回圣旨'))
    const transfer = real && !control
    lines.push({
      sender: control
        ? e.from === '皇上' || e.remark.startsWith('撤回圣旨')
          ? '皇上'
          : '朝堂'
        : e.from,
      text: e.remark || '已流转',
      at: e.at,
      label: control
        ? '批示与状态'
        : real
          ? e.to === '皇上'
            ? '呈报'
            : '转 ' + botName(e.to)
          : '至 ' + botName(e.to),
      index: transfer ? i : undefined,
    })
  })
  if (t.output && !lines.some((l) => l.text === t.output))
    lines.push({ sender: '朝堂', text: t.output, label: '回奏', at: t.updatedAt })
  if (t.pendingInstruction && !closed(t) && t.state !== 'Blocked')
    lines.push({
      sender: t.org,
      at: t.updatedAt,
      label: '已送达',
      text: t.pendingInstruction,
      busy: true,
    })
  for (const f of t.follows ?? []) {
    lines.push({ sender: '皇上', at: f.at, text: f.question, label: '追问 ' + botName(f.org) })
    lines.push({
      sender: f.error ? '朝堂' : f.org,
      at: f.answeredAt ?? f.at,
      label: f.error ? '未确认' : '答复',
      text: f.answer || f.error || (f.waiting ? '已送达，等待回复' : '等待传达'),
      busy: !f.answer && !f.error,
    })
  }
  lines.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  const last = lines[lines.length - 1]
  const waiting = t.follows?.some((q) => !q.error && !q.answer)
  const status = t.archived ? '已归档' : (stages[t.state] ?? t.state)
  const bucket = closed(t) || t.archived ? 4 : forReview(t) ? 2 : t.state === 'Blocked' ? 3 : 1
  const head = [
    t.id,
    t.title,
    t.org,
    t.now,
    t.targetDept,
    t.targetDept?.split('、').map(botName).join(' '),
    botName(owner(t)),
    status,
  ]
    .join(' ')
    .toLowerCase()
  return {
    task: t,
    source,
    key: source + '/' + t.id,
    lines,
    last,
    waiting,
    bucket,
    status,
    head,
    at: last.at || t.updatedAt,
  }
}
export const matchesLine = (l: Line, q: string) =>
  [l.sender, botName(l.sender), l.label, l.text].join(' ').toLowerCase().includes(q)
export const newest = (a: { at: string }, b: { at: string }) =>
  (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0)
