import {
  BookOpenText,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Feather,
  Landmark,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
  Settings,
  Stamp,
  Undo2,
  Users,
  X,
  ArrowLeft,
  Radio,
  MessageSquareText,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { inOrca, preference, readPreferences, remember } from './host.ts'
import { botName } from '../plugin/officials.ts'
import { BotSetup } from './BotSetup.tsx'
import { ConnectionSettings } from './ConnectionSettings.tsx'

import { active, closed, forReview, ministries, officials, owner, stages, validate } from './court.ts'
import type { Action, Task } from './court.ts'
import { routeEdict } from './steward.ts'
import { Dispatch } from './Dispatch.tsx'
import { sprites } from './sprite.ts'
import { useCourt } from './useCourt.ts'
import './style.css'
import { useGroupTurns } from './useGroupTurns.ts'
import { groupOrders, relatedTo, replyStatus } from './relatedOrders.ts'
import { stamp, Text } from './JournalParts.tsx'
import { Ledger } from './Ledger.tsx'

type Panel = 'bots' | 'tasks' | 'roster' | 'config' | 'detail' | 'agent' | 'templates'
type Court = ReturnType<typeof useCourt>
// Feet coordinates as percentages of the emperor's field of view.
// Desktop and portrait seats share the same rank order, near to far.
const seats = {
  taizi: [13, 74, 18, 77, 'near prince'],
  supeisheng: [87, 74, 82, 77, 'near steward'],
  zhongshu: [32, 62, 18, 56, 'province'],
  menxia: [68, 62, 82, 56, 'province'],
  shangshu: [77.5, 58, 50, 59, 'province'],
  libu_hr: [41, 44, 20, 40, 'minister'],
  hubu: [30, 43, 37, 26, 'minister'],
  libu: [19, 42, 12, 26, 'minister'],
  bingbu: [59, 44, 50, 40, 'minister'],
  xingbu: [70, 43, 63, 26, 'minister'],
  gongbu: [81, 42, 80, 40, 'minister'],
  zaochao: [90, 39, 87, 24, 'astronomer'],
} as const
const statusNames: Record<string, string> = {
  idle: '待命',
  running: '当值中',
  unconfigured: '未配置',
  offline: '离线',
  unknown: '状态未知',
}
function statusOf(court: Court, index: number) {
  const [id, name] = officials[index]
  const tasks = court.tasks.filter((t) => active(t) && owner(t) === name)
  const agent = court.agents.find((a) => a.id === id)
  const status = court.group.working.some((m) => m.role === name)
    ? 'running'
    : court.bots
      ? !court.synced
        ? 'unknown'
        : tasks.length
          ? 'running'
          : (agent?.status ?? 'unknown')
      : id === 'supeisheng'
        ? tasks.length || court.busy
          ? 'running'
          : 'idle'
        : court.live
          ? court.synced
            ? (agent?.status ?? 'unknown')
            : 'unknown'
          : tasks.length
            ? 'running'
            : 'idle'
  return { status, tasks, agent }
}
function timeOf(date: string) {
  const value = new Date(date)
  return isNaN(+value)
    ? ''
    : value.toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
}
function Stage({
  court,
  openAgent,
  openGroup,
  openTask,
}: {
  court: Court
  openAgent: (index: number) => void
  openGroup: (name: string) => void
  openTask: (task: Task) => void
}) {
  const group = court.group
  const showing = court.tasks.find((t) => active(t) && t.state !== 'Review') ?? court.tasks.find(active)
  return (
    <main className="stage" aria-label="朝堂">
      <div className="room">
        <div className="dust" aria-hidden>
          {Array.from({ length: 42 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 57.73) % 100) + '%',
                top: ((i * 37.2) % 96) + '%',
                animationDelay: -((i * 1.23) % 9) + 's',
                animationDuration: 6 + (i % 5) + 's',
              }}
            />
          ))}
        </div>
        <div className="throne" aria-hidden />
        {inOrca && (group.focus || group.error || group.members.some((m) => m.state === '已入群')) && (
          <button
            className={'council-bar ' + (group.working.length ? 'deliberating' : '')}
            onClick={() => openGroup(group.focus?.role || '苏培盛')}
          >
            <Radio />
            <b>御前议政群</b>
            <span className="truncate" aria-live="polite">
              {group.error || group.caption}
            </span>
            <ChevronRight />
          </button>
        )}
        {officials.map((official, i) => {
          const [id, name, , , verb] = official
          const { status, tasks } = statusOf(court, i)
          const inSession = group.working.some((m) => m.role === name)
          const talking = group.visible && group.focus?.role === name
          const t = tasks[0],
            speaking = !talking && showing && t === showing,
            steward = id === 'supeisheng'
          const [x, y, mx, my, rank] = seats[id]
          const audience = speaking && t.state === 'Review'
          const unavailable = status === 'offline' || status === 'unconfigured'
          const words = !t
            ? ''
            : unavailable
              ? statusNames[status]
              : court.bots
                ? t.state === 'Reporting'
                  ? '正在回奏'
                  : t.state === 'Summarizing'
                    ? '汇总奏报'
                    : steward
                      ? '接旨选部'
                      : verb + '中…'
                : steward
                  ? '奴才领旨，拟交' + t.targetDept + '承办'
                  : audience
                    ? '请陛下御批'
                    : verb + '中…'
          return (
            <div
              key={id}
              className={
                'unit ' +
                rank +
                ' ' +
                (audience ? 'audience ' : '') +
                (t || inSession || talking ? 'working ' : '') +
                (inSession ? 'deliberating ' : '') +
                (talking ? 'speaking group-speaker ' : '') +
                (speaking ? 'speaking' : '')
              }
              style={
                {
                  '--x': x + '%',
                  '--y': y + '%',
                  '--mx': mx + '%',
                  '--my': my + '%',
                  '--delay': -i * 0.43 + 's',
                } as CSSProperties
              }
            >
              {talking && (
                <button
                  className="speech group-speech"
                  key={group.focus.at + group.focus.state}
                  onClick={() => openGroup(name)}
                >
                  {group.speech}
                  {inSession && <i aria-hidden />}
                </button>
              )}
              {speaking && (
                <button
                  key={t.id + t.state}
                  className={'speech ' + ([2, 3, 8, 9, 10].includes(i) ? 'leftward' : '')}
                  onClick={() => openTask(t)}
                >
                  {words}
                </button>
              )}
              {!talking && steward && court.bots && showing?.state === 'Review' && !court.pending && (
                <button className="speech" onClick={() => openTask(showing)}>
                  请陛下御批
                </button>
              )}
              {!talking && steward && court.pending && !speaking && (
                <span className="speech">已传旨，候回报</span>
              )}
              <button
                className="actor"
                data-seat={i}
                title={botName(name)}
                aria-label={
                  botName(name) + ' · ' + (inSession ? '御前议政群办理中' : statusNames[status])
                }
                onClick={() => openAgent(i)}
              >
                <span className="sprite">
                  <img src={sprites[i]} alt="" draggable="false" />
                </span>
                <span className="plate">
                  <small>{official[2]}</small>
                  <span>
                    <i className={'dot ' + status} />
                    {official[5]}
                  </span>
                </span>
              </button>
            </div>
          )
        })}
        <Dispatch members={group.members} tasks={court.tasks} ready={!court.live || court.synced} />
      </div>
    </main>
  )
}

