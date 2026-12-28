import { execFile } from 'node:child_process'
import type { OrcaWorkerApi } from 'orca/worker'

const readRoutes = new Set(['live-status', 'agents-status'])
const writeRoutes = new Set(['create-task', 'task-action', 'review-action'])
const invalid = { ok: false, error: '传旨请求格式有误' }

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function payload(route: string, body: unknown) {
  if (!object(body)) return
  if (route === 'create-task') {
    const { title, targetDept, params } = body
    if (
      typeof title !== 'string' ||
      [...title.trim()].length < 6 ||
      [...title].length > 100 ||
      typeof targetDept !== 'string' ||
      !['吏部', '户部', '礼部', '兵部', '刑部', '工部'].includes(targetDept)
    )
      return
    const routeReason =
      object(params) && typeof params.routeReason === 'string' ? params.routeReason.slice(0, 120) : ''
    return { title, targetDept, params: { steward: '苏培盛', routeReason } }
  }
  const { taskId, action, comment } = body
  if (typeof taskId !== 'string' || !taskId.trim() || taskId.length > 200 || typeof action !== 'string')
    return
  if (route === 'review-action' && ['approve', 'reject'].includes(action))
    return { taskId, action, comment: typeof comment === 'string' ? comment.slice(0, 300) : '' }
  if (route === 'task-action' && ['stop', 'resume', 'cancel'].includes(action))
    return { taskId, action, reason: '皇上从朝堂下令' }
}

// The frame cannot choose a host, arbitrary path, method, headers or redirect.
// Only return data drawn by the panel. Edict can include large scheduler snapshots.
export async function requestEdict(input: unknown, signal: AbortSignal) {
  if (!object(input)) return invalid
  const { route, port, token } = input
  if (
    typeof route !== 'string' ||
    (!readRoutes.has(route) && !writeRoutes.has(route)) ||
    typeof port !== 'number' ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    typeof token !== 'string' ||
    token.length > 4096 ||
    /[\r\n]/.test(token)
  )
    return invalid
  const write = writeRoutes.has(route)
  const body = write ? payload(route, input.body) : undefined
  if (write && !body) return invalid
  try {
    const res = await fetch('http://127.0.0.1:' + port + '/api/' + route, {
      method: write ? 'POST' : 'GET',
      body: write ? JSON.stringify(body) : undefined,
      headers: {
        ...(write ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    })
    if (res.status === 401 || res.status === 403)
      return { ok: false, error: 'Edict 鉴权失败，请在朝堂设置中填写有效令牌' }
    const result: unknown = await res.json()
    if (!object(result)) throw new Error()
    if (!res.ok || result.ok === false)
      return { ok: false, error: typeof result.error === 'string' ? result.error : 'Edict 未接受请求' }
    if (route === 'agents-status') return { agents: result.agents }
    if (write) return { ok: result.ok === true, taskId: result.taskId ?? null }
    if (!Array.isArray(result.tasks)) throw new Error()
    const tasks = result.tasks
      .filter(object)
      .filter((t) => !t.archived && typeof t.id === 'string' && !t.id.startsWith('OC-'))
      .map((t) => {
        const {
          id,
          title,
          org,
          state,
          now,
          updatedAt,
          targetDept,
          flow_log,
          output,
          block,
          templateParams,
          todos,
        } = t
        return {
          id,
          title,
          org,
          state,
          now,
          updatedAt,
          targetDept,
          output,
          block,
          templateParams: object(templateParams)
            ? { steward: templateParams.steward, routeReason: templateParams.routeReason }
            : null,
          flow_log: Array.isArray(flow_log)
            ? flow_log.filter(object).map(({ at, from, to, remark }) => ({ at, from, to, remark }))
            : [],
          todos: Array.isArray(todos)
            ? todos.filter(object).map(({ title, status }) => ({ title, status }))
            : [],
        }
      })
    const data = JSON.stringify({ tasks })
    if (new TextEncoder().encode(data).length > 980000)
      return { ok: false, error: '任务记录过多，请先在 Edict 归档旧任务' }
    return JSON.parse(data) as unknown
  } catch {
    return {
      ok: false,
      error: write ? 'Edict 未确认操作，请核对圣旨簿后再试' : '无法连接本机 Edict，请检查端口和服务状态',
    }
  }
}
// Only the twelve court roles are visible in the panel. Exclude other hosts
// and keep bot descriptions and unrelated account details in the worker.
const roles = new Set([
  '苏培盛',
  '太子',
  '中书省',
  '门下省',
  '尚书省',
  '吏部',
  '户部',
  '礼部',
  '兵部',
  '刑部',
  '工部',
  '钦天监',
])
export function summarizeRoster(response: unknown) {
  if (
    !object(response) ||
    response.ok !== true ||
    !object(response.result) ||
    !Array.isArray(response.result.bots)
  )
    throw new Error('无法读取 Orca Bot 名单')
  return response.result.bots.filter(object).flatMap((bot) => {
    const { id, name, on, onClient, specialty, agent, paused } = bot
    if (typeof id !== 'string' || typeof name !== 'string' || on || onClient || !roles.has(name))
      return []
    const marker =
      typeof specialty === 'string' ? specialty.match(/^Bot Dynasty · [^。]{1,20}。/u)?.[0] : ''
    return [
      {
        id,
        name,
        agent: typeof agent === 'string' ? agent : '',
        paused: paused === true,
        specialty: marker || '',
      },
    ]
  })
}

function readRoster(signal: AbortSignal) {
  const command =
    process.env.ORCA_CLI_COMMAND ||
    (process.platform === 'darwin'
      ? '/Applications/Orca.app/Contents/Resources/bin/orca'
      : process.platform === 'linux'
        ? 'orca-ide'
        : 'orca')
  return new Promise<ReturnType<typeof summarizeRoster>>((resolve, reject) => {
    execFile(
      command,
      ['bot', 'list', '--json'],
      { encoding: 'utf8', signal, timeout: 10000, maxBuffer: 12 * 1024 * 1024 },
      (error, stdout) => {
        if (error) return reject(new Error('无法运行 Orca CLI'))
        try {
          resolve(summarizeRoster(JSON.parse(stdout)))
        } catch {
          reject(new Error('无法读取 Orca Bot 名单'))
        }
      },
    )
  })
}

export default function activate(orca: OrcaWorkerApi) {
  orca.panels.handle('dynasty.roster', (_input, { signal }) => readRoster(signal))
  orca.panels.handle('edict', (input, { signal }) => requestEdict(input, signal))
}
