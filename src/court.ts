import { routeEdict } from './steward.ts'
export const officials = [
  ['taizi', '太子', '储君', '接旨分拣，提炼任务要点', '接旨'],
  ['zhongshu', '中书省', '中书令', '规划方案，拆分执行步骤', '拟策'],
  ['menxia', '门下省', '侍中', '审议方案，准奏或封驳', '审议'],
  ['shangshu', '尚书省', '尚书令', '派发任务，汇总六部成果', '调度'],
  ['libu_hr', '吏部', '吏部尚书', '官员管理、分工与考核', '考核'],
  ['hubu', '户部', '户部尚书', '数据分析、预算与统计', '核算'],
  ['libu', '礼部', '礼部尚书', '文案、文档与对外沟通', '撰写'],
  ['bingbu', '兵部', '兵部尚书', '工程开发、代码与测试', '开发'],
  ['xingbu', '刑部', '刑部尚书', '安全审查、合规与质量检查', '审查'],
  ['gongbu', '工部', '工部尚书', '基础设施、部署与运维', '营造'],
  ['zaochao', '钦天监', '朝报官', '汇集资讯，编撰每日朝报', '编报'],
  ['supeisheng', '苏培盛', '司礼太监', '御前接旨，辨明事由，选定承办部门并传旨', '传旨'],
] as const
export type Official = (typeof officials)[number]
export const ministries = officials.slice(4, 10)
export type Action = 'approve' | 'reject' | 'stop' | 'resume' | 'cancel'
export interface Event {
  at: string
  from: string
  to: string
  remark: string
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
  templateParams?: { steward?: string; routeReason?: string }
  output?: string
  block?: string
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
  Taizi: '太子分拣',
  Zhongshu: '中书拟策',
  Menxia: '门下审议',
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
export const owner = (t: Task) => owners[t.state] ?? t.org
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
