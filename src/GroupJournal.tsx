import { useState, Fragment } from 'react'
import { ArrowLeft, RefreshCw, ScrollText, MessageSquareText } from 'lucide-react'
import { botName } from '../plugin/officials.ts'
import { Avatar, Text, stamp } from './JournalParts.tsx'

import type { Seat } from './groupActivity.ts'
import type { useGroup } from './useGroup.ts'
import { useGroupTurns } from './useGroupTurns.ts'

function Replies({ seat, revision }: { seat: Seat; revision: number }) {
  const { data, error } = useGroupTurns(seat, revision)
  if (error) return <div role="alert">{error}</div>
  if (!data) return <div className="thread-guide">正在核对群聊记录…</div>
  const { turns, limited } = data
  return (
    <>
      <div className="thread-guide">
        近期记录 · 最新在前{limited ? ' · 仅显示部分对话' : ''}。追问请在 Orca 群里 @ 对应官员。
      </div>
      <div className="messages">
        {!turns.length && <div className="thread-guide">{seat.answer || '暂无可核对的问答'}</div>}
        {turns
          .slice()
          .reverse()
          .map(({ question, answer, waiting, from, assignment, continuation }, i) => (
            <Fragment key={i}>
              {question && !continuation && (
                <div className="turn mine">
                  <Avatar who="皇上" />
                  <div>
                    <div className="byline">
                      <b>皇上</b>
                    </div>
                    <div className="bubble">{question}</div>
                  </div>
                </div>
              )}
              {from && assignment && (
                <div className="turn">
                  <Avatar who={from} />
                  <div>
                    <div className="byline">
                      <b>{botName(from)}</b>
                    </div>
                    <details className="handoff">
                      <summary>
                        {assignment.replace(/\s+/g, ' ').slice(0, 60)}
                        {assignment.length > 60 ? '…' : ''}
                      </summary>
                      <div className="bubble">
                        <Text text={assignment} />
                      </div>
                    </details>
                  </div>
                </div>
              )}
              <div className="turn">
                <Avatar who={seat.role} />
                <div>
                  <div className="byline">
                    <b>{botName(seat.role)}</b>
                  </div>
                  <div className="bubble">
                    <Text text={waiting ? '正在办理…' : answer || '暂无可核对的回复'} />
                  </div>
                </div>
              </div>
            </Fragment>
          ))}
      </div>
    </>
  )
}

export function GroupJournal({
  back,
  group,
  initialRole,
}: {
  back: (feed: boolean) => void
  group: ReturnType<typeof useGroup>
  initialRole: string
}) {
  const { members, error, busy, refresh, revision } = group
  const [selection, select] = useState(initialRole)
  const seat = members.find((m) => m.role === selection) ?? members[0]
  return (
    <div className={'journal group-book ' + (selection ? 'reading' : '')}>
      <section className="catalog">
        <div className="tools">
          <div className="journal-mode">
            <button aria-pressed={false} onClick={() => back(false)}>
              <ScrollText />
              圣旨列表
            </button>
            <button aria-pressed={false} onClick={() => back(true)}>
              <MessageSquareText />
              全部对话
            </button>
            <button aria-pressed={true}>御前议政群</button>
          </div>
          <div className="thread-guide">
            <span>
              {busy
                ? '正在核对群成员…'
                : '自动同步 · ' +
                  members.filter((m) => !['待核对', '读取失败'].includes(m.state)).length +
                  ' / ' +
                  members.length +
                  ' 席'}
            </span>
            <button disabled={busy} onClick={refresh}>
              <RefreshCw />
              刷新
            </button>
          </div>
        </div>
        {error && <div role="alert">{error}</div>}
        <div className="catalog-scroll">
          {members.map((m) => (
            <button
              key={m.role}
              className={'feed-row ' + (m === seat ? 'chosen' : '')}
              onClick={() => select(m.role)}
            >
              <Avatar who={m.role} />
              <div>
                <div className="row">
                  <strong>{botName(m.role)}</strong>
                  <small>{m.state}</small>
                </div>
                {m.at > 0 && <time>{stamp(m.at)}</time>}
                {m.answer && (
                  <span>
                    <Text text={m.answer} />
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      </section>
      {seat && (
        <section className="correspondence">
          <header className="thread-head">
            <button className="thread-back" onClick={() => select('')}>
              <ArrowLeft />
              群成员
            </button>
            <div>
              <small>御前议政群 · {seat.state}</small>
              <h3>{botName(seat.role)}</h3>
            </div>
            <button className="view-detail" disabled={busy} onClick={refresh}>
              <RefreshCw />
              刷新
            </button>
          </header>
          {error ? (
            <div role="alert">{error}</div>
          ) : busy ? (
            <div className="thread-guide">正在刷新…</div>
          ) : (
            <Replies revision={revision} key={seat.role} seat={seat} />
          )}
        </section>
      )}
    </div>
  )
}
