import { routeEdict } from './steward.ts'
import { officials } from '../plugin/officials.ts'
export { officials }
export type Official = (typeof officials)[number]
export const ministries = officials.slice(4, 10)
export type Action = 'approve' | 'reject' | 'stop' | 'resume' | 'cancel'
export interface Event {
  at: string
  from: string
  to: string
  remark: string
  exchange?: boolean
}
export interface Task {
  id: string
  title: string
  org: string
  state: string
  now: string
  updatedAt: string
  targetDept?: string
  flow_log?: Event[]
  pendingInstruction?: string
  follows?: {
    org: string
    question: string
    at: string
    answer?: string
    answeredAt?: string
    error?: string
    waiting?: boolean
  }[]
  templateParams?: { steward?: string; routeReason?: string }
  output?: string
  block?: string
  retrySend?: boolean
  veto?: boolean
  _prev_state?: string
  archived?: boolean
  todos?: { title: string; status: string }[]
}
export interface Agent {
  id: string
  status: string
  lastActive?: string
  sessions?: number
}
export const stages: Record<string, string> = {
  Silijian: '御前接旨',
  Taizi: '弘历分拣',
  Zhongshu: '中书拟策',
  Menxia: '门下审议',
  Examining: '门下审议',
  Summarizing: '尚书汇总',
  Reporting: '御前回奏',
  Assigned: '尚书派发',
  Doing: '办理中',
  Review: '待御批',
  Done: '已办结',
  Blocked: '已暂停',
  Cancelled: '已撤回',
  Next: '待办理',
  Pending: '待规划',
}
const owners: Record<string, string> = {
  Silijian: '苏培盛',
  Taizi: '太子',
  Zhongshu: '中书省',
  Menxia: '门下省',
  Assigned: '尚书省',
  Review: '尚书省',
  Pending: '中书省',
  Done: '皇上',
}
export const owner = (t: Task) => (t.id.startsWith('BD-') ? t.org : (owners[t.state] ?? t.org))
export const closed = (t: Task) => ['Done', 'Cancelled'].includes(t.state)
export const active = (t: Task) => !closed(t) && t.state !== 'Blocked'
export const forReview = (t: Task) => ['Review', 'Menxia'].includes(t.state)
export function validate(title: string): string {
  if ([...title.trim()].length < 6) return '请写下至少 6 个字的具体任务'
  if ([...title.trim()].length > 100) return '圣旨请控制在 100 字以内'
  if (/Conversation info\s*\(|```/.test(title)) return 'Edict 会截断此格式，请改用纯文本'
  return ''
}
const steps = ['Silijian', 'Taizi', 'Zhongshu', 'Menxia', 'Assigned', 'Doing', 'Review', 'Done']
const remarks = [
  '接旨分派',
  '整理任务要点',
  '拟定方案，拆解任务',
  '审议方案与分工',
  '核定承办部门',
  '依照方案办理',
  '汇总奏报，恭候御批',
  '御批准奏，归档结案',
]
function move(task: Task, state: string, time: number, note?: string): Task {
  const at = new Date(time).toISOString()
  const org = owners[state] ?? (state === 'Doing' ? task.targetDept : task.org) ?? task.org
  const now = note || remarks[steps.indexOf(state)] || state
  return {
    ...task,
    state,
    org,
    now,
    updatedAt: at,
    flow_log: [...(task.flow_log ?? []), { at, from: task.org, to: org, remark: now }],
  }
}
export function issue(title: string, dept: string, time = Date.now()): Task {
  const { department, reason } = routeEdict(title, dept)
  return move(
    {
      id:
        'SIM-' +
        crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0').toUpperCase(),
      title,
      org: '皇上',
      state: '',
      now: '',
      updatedAt: '',
      targetDept: department,
      templateParams: { steward: '苏培盛', routeReason: reason },
    },
    'Silijian',
    time,
    '奴才领旨，拟交' + department + '承办',
  )
}
export function advance(task: Task, time: number): Task {
  // Stop at the final audience. A rejected proposal starts another review cycle.
  while (
    steps.indexOf(task.state) >= 0 &&
    steps.indexOf(task.state) < steps.indexOf('Review') &&
    time - Date.parse(task.updatedAt) >= 5500
  ) {
    task = move(task, steps[steps.indexOf(task.state) + 1], Date.parse(task.updatedAt) + 5500)
  }
  return task
}
export function intervene(task: Task, action: Action, note = '', time = Date.now()): Task {
  if (closed(task)) return task
  if (action === 'stop' && active(task))
    return { ...move(task, 'Blocked', time, '奉旨暂停'), _prev_state: task.state }
  if (action === 'resume' && task.state === 'Blocked')
    return move(task, task._prev_state || 'Doing', time, '恢复办理')
  if (action === 'cancel') return move(task, 'Cancelled', time, '圣旨已撤回')
  if (!forReview(task)) return task
  if (action === 'reject') return move(task, 'Zhongshu', time, '封驳重拟 · ' + (note || '请修订方案'))
  return move(task, task.state === 'Review' ? 'Done' : 'Assigned', time)
}
export function initialTasks(): Task[] {
  const now = Date.now()
  const seed = (title: string, dept: string, age: number) => advance(issue(title, dept, now - age), now)
  return [
    seed('核算本月各部经费，呈报预算明细', '户部', 36000),
    intervene(seed('编撰本周朝报，汇总各部政务', '礼部', 3600000), 'approve', '', now - 3300000),
  ]
}
