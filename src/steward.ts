const rules = [
  [
    '吏部',
    /人员|官员|绩效|招聘|招募|考核|人事|排班|团队分工|培训|面试|简历|人力|岗位|组织架构|任命|调配|管理.{0,5}(bot|智能体)/i,
  ],
  [
    '户部',
    /财务|账目|报表|数据分析|统计|算算|核算|预算|成本|营收|支出|经费|收入|销量|销售额|报销|利润|对账|税|开销|资金|数据|银两|钱粮|币价|股价|开支|花费/,
  ],
  ['刑部', /安全|审查|合规|漏洞|隐私|风控|审计|审核|风险|review|法律|质检|合同/i],
  [
    '工部',
    /部署|上线|运维|环境|服务器|发布服务|搭建|基础设施|迁移|备份|构建|监控|域名|容器|运转|巡检|数据库|docker|nginx|ci\/cd/i,
  ],
  [
    '礼部',
    /文档|写一[份篇封]|撰写|起草|文案|文章|翻译|公文|海报|周报|朝报|日报|资讯|新闻|公告|设计|宣传|演讲|总结|整理|调研|演示稿|ppt|邮件|策划|绘制|报告/i,
  ],
  [
    '兵部',
    /代码|开发|编程|实现|测试|脚本|修复|修好|编写|重构|网页|应用|页面|程序|网站|函数|接口|前端|后端|软件|bug|api|python|bot|插件|系统|算法/i,
  ],
] as const
export interface Routing {
  department: string
  reason: string
}
export function routeEdict(title: string, requested = ''): Routing {
  if (rules.some(([name]) => name === requested)) return { department: requested, reason: '陛下指定' }
  const named = title.match(/吏部|户部|礼部|兵部|刑部|工部/)
  if (named) return { department: named[0], reason: '旨中点名' }
  // Prefer the action over its object, e.g. 审查部署脚本 or 开发预算系统.
  const action = title.match(
    /招聘|排班|调配|考核|核算|统计|审查|审计|审核|部署|上线|搭建|备份|撰写|翻译|起草|宣传|开发|实现|修复|重构|编程/,
  )
  if (action) {
    const rule = rules.find(([, test]) => test.test(action[0]))
    if (rule) return { department: rule[0], reason: '按「' + action[0] + '」分派' }
  }
  for (const [department, test] of rules) {
    const match = title.match(test)
    if (match) return { department, reason: '按「' + match[0] + '」分派' }
  }
  return { department: '礼部', reason: '未匹配专职事项，交礼部整理需求' }
}
