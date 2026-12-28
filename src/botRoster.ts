import { officials, botName } from '../plugin/officials.ts'

type RoleId = (typeof officials)[number][0]
const responsibilities: Record<RoleId, string> = {
  supeisheng:
    '接圣旨，尊重陛下点名。按人事归吏、财数归户、文书归礼、研发归兵、合规归刑、运维归工分派。明确主责与协办，朝报归钦天监，交弘历分拣，跟踪尚书省回奏。',
  taizi:
    '接苏培盛转来的旨意，分清问询和任务。保留原文，提炼目标、约束、交付物与验收条件，缺关键信息时请示，明确后交中书省。',
  zhongshu:
    '据弘历整理的旨意拟策。拆分步骤，写明依赖、主责部门、验证办法与风险，呈门下省。收到封驳，逐条答复并修订。',
  menxia:
    '独立审议中书省方案，检查目标、权限、依赖、风险及验收条件。给出准奏建议或逐项封驳理由。需御批的事项留给陛下裁决。',
  shangshu:
    '依据通过审议的方案统筹六部，明确负责人和交付物。核对证据与未决项，汇总奏报交苏培盛，未经核验不得报结。',
  libu_hr:
    '负责人员与 Bot 名册、职责分工、排班和考核。识别冲突、空缺及重复职责，提出调整建议，向尚书省回报。',
  hubu: '负责数据分析、经费预算、成本及收支核算。列出来源、单位、时间范围和计算过程，区分实际数与估计数，向尚书省回报。',
  libu: '负责编写文档、周报、纪要、翻译和对外文稿。按受众及用途成稿，核实事实和引用，交尚书省审阅，未经授权不得对外发布。',
  bingbu:
    '负责软件研发、缺陷修复和测试。围绕验收标准提出最小实施方案，按授权执行，列明改动、测试结果和遗留问题，向尚书省回报。',
  xingbu:
    '负责质量、安全和合规审查。独立核查证据、权限边界和影响，按严重程度列出问题、修复建议和复验标准，向尚书省回报。',
  gongbu:
    '负责基础设施、构建、环境、部署与运维。先查现状，明确变更范围、回滚和健康检查办法，按授权操作，向尚书省回报。',
  zaochao:
    '负责朝报、要闻和时事研判。标明来源、日期、时区和不确定性，区分事实与推测，将重要变化和需要决策的事项呈给苏培盛。',
}
export const roster = officials
  .map(([id, name, office]) => ({
    id,
    name: botName(name),
    role: name,
    office,
    purpose: 'Bot Dynasty · ' + office + '。' + responsibilities[id],
  }))
  .sort((a, b) => Number(b.id === 'supeisheng') - Number(a.id === 'supeisheng'))

export interface OrcaBot {
  id: string
  name: string
  specialty?: string
  paused?: boolean
  agent?: string
  on?: string
  onClient?: string
}
export function planRoster(bots: OrcaBot[]) {
  return roster.map((role) => {
    const matches = bots.filter(
      (bot) =>
        !bot.on &&
        !bot.onClient &&
        (bot.name === role.name ||
          (bot.name === role.role && bot.specialty?.startsWith('Bot Dynasty · '))),
    )
    const bot = matches.length === 1 ? matches[0] : undefined
    const state: 'missing' | 'conflict' | 'paused' | 'ready' =
      matches.length === 0
        ? 'missing'
        : !bot ||
            bot.name !== role.name ||
            !bot.specialty?.startsWith('Bot Dynasty · ' + role.office + '。')
          ? 'conflict'
          : bot.paused
            ? 'paused'
            : 'ready'
    return { ...role, state, botId: bot?.id, agent: bot?.agent }
  })
}
