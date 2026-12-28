import { useEffect, useRef, useState } from 'react'

import { listLocalBots, orders, inOrca, preference, remember } from './host.ts'
import { advance, initialTasks, intervene, issue } from './court.ts'
import type { Action, Agent, Task } from './court.ts'
import { planRoster } from './botRoster.ts'
import { routeEdict } from './steward.ts'
import { command, dispatch, fetchAgents, fetchTasks } from './edict.ts'

const STORAGE_KEY = 'dynasty.sim.v2'
function restore(): Task[] {
  const stored = preference(STORAGE_KEY)
  if (stored)
    try {
      const data = JSON.parse(stored)
      if (Array.isArray(data)) return data.map((t) => advance(t, Date.now()))
    } catch {
      console.warn('无法读取本地记录')
    }
  return initialTasks()
}
export function useCourt() {
  const [mode, setMode] = useState(() =>
    preference('dynasty.mode') === 'live'
      ? 'live'
      : inOrca && preference('dynasty.mode') === 'bots'
        ? 'bots'
        : 'demo',
  )
  const bots = mode === 'bots'
  const live = mode !== 'demo'
  const [demo, setDemo] = useState(restore)
  const [remote, setRemote] = useState<Task[]>([])
  const [agents, setAgents] = useState<Agent[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [synced, setSynced] = useState(false)
  const [revision, refresh] = useState(0)
  const [pending, setPending] = useState('')
  const lock = useRef(false)
  useEffect(() => {
    remember(STORAGE_KEY, JSON.stringify(demo))
  }, [demo])
  useEffect(() => {
    if (live) return
    const timer = setInterval(
      () =>
        setDemo((list) => {
          const updated = list.map((t) => advance(t, Date.now()))
          return updated.some((t, i) => list[i] !== t) ? updated : list
        }),
      500,
    )
    return () => clearInterval(timer)
  }, [live])
  useEffect(() => {
    if (!live) return
    let ended = false,
      timer: number,
      agentsTimer: number
    async function sync() {
      try {
        let data: Task[]
        if (bots) {
          const result = await orders({ op: 'list' })
          if (!('tasks' in result) || !Array.isArray(result.tasks)) throw Error('本机圣旨簿无法读取')
          data = result.tasks
        } else data = await fetchTasks()
        if (!ended) {
          setRemote(data)
          setSynced(true)
          setError('')
          setPending((id) => (data.some((t) => t.id === id) ? '' : id))
        }
      } catch (e) {
        if (!ended) {
          setError((e as Error).message)
          setSynced(false)
        }
      }
      if (!ended) timer = window.setTimeout(sync, bots ? 1500 : 3000)
    }
    async function updateAgents() {
      const data = bots
        ? await listLocalBots()
            .then((list) =>
              planRoster(list).map((row) => ({
                id: row.id,
                status:
                  row.state === 'ready' ? 'idle' : row.state === 'paused' ? 'offline' : 'unconfigured',
              })),
            )
            .catch(() => [])
        : await fetchAgents().catch(() => [])
      if (!ended) {
        setAgents(data)
        agentsTimer = window.setTimeout(updateAgents, 15000)
      }
    }
    void sync()
    void updateAgents()
    return () => {
      ended = true
      clearTimeout(timer)
      clearTimeout(agentsTimer)
    }
  }, [live, bots, revision])
  function switchMode(enabled: 'demo' | 'live' | 'bots') {
    if (enabled === mode || lock.current) return
    remember('dynasty.mode', enabled)
    setSynced(false)
    setError('')
    setRemote([])
    setAgents([])
    setPending('')
    setMode(enabled)
  }
  function reconnect() {
    if (!live) return
    setSynced(false)
    setRemote([])
    setAgents([])
    setPending('')
    setError('')
    refresh((n) => n + 1)
  }
  async function send(title: string, targetDept: string) {
    if (!live) {
      const t = issue(title, targetDept)
      setDemo((list) => [t, ...list])
      return t.id
    }
    if (bots) {
      const result = await orders({ op: 'issue', title, dept: targetDept })
      if (!('id' in result) || typeof result.id !== 'string') throw Error('请核对圣旨簿')
      setPending(result.id)
      refresh((n) => n + 1)
      return result.id
    }
    const { department, reason } = routeEdict(title, targetDept)
    const id = await dispatch(title, department, reason)
    setPending(id)
    refresh((n) => n + 1)
    return id
  }
  async function act(id: string, action: Action, note: string) {
    if (!live) {
      setDemo((list) => list.map((t) => (t.id === id ? intervene(t, action, note) : t)))
      return
    }
    if (bots)
      await orders({ op: 'act', id, action, note, version: remote.find((t) => t.id === id)?.updatedAt })
    else await command(id, action, note)
    refresh((n) => n + 1)
  }
  async function run(operation: () => Promise<void>, notify: (message: string) => void) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await operation()
    } catch (e) {
      notify((e as Error).message)
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  return {
    live,
    bots,
    tasks: live ? remote : demo,
    agents,
    switchMode,
    reconnect,
    busy,
    error,
    synced,
    pending,
    send,
    act,
    run,
    retry: () => refresh((n) => n + 1),
  }
}