function Drawer({
  title,
  close,
  back,
  children,
}: {
  title: string
  close: () => void
  back?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={title === '圣旨簿' ? 'journal-dialog' : undefined}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      aria-label={title}
    >
      <div className="inside">
        <header>
          {back && (
            <button className="icon" aria-label="返回" onClick={back}>
              <ArrowLeft />
            </button>
          )}
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={close}>
            <X />
          </button>
        </header>
        <div className="content">{children}</div>
      </div>
    </dialog>
  )
}

function TaskList({ tasks, open }: { tasks: Task[]; open: (t: Task) => void }) {
  return tasks.length ? (
    <div className="tasklist">
      {tasks.map((t) => (
        <button key={t.id} className="item" onClick={() => open(t)}>
          <div className="row">
            <span className={'tag ' + (forReview(t) ? 'review' : '')}>{stages[t.state] ?? t.state}</span>
            <small>{timeOf(t.updatedAt)}</small>
          </div>
          <strong>{t.title}</strong>
          <div className="row">
            <span className="truncate">
              {botName(owner(t))} · {t.now}
            </span>
            <ChevronRight size={16} />
          </div>
        </button>
      ))}
    </div>
  ) : (
    <p className="empty">暂无相关圣旨</p>
  )
}

function Detail({
  task: t,
  court,
  notice,
  converse,
}: {
  converse?: () => void
  task: Task
  court: Court
  notice: (text: string) => void
}) {
  const [confirm, ask] = useState<Action | null>(null)
  useEffect(() => ask(null), [t.state])
  const [note, setNote] = useState('')
  const busy = court.busy || (court.live && !court.synced)
  const apply = (action: Action) =>
    court.run(async () => {
      await court.act(t.id, action, note)
      ask(null)
      setNote('')
      notice(
        {
          approve: '已准奏',
          reject: '已退回中书省',
          stop: '已暂停',
          resume: '已恢复办理',
          cancel: '圣旨已撤回',
        }[action],
      )
    }, notice)
  return (
    <>
      <div className="row">
        <small>{t.id}</small>
        <span className="tag">{stages[t.state] ?? t.state}</span>
      </div>
      {converse && (
        <button className="conversation-link" onClick={converse}>
          <MessageSquareText />
          {court.bots ? '查看对话并追问' : '查看对话'}
          <ChevronRight />
        </button>
      )}
      <h3>{t.title}</h3>
      <p>
        {court.bots && !closed(t) && !forReview(t) ? botName(t.org) + ' · ' : ''}
        {t.now}
      </p>
      {t.templateParams?.steward === '苏培盛' ? (
        <section className="routing">
          <img src={sprites[11]} alt="" />
          <div>
            <b>
              总管太监 苏培盛 ·{' '}
              {t.targetDept ? (court.bots ? '承办　' : '拟交') + t.targetDept : '正在选部'}
            </b>
            <small>{t.templateParams.routeReason}</small>
          </div>
        </section>
      ) : (
        t.targetDept && <p>建议承办 · {t.targetDept}</p>
      )}
      {t.block && t.block !== '无' && <p>{t.block}</p>}
      {t.output && (
        <section>
          <h4>回奏</h4>
          <div className="report">
            {t.output
              .split(/(\*\*[^*\n]+\*\*)/g)
              .map((part, i) => (i % 2 ? <strong key={i}>{part.slice(2, -2)}</strong> : part))}
          </div>
        </section>
      )}
      {t.todos?.length ? (
        <section>
          <h4>
            {court.bots
              ? '部门回执 · ' +
                t.todos.filter((item) => item.status === 'completed').length +
                '/' +
                t.todos.length
              : '承办事项'}
          </h4>
          <div className={court.bots ? 'department-list' : ''}>
            {t.todos.map((item, i) => (
              <p key={i} className={court.bots && item.title === t.org ? 'current-dept' : ''}>
                {item.status === 'completed' ? '✓' : '○'} {court.bots ? botName(item.title) : item.title}
              </p>
            ))}
          </div>
        </section>
      ) : null}
      {!court.live && <p className="tip">演示模式仅模拟流转，不会执行实际任务。</p>}
      {!closed(t) &&
        (confirm ? (
          <section>
            {confirm === 'reject' ? (
              <textarea
                autoFocus
                maxLength={300}
                placeholder="写下修改意见（可选）"
                aria-label="封驳意见"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            ) : (
              <p>
                {confirm === 'resume'
                  ? '再次发送可能重复执行，请先核对 Bot 主聊天。'
                  : court.bots
                    ? '撤回将停止后续传递，无法中断已送达的 Bot 工作。'
                    : '撤回后将停止办理，仍保留记录。'}
              </p>
            )}
            <div className="buttons">
              <button disabled={busy} onClick={() => ask(null)}>
                返回
              </button>
              <button className="primary" disabled={busy} onClick={() => apply(confirm)}>
                {confirm === 'reject' ? '确认封驳' : confirm === 'resume' ? '确认重发' : '确认撤回'}
              </button>
            </div>
          </section>
        ) : (
          <div className="buttons">
            {forReview(t) && (
              <>
                <button className="primary" disabled={busy || t.veto} onClick={() => apply('approve')}>
                  <Check />
                  准奏
                </button>
                <button disabled={busy} onClick={() => ask('reject')}>
                  封驳
                </button>
              </>
            )}
            {t.state === 'Blocked' ? (
              <button disabled={busy} onClick={() => (t.retrySend ? ask('resume') : apply('resume'))}>
                <Play />
                {t.retrySend ? '重发本环节' : '恢复'}
              </button>
            ) : court.bots && forReview(t) ? null : (
              <button disabled={busy} onClick={() => apply('stop')}>
                <Pause />
                暂停
              </button>
            )}
            <button disabled={busy} onClick={() => ask('cancel')}>
              <Undo2 />
              撤回
            </button>
          </div>
        ))}
      <h4>流转记录</h4>
      <div className="timeline">
        {t.flow_log
          ?.slice()
          .reverse()
          .map((event, i) => (
            <div key={i}>
              <small>{timeOf(event.at)}</small>
              <b>
                {botName(event.from)} → {botName(event.to)}
              </b>
              <p>{event.remark}</p>
            </div>
          ))}
        {court.live && !court.bots && t.templateParams?.steward === '苏培盛' && (
          <div>
            <b>御前传旨 · 苏培盛</b>
            <p>拟交{t.targetDept}，已送 Edict 登记。</p>
          </div>
        )}
      </div>
    </>
  )
}

