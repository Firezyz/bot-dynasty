import { useEffect, useState } from 'react'
import { groupRequest } from './host.ts'
import type { Seat } from './groupActivity.ts'
import type { GroupTurn as Turn } from '../plugin/group.ts'

export function useGroupTurns(seat: Seat | undefined, revision: number) {
  const [data, show] = useState<{ turns: Turn[]; limited: boolean }>()
  const [error, warn] = useState('')
  useEffect(() => {
    let active = true
    warn('')
    if (!seat) return
    groupRequest(seat.role)
      .then((result) => {
        if (!('turns' in result) || !Array.isArray(result.turns)) throw Error('群聊记录格式异常')
        if (active) show({ turns: result.turns, limited: 'limited' in result && !!result.limited })
      })
      .catch((e) => {
        if (active) warn(e.message)
      })
    return () => {
      active = false
    }
  }, [seat?.role, seat?.at, seat?.state, seat?.answer, revision])
  return { data, error }
}
