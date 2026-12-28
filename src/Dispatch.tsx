import { useEffect, useRef } from 'react'
import { groupFlights, type Seat } from './groupActivity.ts'
import { officials, owner } from './court.ts'
import type { Task } from './court.ts'

// Measure the same elements at both breakpoints so the courier follows the
// actual seats. Only animate changes seen during this visit.
export function Dispatch({ tasks, ready, members }: { tasks: Task[]; ready: boolean; members: Seat[] }) {
  const root = useRef<HTMLDivElement>(null)
  const previous = useRef<Map<string, string> | null>(null)
  const lastMembers = useRef<Seat[]>([])
  useEffect(() => {
    const layer = root.current
    const oldMembers = lastMembers.current
    lastMembers.current = members
    const last = previous.current
    previous.current = ready ? new Map(tasks.map((t) => [t.id, owner(t)])) : null
    if (!layer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const center = (name: string) => {
      const index = officials.findIndex((o) => o[1] === name)
      if (index < 0 && name !== '皇上') return
      const el = layer.parentElement?.querySelector(
        index < 0 ? '.throne' : '[data-seat="' + index + '"]',
      )
      if (!el) return
      const r = el.getBoundingClientRect(),
        origin = layer.getBoundingClientRect()
      return [r.left + r.width / 2 - origin.left, r.top + r.height * 0.52 - origin.top]
    }
    const fly = (from: string, name: string, delay = 0) => {
      if (from === name) return
      const a = center(from),
        b = center(name)
      if (!a || !b) return
      const letter = document.createElement('span')
      layer.append(letter)
      const frame = (x: number, y: number, angle: number, opacity: number) => ({
        transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'deg)',
        opacity,
      })
      const flight = letter.animate(
        [
          frame(a[0], a[1], -30, 0),
          frame(a[0], a[1], -30, 1),
          frame((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 62, 15, 1),
          frame(b[0], b[1], -10, 1),
          frame(b[0], b[1], 0, 0),
        ],
        { delay, fill: 'backwards', duration: 1400, easing: 'ease-in-out' },
      )
      flight.onfinish = () => letter.remove()
    }
    for (const { from, to } of groupFlights(oldMembers, members)) fly(from, to)
    if (!ready || !last) return
    for (const task of tasks) {
      const from = last.get(task.id),
        to = owner(task)
      if (!from && task.templateParams?.steward === '苏培盛' && to !== '苏培盛') {
        fly('皇上', '苏培盛')
        fly('苏培盛', to, 1450)
      } else fly(from ?? '皇上', to)
    }
  }, [tasks, ready, members])
  return <div className="dispatch" ref={root} aria-hidden />
}
