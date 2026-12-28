import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  MessageSquareText,
  Search,
  Send,
  ScrollText,
  X,
} from 'lucide-react'
import { botName, officials } from '../plugin/officials.ts'
import type { Task } from './court.ts'
import { owner } from './court.ts'
import { Avatar, Text, stamp } from './JournalParts.tsx'
import { inOrca, listOrders, orders } from './host.ts'
import { fetchTasks } from './edict.ts'
import type { useCourt } from './useCourt.ts'
import {
  recordView,
  filters,
  matchesLine,
  newest,
  type RecordView,
  type Source,
  type Line,
} from './journal.ts'
import './ledger.css'
import { GroupJournal } from './GroupJournal.tsx'

type Court = ReturnType<typeof useCourt>
function Original({ task, index, text }: { task: Task; index: number; text: string }) {
  const [data, set] = useState('')
  const [loading, setLoading] = useState(false)
  return (
    <details
      className="original"
      onToggle={async (e) => {
        if (!e.currentTarget.open || data || loading) return
        setLoading(true)
        try {
          const result = await orders({ op: 'exchange', id: task.id, index })
          if ('prompt' in result && typeof result.prompt === 'string')
            set(
              result.prompt +
                ('reply' in result && result.reply !== text ? '\n\n答复原文\n' + result.reply : ''),
            )
          else set('没有找到原文')
        } catch (e) {
          set((e as Error).message)
        } finally {
          setLoading(false)
        }
      }}
    >
      <summary>查看传旨原文</summary>
      <div>{loading ? '正在核对本次消息…' : data}</div>
    </details>
  )
}

function Message({ entry, line }: { entry: RecordView; line: Line }) {
  return (
    <article className={'turn ' + (line.sender === '皇上' ? 'mine' : '')}>
      <Avatar who={line.sender} />
      <div>
        <div className="byline">
          <b>{botName(line.sender)}</b>
          <span>{line.label}</span>
          <time>{stamp(line.at)}</time>
        </div>
        <div className="bubble">
          {line.busy && <i className="dot running" />}
          <Text text={line.text} />
        </div>
        {line.index !== undefined && <Original task={entry.task} index={line.index} text={line.text} />}
      </div>
    </article>
  )
}

function Thread({
  entry,
  back,
  detail,
  refresh,
  focusIndex,
  pinned,
  pin,
}: {
  entry: RecordView
  back: () => void
  detail?: ReactNode
  refresh: () => void
  focusIndex?: number
  pinned: boolean
  pin: () => void
}) {
  const { task: t, source, lines } = entry
  const [org, pick] = useState('苏培盛')
  const [question, write] = useState('')
  const [busy, sending] = useState(false)
  const [error, showError] = useState('')
  const [info, showInfo] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const input = useRef<HTMLTextAreaElement>(null)
  const targets = officials.filter(
    (o) => o[1] === '苏培盛' || t.flow_log?.some((e) => e.from === o[1] || e.to === o[1]),
  )
  function jump(end: boolean) {
    const el = viewport.current
    if (el) el.scrollTop = end ? el.scrollHeight : 0
    follow.current = end
  }
  useEffect(() => {
    if (info) return
    const id = requestAnimationFrame(() => {
      const el = viewport.current
      if (el && focusIndex != null && el.children[focusIndex]) {
        el.children[focusIndex].scrollIntoView({ block: 'center' })
        follow.current = false
      } else jump(true)
    })
    return () => cancelAnimationFrame(id)
  }, [info, focusIndex, pinned])
  useEffect(() => {
    if (follow.current && !info) jump(true)
  }, [lines.length, entry.last.text, info])
  async function ask() {
    if (!question.trim() || busy || entry.waiting) return
    sending(true)
    showError('')
    try {
      await orders({ op: 'follow', id: t.id, org, question })
      write('')
      follow.current = true
      refresh()
    } catch (e) {
      showError((e as Error).message)
    } finally {
      sending(false)
      requestAnimationFrame(() => input.current?.focus())
    }
  }
  return (
    <section className="correspondence">
      <div className="thread-head">
        <button className="icon thread-back" aria-label="返回圣旨簿" onClick={back}>
          <ArrowLeft />
        </button>
        <div>
          <small>
            {source}　{t.id}　{entry.status}
          </small>
          <h3 title={t.title}>{t.title}</h3>
        </div>
        {detail && (
          <button className="view-detail" onClick={() => showInfo(!info)}>
            {info ? '返回对话' : entry.bucket === 2 ? '御批' : '详情'}
          </button>
        )}
      </div>
      {info ? (
        <div className="thread-info">{detail}</div>
      ) : (
        <>
          <div className="thread-guide">
            <span>
              {lines.length} 条记录 ·{' '}
              {source === 'Orca 实办' ? '按时间排列' : source === '演示' ? '模拟流转' : '看板流转'}
            </span>
            <button onClick={() => jump(false)}>
              <ArrowUp />
              开头
            </button>
            <button onClick={() => jump(true)}>
              <ArrowDown />
              最新
            </button>
          </div>
          <div
            className="messages"
            ref={viewport}
            onScroll={(e) => {
              const n = e.currentTarget
              follow.current = n.scrollHeight - n.scrollTop - n.clientHeight < 48
            }}
          >
            {lines.map((line, i) => (
              <div key={line.at + '-' + i} className={focusIndex === i ? 'located' : ''}>
                <Message entry={entry} line={line} />
              </div>
            ))}
          </div>
          {source === 'Orca 实办' ? (
            <form
              className="ask-box"
              onFocus={pin}
              onSubmit={(e) => {
                e.preventDefault()
                void ask()
              }}
            >
              <div className="ask-top">
                <label>
                  追问
                  <select aria-label="追问对象" value={org} onChange={(e) => pick(e.target.value)}>
                    {targets
                      .slice()
                      .sort((a, b) => Number(b[1] === '苏培盛') - Number(a[1] === '苏培盛'))
                      .map((o) => (
                        <option value={o[1]} key={o[0]}>
                          {botName(o[1])}
                        </option>
                      ))}
                  </select>
                </label>
                <small>{entry.waiting ? '等待上一条答复' : '延续本旨，不重新派单'}</small>
              </div>
              {error && <div role="alert">{error}</div>}
              <div className="ask-body">
                <textarea
                  aria-label="继续追问"
                  placeholder="接着问这道圣旨…"
                  ref={input}
                  value={question}
                  maxLength={1200}
                  rows={2}
                  disabled={busy}
                  onChange={(e) => write(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      void ask()
                    }
                  }}
                />
                <button className="primary" disabled={!question.trim() || busy || entry.waiting}>
                  <Send />
                  {busy ? '发送中' : '发送'}
                </button>
              </div>
            </form>
          ) : (
            <div className="no-follow">此处为{source}记录，只有「Orca 实办」支持追问。</div>
          )}
        </>
      )}
    </section>
  )
}

