import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'

import { planRoster } from './botRoster.ts'
import { listLocalBots } from './host.ts'

const labels = { missing: '待创建', ready: '已就绪', conflict: '同名待核对', paused: '已暂停' }
export function BotSetup() {
  const [state, setState] = useState<ReturnType<typeof planRoster>>([])
  const [error, showError] = useState('')
  const [loading, setLoading] = useState(true)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    showError('')
    listLocalBots()
      .then((bots) => {
        if (active) setState(planRoster(bots))
      })
      .catch(() => {
        if (active) showError('暂时无法读取 Orca Bot 名单，请检查本机 Orca CLI。')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [revision])
  const ready = state.filter((row) => row.state === 'ready').length
  return (
    <>
      <div className="buttons">
        <strong>
          Orca Bot · {loading ? '核对中' : error ? '未连接' : ready + ' / ' + state.length + ' 已就绪'}
        </strong>
        <button disabled={loading} onClick={() => refresh((n) => n + 1)}>
          <RefreshCw />
          重新核对
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          <p className="tip">
            这里核对 Orca 本机角色。朝堂的演示与 Edict 任务另行管理，核对不会唤醒 Bot。
          </p>
          {state.some((row) => row.state === 'missing') && (
            <p>有角色尚未创建。可运行项目中的初始化任务，或展开角色后按名称与职责在 Orca 新建。</p>
          )}
          {state.map((row) => (
            <details className="bot-status" key={row.id}>
              <summary>
                {row.name}　<small>{row.office}</small>
                <span>{labels[row.state]}</span>
              </summary>
              <p>{row.purpose}</p>
              {row.botId && row.state !== 'conflict' && (
                <small>
                  {row.agent} · {row.botId}
                </small>
              )}
            </details>
          ))}
        </>
      )}
    </>
  )
}
