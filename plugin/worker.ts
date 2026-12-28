import { groupMonitor } from './group.ts'
import { courtService, object, summarizeRoster } from './flow.ts'
export { summarizeRoster } from './flow.ts'
import { execFile } from 'node:child_process'
import type { OrcaWorkerApi } from 'orca/worker'

const readRoutes = new Set(['live-status', 'agents-status'])
const writeRoutes = new Set(['create-task', 'task-action', 'review-action'])
const invalid = { ok: false, error: '传旨请求格式有误' }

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
      .filter(
        (t) =>
          (input.includeArchived === true || !t.archived) &&
          typeof t.id === 'string' &&
          !t.id.startsWith('OC-'),
      )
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
          archived: !!t.archived,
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

const command =
  process.env.ORCA_CLI_COMMAND ||
  (process.platform === 'darwin'
    ? '/Applications/Orca.app/Contents/Resources/bin/orca'
    : process.platform === 'linux'
      ? 'orca-ide'
      : 'orca')
async function cli(args: string[], signal?: AbortSignal): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      [...args, '--environment', 'local', '--json'],
      { encoding: 'utf8', timeout: 10000, signal, maxBuffer: 12 * 1024 * 1024 },
      (error, stdout) => {
        try {
          const data: unknown = JSON.parse(stdout)
          if (
            object(data) &&
            object(data.result) &&
            (data.ok === true || data.result.status === 'timed_out') &&
            (!error || args[1] === 'wait')
          )
            return resolve(data.result)
        } catch {}
        reject(Error('Orca CLI 请求失败'))
      },
    )
  })
}
async function readRoster(signal?: AbortSignal) {
  return summarizeRoster({ ok: true, result: await cli(['bot', 'list'], signal) })
}
let service: ReturnType<typeof courtService> | undefined
export default function activate(orca: OrcaWorkerApi) {
  const court = courtService(orca.storage, cli, readRoster, (message) => orca.log(message))
  service = court
  // Optional message fields must be absent, never undefined, at the JSON boundary.
  orca.panels.handle(
    'dynasty.orders',
    async (input) => JSON.parse(JSON.stringify(await court.request(input))) as unknown,
  )
  const observeGroup = groupMonitor(readRoster, cli)
  orca.panels.handle('dynasty.group', (input, { signal }) => observeGroup(input, signal))
  orca.panels.handle('dynasty.roster', (_input, { signal }) => readRoster(signal))
  orca.panels.handle('edict', (input, { signal }) => requestEdict(input, signal))
  court.start()
}
export async function deactivate() {
  await service?.stop()
}