function AgentInfo({
  court,
  index,
  open,
  assign,
  viewGroup,
}: {
  court: Court
  index: number
  open: (t: Task) => void
  assign: (s: string) => void
  viewGroup: (role: string) => void
}) {
  const [id, name, role, desc] = officials[index]
  const { status, agent } = statusOf(court, index)
  const tasks = court.tasks.filter((t) => relatedTo(t, name))
  const seat = court.group.members.find((m) => m.role === name)
  const read = seat && seat.state !== '待核对' && seat.state !== '读取失败' ? seat : undefined
  const { data, error } = useGroupTurns(read, court.group.revision)
  const orders = groupOrders(data?.turns ?? [])
  const loading = inOrca && !error && (!seat ? court.group.busy : !!read && !data)
  const issue =
    error ||
    court.group.error ||
    (seat?.state === '读取失败'
      ? '群聊读取失败'
      : seat?.state === '待核对'
        ? '未能核对该官员的群席位'
        : '')
  const total = orders.length + tasks.length
  return (
    <>
      <div className="person">
        <img src={sprites[index]} alt="" />
        <div>
          <strong>{role}</strong>
          <small>{read?.at ? '御前议政群 · ' + read.state : statusNames[status]}</small>
        </div>
      </div>
      <p>{desc}</p>
      {id === 'supeisheng' && (
        <>
          <p className="tip">
            {court.bots
              ? '奴才在此候旨。您可指定承办部门，或让奴才选定主责和协办，经弘历、三省转办后向您回奏。'
              : '奴才在此候旨。您点名的部门优先，未点名时，奴才按旨意里的关键词选择承办部门，交三省拟审。若无匹配，交礼部整理需求。'}
          </p>
          <div className="buttons">
            <button className="primary" onClick={() => assign('')}>
              <Feather />
              交苏培盛传旨
            </button>
          </div>
        </>
      )}
      {agent && !court.bots && (
        <p>
          最近活动　{agent.lastActive || '无记录'}　会话 {agent.sessions ?? 0}
        </p>
      )}
      {index >= 4 && (index < 10 || (court.bots && index === 10)) && (
        <div className="buttons">
          <button className="primary" onClick={() => assign(name)}>
            <Feather />
            拟旨交由{botName(name)}承办
          </button>
        </div>
      )}
      <div className="row related-title">
        <h4>相关圣旨{loading ? '' : ' · ' + total}</h4>
        {read && (
          <button onClick={() => viewGroup(name)}>
            查看群聊 <ChevronRight size={15} />
          </button>
        )}
      </div>
      {loading && <p className="tip">正在核对御前议政群记录…</p>}
      {issue && (
        <p role="alert">
          {issue} <button onClick={court.group.refresh}>重试</button>
        </p>
      )}
      {orders.map((turns, i) => {
        const first = turns[0],
          last = turns[turns.length - 1]
        const title = first.question || first.assignment?.split('\n')[0] || '群内交办'
        const state = replyStatus(last)
        return (
          <details className="item related-order" key={title + '-' + (orders.length - i)}>
            <summary>
              <div className="row">
                <span className={'tag ' + (last.waiting ? 'review' : '')}>{state}</span>
                <small>御前议政群{i === 0 && seat?.at ? ' · ' + stamp(seat.at) : ''}</small>
              </div>
              <strong>{title}</strong>
              <div className="row">
                <span className="truncate">
                  {first.from ? botName(first.from) + ' 交办' : '皇上亲谕'} · {turns.length} 轮
                </span>
                <ChevronRight size={16} />
              </div>
              <div className="related-preview">
                {(last.answer || last.assignment || '正在办理…').replace(/\s+/g, ' ')}
              </div>
            </summary>
            {turns.map((turn, n) => (
              <section key={n}>
                {turn.from && turn.assignment && (
                  <>
                    <h4>
                      {botName(turn.from)} ·{' '}
                      {turn.assignment.startsWith('【协办复命】') ? '复命' : '交办'}
                    </h4>
                    <div>
                      <Text text={turn.assignment} />
                    </div>
                  </>
                )}
                <h4>
                  {botName(name)} · {replyStatus(turn)}
                </h4>
                <div>
                  <Text text={turn.waiting ? '正在办理…' : turn.answer || '暂无可核对的答复'} />
                </div>
              </section>
            ))}
          </details>
        )
      })}
      {data?.limited && <p className="tip">仅显示近期群聊记录，完整往来请到原群查看。</p>}
      {tasks.length > 0 && (
        <>
          <h4>
            {court.bots ? 'Orca 实办' : court.live ? 'Edict' : '演示'} · {tasks.length}
          </h4>
          <TaskList tasks={tasks} open={open} />
        </>
      )}
      {!total && !loading && !issue && (
        <p className="empty">{seat?.at ? '未能核对近期问答，请查看原群。' : '暂无相关圣旨'}</p>
      )}
    </>
  )
}

