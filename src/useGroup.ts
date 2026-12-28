import { useEffect, useState } from 'react'
import { groupActivity, type Seat } from './groupActivity.ts'
import { groupRequest, inOrca } from './host.ts'

export function useGroup() {
  const [members, setMembers] = useState<Seat[]>([])
  const [error, warn] = useState('')
  const [busy, loading] = useState(inOrca)
  const [revision, refresh] = useState(0)
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    if (!inOrca) return
    let stopped = false,
      pending = false,
      force = revision > 0,
      timer: number
    async function update() {
      window.clearTimeout(timer)
      if (stopped || document.hidden || pending) return
      pending = true
      let delay = 2100
      try {
        const result = await groupRequest(undefined, force)
        if (stopped) return
        if (!('members' in result) || !Array.isArray(result.members)) throw Error('群聊名册格式异常')
        const ordered: Seat[] = result.members.slice().sort((a, b) => b.at - a.at)
        setMembers((prev) => (JSON.stringify(prev) === JSON.stringify(ordered) ? prev : ordered))
        if (!ordered.some((m) => m.state === '已入群' || m.at)) delay = 15000
        warn('')
      } catch {
        if (!stopped) warn('群聊同步中断，正在重试')
        delay = 5000
      } finally {
        pending = false
        force = false
        if (!stopped) {
          loading(false)
          tick(Date.now())
          if (!document.hidden) timer = window.setTimeout(update, delay)
        }
      }
    }
    void update()
    document.addEventListener('visibilitychange', update)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [revision])
  return {
    members,
    busy,
    error,
    revision,
    refresh: () => {
      loading(true)
      refresh((n) => n + 1)
    },
    ...groupActivity(error ? [] : members, now),
  }
}