export function Ledger({
  court,
  initial,
  groupRole,
  detail,
}: {
  court: Court
  initial: string
  groupRole: string
  detail: (task: Task) => ReactNode
}) {
  const current: Source = court.bots ? 'Orca 实办' : court.live ? 'Edict' : '演示'
  const [source, choose] = useState<Source | '全部'>('全部')
  const [filter, setFilter] = useState(0)
  const [query, search] = useState('')
  const [feed, toggle] = useState(false)
  const [group, setGroup] = useState(!!groupRole)
  const [selection, select] = useState(initial ? current + '/' + initial : '')
  const [focus, focusOn] = useState<number>()
  const [extra, setExtra] = useState<Task[]>([])
  const [edict, setEdict] = useState<Task[]>([])
  const [error, warn] = useState('')
  const [revision, refresh] = useState(0)
  const [loading, load] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (group) return
    let ended = false
    let timer: number
    async function sync() {
      try {
        const jobs: Promise<void>[] = []
        if (source === 'Edict' || (current === 'Edict' && source === '全部')) {
          jobs.push(
            fetchTasks(true).then((data) => {
              if (!ended) setEdict(data)
            }),
          )
        }
        if (inOrca && !court.bots && (source === 'Orca 实办' || source === '全部')) {
          jobs.push(
            listOrders(true).then((data) => {
              if (!ended) setExtra(data)
            }),
          )
        }
        await Promise.all(jobs)
        if (!ended) warn('')
      } catch (e) {
        if (!ended) warn((e as Error).message)
      }
      if (!ended) {
        load(false)
        timer = window.setTimeout(sync, 3000)
      }
    }
    load(true)
    void sync()
    return () => {
      ended = true
      clearTimeout(timer)
    }
  }, [source, current, revision, group])
  if (group)
    return (
      <GroupJournal
        group={court.group}
        initialRole={groupRole}
        back={(showFeed) => {
          toggle(showFeed)
          setGroup(false)
          select('')
          focusOn(undefined)
        }}
      />
    )
  const records: RecordView[] = []
  function include(tasks: Task[], kind: Source) {
    if (source === '全部' || source === kind) records.push(...tasks.map((t) => recordView(t, kind)))
  }
  include(court.bots ? court.tasks : extra, 'Orca 实办')
  include(court.demo, '演示')
  include(
    current === 'Edict'
      ? [...court.tasks, ...edict.filter((t) => t.archived && !court.tasks.some((a) => a.id === t.id))]
      : edict,
    'Edict',
  )
  records.sort(newest)
  const q = query.trim().toLowerCase()
  const found = records.filter((r) => r.head.includes(q) || r.lines.some((line) => matchesLine(line, q)))
  const shown = found.filter((r) => filter === 0 || r.bucket === filter)
  const selected = records.find((r) => r.key === selection)
  const stream = feed
    ? shown
        .flatMap((r) =>
          r.lines
            .map((l, i) => ({ entry: r, line: l, at: l.at, i }))
            .filter((v) => matchesLine(v.line, q) || r.head.includes(q)),
        )
        .sort(newest)
    : []
  const active = selected ?? (feed ? stream[0]?.entry : shown[0])
  const open = (r: RecordView, i?: number) => {
    select(r.key)
    focusOn(i)
  }
  function reset() {
    select('')
    focusOn(undefined)
    if (list.current) list.current.scrollTop = 0
  }
  const count = feed ? stream.length : shown.length
  return (
    <div className={'journal ' + (selected ? 'reading' : '')}>
      <section className="catalog">
        <div className="tools">
          <div className="journal-mode">
            <button
              aria-pressed={!feed}
              onClick={() => {
                toggle(false)
                reset()
              }}
            >
              <ScrollText />
              圣旨列表
            </button>
            <button
              aria-pressed={feed}
              onClick={() => {
                toggle(true)
                reset()
              }}
            >
              <MessageSquareText />
              全部对话
            </button>
            {inOrca && (
              <button onClick={() => setGroup(true)} aria-pressed={false}>
                御前议政群
              </button>
            )}
          </div>
          <div className="journal-search">
            <label>
              <Search />
              <input
                aria-label="查找圣旨"
                placeholder="搜旨意、官员或回复"
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  reset()
                }}
              />
              {query && (
                <button
                  aria-label="清除搜索"
                  onClick={() => {
                    search('')
                    reset()
                  }}
                >
                  <X />
                </button>
              )}
            </label>
            <select
              aria-label="记录来源"
              value={source}
              onChange={(e) => {
                choose(e.target.value as Source | '全部')
                reset()
              }}
            >
              <option value="全部">全部来源</option>
              {inOrca && <option>Orca 实办</option>}
              <option>演示</option>
              <option>Edict</option>
            </select>
          </div>
          <div className="status-filter">
            {filters.map((name, i) => (
              <button
                key={i}
                aria-pressed={filter === i}
                onClick={() => {
                  setFilter(i)
                  reset()
                }}
              >
                {name} <span>{i ? found.filter((r) => r.bucket === i).length : found.length}</span>
              </button>
            ))}
          </div>
          {(error || court.error) && <p role="alert">{error || court.error}</p>}
        </div>
        <div className="catalog-scroll" ref={list}>
          {feed
            ? stream.map(({ entry: r, line: l, i }) => (
                <button
                  key={r.key + i}
                  className={'feed-row ' + (selected === r && focus === i ? 'chosen' : '')}
                  onClick={() => open(r, i)}
                >
                  <Avatar who={l.sender} />
                  <div>
                    <div className="row">
                      <strong>{botName(l.sender)}</strong>
                      <time>{stamp(l.at)}</time>
                    </div>
                    <span>
                      <Text text={l.text} />
                    </span>
                    <small className="truncate">
                      {r.source} · {r.task.title}
                    </small>
                  </div>
                </button>
              ))
            : shown.map((r) => (
                <button
                  key={r.key}
                  className={'book-row ' + (active === r ? 'chosen' : '')}
                  onClick={() => open(r)}
                >
                  <div className="row">
                    <small>
                      {r.source} · {r.task.id}
                    </small>
                    <span className={'tag ' + (r.bucket === 2 ? 'review' : '')}>{r.status}</span>
                  </div>
                  <h3>{r.task.title}</h3>
                  <div className="preview">
                    <Avatar who={r.last.sender} />
                    <div>
                      <b>{botName(r.last.sender)}</b>　<Text text={r.last.text} />
                    </div>
                  </div>
                  <div className="row">
                    <span className="truncate">
                      {r.waiting
                        ? '追问待回复'
                        : r.bucket === 1
                          ? botName(owner(r.task)) + ' · ' + r.task.now
                          : stamp(r.at)}
                    </span>
                    <span>
                      <MessageSquareText />
                      {r.lines.length} 条<ChevronRight />
                    </span>
                  </div>
                </button>
              ))}
          {!count && (
            <p className="empty">{loading ? '正在读取…' : query ? '没有匹配的记录' : '暂无记录'}</p>
          )}
        </div>
      </section>
      {active ? (
        <Thread
          key={active.key}
          entry={active}
          pinned={!!selected}
          pin={() => {
            if (!selection) select(active.key)
          }}
          back={() => {
            select('')
            focusOn(undefined)
          }}
          focusIndex={focus}
          detail={active.source === current && !active.task.archived ? detail(active.task) : undefined}
          refresh={() => {
            court.retry()
            refresh((v) => v + 1)
          }}
        />
      ) : (
        <div className="vacant">
          <ScrollText />
          选择一道圣旨，查阅往来
        </div>
      )}
    </div>
  )
}
