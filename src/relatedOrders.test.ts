import { test } from 'node:test'
import assert from 'node:assert/strict'
import { relatedTo, groupOrders, replyStatus } from './relatedOrders.ts'
import type { Task } from './court.ts'

const base: Task = {
  id: 'BD-test',
  title: '复核',
  org: '皇上',
  now: '办结',
  state: 'Done',
  updatedAt: '',
}
test('本人相关的已办结、流转、主协办和追问均可查，忽略只在正文中提到的同名人', () => {
  for (const extra of [
    { targetDept: '户部、刑部' },
    { org: '刑部尚书 张照' },
    { flow_log: [{ at: '', from: '张照', to: '尚书省', remark: '' }] },
    { follows: [{ at: '', org: '刑部', question: '结果如何' }] },
    { targetDept: 'xingbu' },
  ]) {
    assert.ok(relatedTo({ ...base, ...extra }, '刑部'))
  }
  assert.equal(relatedTo({ ...base, title: '请教张照', targetDept: '户部' }, '刑部'), false)
})
test('相同标题的新圣旨单独计数，只有明确的续办轮次合并，最近在前', () => {
  const asked = { question: '预算', answer: '【会办·派发】 @军机大臣 鄂尔泰 ', waiting: false }
  const again = { ...asked, continuation: true, answer: '【协办复命】完成' }
  const second = { ...asked, waiting: true, answer: '' }
  assert.deepEqual(groupOrders([asked, again, second]), [[second], [asked, again]])
  assert.equal(replyStatus(asked), '已转交')
  assert.equal(replyStatus(again), '已复命')
  assert.equal(replyStatus(second), '办理中')
  assert.equal(replyStatus({ ...asked, answer: '【回奏】结果' }), '已回奏')
})
