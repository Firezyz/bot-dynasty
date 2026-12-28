import type { Task } from './court.ts'
import type { OrcaBot } from './botRoster.ts'
// Web builds keep using the same-origin Vite bridge. Orca runs this page in
// an isolated frame. Its worker is the only way to reach a local dashboard.
interface Frame {
  storage: { get(key: string): Promise<unknown>; set(key: string, value: string): Promise<void> }
  plugin: {
    request(
      name: 'edict' | 'dynasty.roster' | 'dynasty.orders' | 'dynasty.group',
      input: unknown,
      options: { timeoutMs: number },
    ): Promise<unknown>
  }
}
const frame = (globalThis as typeof globalThis & { orca?: Frame }).orca
export const inOrca = Boolean(frame?.plugin && frame.storage)
export const connection = { port: 7891, token: '' }
const cache = new Map<string, string>()
const keys = ['dynasty.sim.v2', 'dynasty.mode', 'dynasty.port', 'dynasty.draft']
export async function readPreferences() {
  await Promise.all(
    keys.map(async (key) => {
      const value = frame ? await frame.storage.get(key) : localStorage.getItem(key)
      if (typeof value === 'string') cache.set(key, value)
    }),
  )
  connection.port = Number(cache.get('dynasty.port') || 7891)
}
export function preference(key: string) {
  return cache.get(key)
}
let pending = Promise.resolve()
export function remember(key: string, value: string) {
  if (cache.get(key) === value) return
  cache.set(key, value)
  if (!frame) {
    localStorage.setItem(key, value)
    return
  }
  pending = pending
    .then(() => frame.storage.set(key, value))
    .catch(() => {
      window.dispatchEvent(new Event('dynasty-storage-error'))
    })
}
export async function requestPanel(route: string, body?: object, includeArchived = false) {
  if (!frame) throw new Error('需在 Orca 中打开此面板')
  let result: unknown
  try {
    result = await frame.plugin.request(
      'edict',
      { route, includeArchived, ...connection, ...(body ? { body } : {}) },
      { timeoutMs: 13000 },
    )
  } catch {
    throw new Error(body ? '传旨未收到确认，请先核对圣旨簿' : '无法连接插件进程，请在 Orca 检查插件状态')
  }
  if (!result || typeof result !== 'object') throw new Error('Edict 返回了无效数据')
  const data = result as Record<string, unknown>
  if (data.ok === false) throw new Error(String(data.error || 'Edict 未就绪'))
  return data
}

export async function listLocalBots(): Promise<OrcaBot[]> {
  if (!frame) throw new Error('需要 Orca 面板')
  const result = await frame.plugin.request('dynasty.roster', {}, { timeoutMs: 12000 })
  if (!Array.isArray(result)) throw new Error('无法核对角色')
  return result
}

export async function orders(input: object) {
  if (!frame) throw Error('仅 Orca 插件支持本机 Bot')
  let result: unknown
  try {
    result = await frame.plugin.request('dynasty.orders', input, { timeoutMs: 18000 })
  } catch {
    throw Error('未收到本机插件确认，请核对圣旨簿和插件状态')
  }
  if (!result || typeof result !== 'object') throw Error('无法读取本机圣旨簿')
  if ('error' in result) throw Error(String(result.error))
  return result
}

export async function listOrders(readOnly = false) {
  const tasks: Task[] = []
  let after = ''
  do {
    const result = await orders({ op: 'list', after, readOnly })
    if (!('tasks' in result) || !Array.isArray(result.tasks)) throw Error('无法读取本机圣旨簿')
    tasks.push(...result.tasks)
    const cursor = 'after' in result && typeof result.after === 'string' ? result.after : ''
    if (cursor && cursor === after) throw Error('请刷新圣旨簿')
    after = cursor
  } while (after)
  return tasks
}

export async function groupRequest(role?: string, force = false) {
  if (!frame) throw Error('请在 Orca 插件中查看群聊')
  const response = await frame.plugin.request(
    'dynasty.group',
    role ? { op: 'read', role } : { op: force ? 'members' : 'watch' },
    { timeoutMs: 18000 },
  )
  if (!response || typeof response !== 'object') throw Error('无法读取群聊')
  if ('error' in response) throw Error(String(response.error))
  return response
}
