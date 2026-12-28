import assert from 'node:assert/strict'
import { test } from 'node:test'

import { advance, issue, intervene, owner, validate } from './court.ts'
import { routeEdict } from './steward.ts'

test('苏培盛按事由分送六部，点名优先', () => {
  for (const [task, dept] of [
    ['拟定团队考核计划', '吏部'],
    ['统计上一季支出', '户部'],
    ['撰写一篇关于开发的文案', '礼部'],
    ['开发预算管理系统', '兵部'],
    ['审查最近提交的代码', '刑部'],
    ['部署网站到测试服务器', '工部'],
    ['令工部编写自动化脚本', '工部'],
  ])
    assert.equal(routeEdict(task).department, dept)
  assert.equal(routeEdict('令兵部统计人数', '吏部').department, '吏部')
  assert.ok(routeEdict('研究一下这件事').reason.includes('未匹配'))
})
test('御前接旨，三省流转，六部承办，等候御批', () => {
  const task = issue('核算本月军需预算', '', 0)
  assert.equal(owner(task), '苏培盛')
  const review = advance(task, 60000)
  assert.equal(review.state, 'Review')
  assert.deepEqual(
    review.flow_log?.map((e) => e.to),
    ['苏培盛', '太子', '中书省', '门下省', '尚书省', '户部', '尚书省'],
  )
  assert.equal(advance(review, 200000), review)
  const done = intervene(review, 'approve')
  assert.equal(done.state, 'Done')
  assert.equal(intervene(done, 'resume'), done)
})
test('门下可封驳，重拟后再审', () => {
  const task = advance(issue('开发一款桌面应用', '', 0), 16500)
  assert.equal(task.state, 'Menxia')
  const rejected = intervene(task, 'reject', '增加测试', 17000)
  assert.equal(rejected.state, 'Zhongshu')
  assert.match(rejected.now, /增加测试/)
  assert.equal(advance(rejected, 22500).state, 'Menxia')
  assert.equal(intervene(task, 'approve').state, 'Assigned')
})
test('暂停期间不推进，恢复时重新计时，撤回后停止', () => {
  const paused = intervene(issue('整理一份会议纪要', '', 0), 'stop', '', 2500)
  assert.equal(advance(paused, 50000), paused)
  const resumed = intervene(paused, 'resume', '', 50000)
  assert.equal(advance(resumed, 51000).state, 'Silijian')
  const cancelled = intervene(resumed, 'cancel')
  assert.equal(advance(cancelled, 100000).state, 'Cancelled')
})
test('拒绝过短、超长以及可能被上游截断的旨意', () => {
  assert.ok(validate('  你好  '))
  assert.ok(validate('旨'.repeat(101)))
  assert.ok(validate('测试 Conversation info (a)'))
  assert.equal(validate('组织本月的朝会'), '')
})