function App() {
  const court = useCourt()
  const { tasks, busy, live, synced, error } = court
  const [stack, setStack] = useState<Panel[]>([])
  const panel = stack.at(-1)
  const [index, selectOfficial] = useState(0)
  const [taskId, selectTask] = useState('')
  const [initialOrder, enterLedger] = useState('')
  const [groupRole, selectGroupRole] = useState('')
  function showLedger(id = '', role = '') {
    selectGroupRole(role)
    enterLedger(id)
    setStack(['tasks'])
  }
  const [title, write] = useState(() => (inOrca ? (preference('dynasty.draft') ?? '') : ''))
  useEffect(() => {
    if (inOrca) remember('dynasty.draft', title)
  }, [title])
  const [dept, choose] = useState('')
  useEffect(() => {
    choose('')
  }, [court.bots])
  const [toast, setToast] = useState('')
  const [fullscreen, setFullscreen] = useState(false)
  const text = useRef<HTMLInputElement>(null)
  const timer = useRef(0)
  const t = tasks.find((t) => t.id === taskId)
  const last = tasks.find((t) => active(t) && t.state !== 'Review') ?? tasks.find(active) ?? tasks[0]
  const group = court.group
  const showGroup = (role: string) => showLedger('', role)
  const groupTicker = group.visible && !error && !court.pending && (!last || !active(last))
  const reviews = tasks.filter(forReview).length
  const disabled = busy || (live && !synced)
  const close = () => setStack([])
  function notice(message: string) {
    setToast(message)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3800)
  }
  useEffect(() => {
    const warn = () => notice('Orca 未能保存记录，请检查插件存储空间')
    window.addEventListener('dynasty-storage-error', warn)
    return () => window.removeEventListener('dynasty-storage-error', warn)
  }, [])
  function openTask(t: Task) {
    selectTask(t.id)
    setStack([...stack, 'detail'])
  }
  function openAgent(i: number) {
    selectOfficial(i)
    setStack([...stack, 'agent'])
  }
  function focus() {
    close()
    requestAnimationFrame(() => text.current?.focus())
  }
  function submit() {
    const value = title.trim().replace(/^(传旨|下旨)[：:]\s*/, ''),
      msg = validate(value)
    if (msg) {
      notice(msg)
      text.current?.focus()
      return
    }
    if (disabled) return
    void court.run(async () => {
      const id = await court.send(value, dept)
      write('')
      choose('')
      notice(
        court.bots
          ? '已登记，交苏培盛传旨 · ' + id
          : live
            ? '苏培盛已传旨，拟交' + routeEdict(value, dept).department + '承办 · ' + id
            : '苏培盛接旨',
      )
    }, notice)
  }
  useEffect(() => {
    const update = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  const titles = {
    tasks: '圣旨簿',
    roster: '百官录',
    bots: '朝堂初始化',
    agent: botName(officials[index][1]),
    detail: '圣旨详情',
    config: '朝堂设置',
    templates: '拟旨范本',
  }
  const message = toast && (
    <div className="toast" role="status">
      {toast}
    </div>
  )
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'palace.svg'} alt="" />
          <div>
            三省六部<small>BOT DYNASTY</small>
          </div>
        </div>
        <nav>
          <button className={!panel ? 'current' : ''} onClick={close}>
            <Landmark />
            朝堂
          </button>
          <button onClick={() => showLedger()}>
            <ScrollText />
            圣旨簿{reviews > 0 && <em>{reviews}</em>}
          </button>
          <button onClick={() => setStack(['roster'])}>
            <Users />
            百官录
          </button>
        </nav>
        <div className="controls">
          <button className="mode" title="切换数据来源" onClick={() => setStack(['config'])}>
            <i className={'dot ' + (!live ? 'demo' : synced ? 'idle' : 'offline')} />
            {!live
              ? '演示模式'
              : synced
                ? court.bots
                  ? 'Orca 实办'
                  : 'Edict 在线'
                : error
                  ? '连接失败'
                  : '连接中'}
          </button>
          <button className="icon" aria-label="朝堂设置" onClick={() => setStack(['config'])}>
            <Settings />
          </button>
          {document.fullscreenEnabled && (
            <button
              className="icon expand"
              aria-label="切换全屏"
              onClick={() =>
                void (
                  fullscreen ? document.exitFullscreen() : document.documentElement.requestFullscreen()
                ).catch(() => notice('当前窗口不支持全屏'))
              }
            >
              {fullscreen ? <Minimize /> : <Maximize />}
            </button>
          )}
        </div>
      </header>
      <Stage court={court} openGroup={showGroup} openAgent={openAgent} openTask={openTask} />
      <footer>
        <button
          className="ticker"
          onClick={() =>
            groupTicker
              ? showGroup(group.focus.role)
              : error
                ? setStack(['config'])
                : last && !court.pending
                  ? openTask(last)
                  : showLedger()
          }
        >
          {error ? <CircleAlert /> : <MessageSquareText />}
          <b>{error ? '连接中断' : groupTicker ? '群议动态' : '朝堂动态'}</b>
          <span className="truncate">
            {groupTicker
              ? group.caption + (group.context ? ' · ' + group.context.replace(/\s+/g, ' ') : '')
              : error ||
                (court.pending
                  ? '已收旨，等待同步 · ' + court.pending
                  : last
                    ? botName(owner(last)) + ' · ' + last.now + '　' + last.title
                    : '百官候旨')}
          </span>
          <ChevronRight />
        </button>
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <button
            className="templates"
            type="button"
            aria-label="拟旨范本"
            title="拟旨范本"
            onClick={() => setStack(['templates'])}
          >
            <ScrollText />
          </button>
          <input
            aria-label="圣旨内容"
            ref={text}
            disabled={busy}
            value={title}
            placeholder={court.bots ? '颁旨给本机 Bot，交苏培盛传办…' : '在此拟旨，交苏培盛传办…'}
            onChange={(e) => write(e.target.value)}
          />
          {title.length > 70 && <small>{[...title].length}/100</small>}
          <label className="dept">
            {dept || '苏培盛分派'}
            <ChevronDown />
            <select
              disabled={busy}
              aria-label="建议承办部门"
              value={dept}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">苏培盛分派</option>
              {court.bots && <option value="钦天监">{botName('钦天监')}</option>}
              {ministries.map(([, name]) => (
                <option key={name} value={name}>
                  {botName(name)}
                </option>
              ))}
            </select>
          </label>
          <button disabled={disabled} className="seal" type="submit">
            <Stamp />
            {busy ? '传旨中' : '颁布圣旨'}
          </button>
        </form>
      </footer>
      {!panel && message}
      {panel && (
        <Drawer
          key={panel}
          title={titles[panel]}
          close={close}
          back={stack.length > 1 ? () => setStack(stack.slice(0, -1)) : undefined}
        >
          {message}
          {panel === 'tasks' && (
            <Ledger
              court={court}
              initial={initialOrder}
              groupRole={groupRole}
              detail={(record) => <Detail task={record} court={court} notice={notice} />}
            />
          )}
          {panel === 'detail' &&
            (t ? (
              <Detail task={t} court={court} notice={notice} converse={() => showLedger(t.id)} />
            ) : (
              <p>当前未同步到这道圣旨。</p>
            ))}
          {panel === 'bots' && <BotSetup />}
          {panel === 'roster' && inOrca && (
            <button className="item" onClick={() => setStack([...stack, 'bots'])}>
              <strong>
                <Users />
                朝堂初始化
                <ChevronRight />
              </strong>
              核对 12 位官员的 Orca Bot 与职责
            </button>
          )}
          {panel === 'roster' &&
            officials.map(([, name], i) => {
              const { status, tasks } = statusOf(court, i)
              return (
                <button className="person" key={name} onClick={() => openAgent(i)}>
                  <img src={sprites[i]} alt="" />
                  <div>
                    <strong>{botName(name)}</strong>
                    <small>
                      {name} ·{' '}
                      {group.working.some((m) => m.role === name) ? '群议中' : tasks.length + ' 件在办'}
                    </small>
                  </div>
                  <span>
                    <i className={'dot ' + status} />
                    {statusNames[status]}
                  </span>
                  <ChevronRight size={16} />
                </button>
              )
            })}
          {panel === 'agent' && (
            <AgentInfo
              key={index}
              viewGroup={showGroup}
              index={index}
              court={court}
              open={openTask}
              assign={(dept) => {
                choose(dept)
                focus()
              }}
            />
          )}
          {panel === 'templates' && (
            <>
              <p>选择范本，修改旨意后即可颁布。</p>
              {[
                '梳理团队分工，列出下月人员安排',
                '分析本月支出，列出前三项成本和节省建议',
                '根据本周进展，撰写一份项目周报',
                '为核心模块补充单元测试并汇报结果',
                '审查最近的代码改动，列出潜在风险',
                '检查部署环境，拟定上线和回滚方案',
              ].map((value, i) => (
                <button
                  className="item"
                  key={value}
                  onClick={() => {
                    write(value)
                    choose(ministries[i][1])
                    focus()
                  }}
                >
                  <strong>{botName(ministries[i][1])}</strong>
                  {value}
                </button>
              ))}
            </>
          )}
          {panel === 'config' && (
            <>
              <h4>数据来源</h4>
              {inOrca && (
                <button
                  className={'item ' + (court.bots ? 'selected' : '')}
                  disabled={busy}
                  onClick={() => court.switchMode('bots')}
                >
                  <strong>
                    <Users />
                    Orca 实办{court.bots && <Check />}
                  </strong>
                  交苏培盛选部，经弘历、三省交办。圣旨和各环节回复会发到本机角色的主聊天，使用真实模型。切换模式不会停止办理。
                </button>
              )}
              {court.bots && (
                <p className="tip">
                  {error ||
                    (synced
                      ? '本机已就绪 ' +
                        court.agents.filter((a) => a.status === 'idle').length +
                        '/12 · 只唤醒相关角色'
                      : '正在核对本机朝堂…')}{' '}
                  <button onClick={() => setStack([...stack, 'bots'])}>核对百官</button>
                </p>
              )}
              <button
                className={'item ' + (!live ? 'selected' : '')}
                disabled={busy}
                onClick={() => court.switchMode('demo')}
              >
                <strong>
                  <BookOpenText />
                  演示模式{!live && <Check />}
                </strong>
                在本机模拟任务流转，记录保存在{inOrca ? '插件私有存储' : '当前浏览器'}
                。演示圣旨不会发送给真实 Bot。
              </button>
              <button
                className={'item ' + (live && !court.bots ? 'selected' : '')}
                disabled={busy}
                onClick={() => court.switchMode('live')}
              >
                <strong>
                  <Radio />
                  连接 Edict{live && !court.bots && <Check />}
                </strong>
                连接三省六部看板，颁布的圣旨将提交给实际的 Edict 服务。
              </button>
              {live && !court.bots && (
                <>
                  <p>{error || (synced ? '已连接 Edict，每 3 秒同步任务。' : '正在连接 Edict…')}</p>
                  <div className="buttons">
                    <button onClick={court.retry}>
                      <RefreshCw />
                      重新同步
                    </button>
                  </div>
                </>
              )}
              {court.bots ? null : inOrca ? (
                <ConnectionSettings onApply={court.reconnect} disabled={busy} />
              ) : (
                <p className="tip">
                  默认连接本机 7891 端口。使用其他地址时，在项目 .env.local 中设置 EDICT_URL 并重启。
                </p>
              )}
              <h4>官员状态</h4>
              {Object.entries(statusNames).map(([key, name]) => (
                <p key={key}>
                  <i className={'dot ' + key} />
                  {name}
                </p>
              ))}
            </>
          )}
        </Drawer>
      )}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
void readPreferences()
  .then(() => root.render(<App />))
  .catch(() =>
    root.render(
      <div className="content">
        <h3>未能读取朝堂记录</h3>
        <p>请检查{inOrca ? 'Orca 插件私有存储权限' : '浏览器的本地存储权限'}，然后重新打开。</p>
        <div className="buttons">
          <button onClick={() => location.reload()}>重新打开</button>
        </div>
      </div>,
    ),
  )
