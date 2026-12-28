export const officials = [
  ['taizi', '太子', '宝亲王', '接旨分拣，提炼任务要点', '接旨', '弘历'],
  ['zhongshu', '中书省', '大学士', '规划方案，拆分执行步骤', '拟策', '张廷玉'],
  ['menxia', '门下省', '左都御史', '审议方案，准奏或封驳', '审议', '孔毓璞'],
  ['shangshu', '尚书省', '军机大臣', '派发任务，汇总六部成果', '调度', '鄂尔泰'],
  ['libu_hr', '吏部', '吏部尚书', '官员管理、分工与考核', '考核', '刘于义'],
  ['hubu', '户部', '户部尚书', '数据分析、预算与统计', '核算', '史贻直'],
  ['libu', '礼部', '礼部尚书', '文案、文档与对外沟通', '撰写', '吴襄'],
  ['bingbu', '兵部', '兵部尚书', '工程开发、代码与测试', '开发', '涂天相'],
  ['xingbu', '刑部', '刑部尚书', '安全审查、合规与质量检查', '审查', '张照'],
  ['gongbu', '工部', '工部尚书', '基础设施、部署与运维', '营造', '徐本'],
  ['zaochao', '钦天监', '钦天监监正', '汇集资讯，编撰每日朝报', '编报', '戴进贤'],
  ['supeisheng', '苏培盛', '总管太监', '御前接旨，辨明事由，选定承办部门并传旨', '传旨', '苏培盛'],
] as const

// Workflow keys stay stable across display changes, stored orders and Edict events.
const names = new Map<string, string>(
  officials.map(([, key, office, , , person]) => [key, office + ' ' + person]),
)
export const botName = (key: string) => names.get(key) ?? key
