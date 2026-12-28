import { inOrca, requestPanel } from './host.ts'
import type { Action, Agent, Task } from './court.ts'

async function api(url: string, body?: object): Promise<Record<string, unknown>> {
  if (inOrca) return requestPanel(url, body)
  const response = await fetch(
    '/api/' + url,
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' },
  )
  const data = (await response.json()) as Record<string, unknown>
  if (!response.ok || !data || data.ok === false)
    throw new Error(String(data?.error || 'Edict 服务未就绪'))
  return data
}
export async function fetchTasks(includeArchived = false): Promise<Task[]> {
  const { tasks } = await (inOrca && includeArchived
    ? requestPanel('live-status', undefined, true)
    : api('live-status'))
  if (!Array.isArray(tasks)) throw new Error('未能读取 Edict 任务，请检查服务地址')
  return tasks
    .filter(
      (t: Task) =>
        t &&
        typeof t.id === 'string' &&
        typeof t.title === 'string' &&
        typeof t.state === 'string' &&
        (includeArchived || !t.archived) &&
        !t.id.startsWith('OC-'),
    )
    .sort((a: Task, b: Task) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
}
export async function fetchAgents(): Promise<Agent[]> {
  const data = await api('agents-status')
  if (!Array.isArray(data.agents)) throw new Error('未能读取百官状态')
  return data.agents
}
export async function dispatch(title: string, targetDept: string, routeReason: string): Promise<string> {
  const data = await api('create-task', {
    title,
    targetDept,
    params: { steward: '苏培盛', routeReason },
  })
  if (!data.ok || typeof data.taskId !== 'string') throw new Error('未收到任务编号，请核对圣旨簿')
  return data.taskId
}
export async function command(taskId: string, action: Action, comment: string) {
  const review = action === 'approve' || action === 'reject'
  const data = await api(
    review ? 'review-action' : 'task-action',
    review ? { taskId, action, comment } : { taskId, action, reason: '皇上从朝堂下令' },
  )
  if (!data.ok) throw new Error('操作未确认，请核对圣旨簿')
}
