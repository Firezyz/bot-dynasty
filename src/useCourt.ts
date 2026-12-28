import { useEffect, useRef, useState } from 'react'

import { preference, remember } from './host.ts'
import { advance, initialTasks, intervene, issue } from './court.ts'
import type { Action, Agent, Task } from './court.ts'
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
  const [live, setLive] = useState(() => preference('dynasty.mode') === 'live')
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
        const data = await fetchTasks()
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
      if (!ended) timer = window.setTimeout(sync, 3000)
    }
    async function updateAgents() {
      const data = await fetchAgents().catch(() => [])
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
  }, [live, revision])
  function switchMode(enabled: boolean) {
    if (enabled === live || lock.current) return
    remember('dynasty.mode', enabled ? 'live' : 'demo')
    setSynced(false)
    setError('')
    setRemote([])
    setAgents([])
    setPending('')
    setLive(enabled)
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
    await command(id, action, note)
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
