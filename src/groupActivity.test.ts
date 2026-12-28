import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groupActivity, groupFlights, type Seat } from './groupActivity.ts'

const idle: Seat = { role: '苏培盛', state: '已入群', at: 0, answer: '' }
const order = { ...idle, state: '处理中', at: 100 }
const assigned = { ...order, at: 200, state: '已回复', answer: '【简办】 @钦天监监正 戴进贤 请查天气' }
const handling = { ...order, at: 210, role: '钦天监' }
const replied = { ...handling, at: 300, state: '已回复', answer: '【回奏】晴' }
test('入群不触发动画，新旨、指定承办和直接回奏各飞一次卷轴', () => {
  assert.deepEqual(groupFlights([], [assigned, handling]), [])
  assert.deepEqual(groupFlights([idle], [order]), [{ from: '皇上', to: '苏培盛' }])
  assert.deepEqual(groupFlights([order], [assigned, handling]), [{ from: '苏培盛', to: '钦天监' }])
  assert.deepEqual(groupFlights([handling], [replied]), [{ from: '钦天监', to: '皇上' }])
  assert.deepEqual(groupFlights([replied], [replied]), [])
  assert.deepEqual(groupFlights([replied], [handling]), [])
})
test('办理中的官员保持高亮，回奏气泡自动消失，保留最新动态', () => {
  const busy = groupActivity([handling, assigned], 60000)
  assert.equal(busy.visible, true)
  assert.equal(busy.caption, '苏培盛 → 戴进贤 正在办理')
  assert.equal(groupActivity([replied], 350).speech, '臣已回奏')
  assert.equal(groupActivity([replied], 40000).visible, false)
  assert.equal(groupActivity([replied], 40000).caption, '戴进贤 已回奏')
  assert.equal(groupActivity([idle], 40000).focus, undefined)
})
test('多个官员同时办理可各自亮起，同一个人只显示一次', () => {
  const second = { ...handling, role: '户部' }
  const dispatch = {
    ...assigned,
    role: '尚书省',
    answer: '【会办·协办】 @钦天监监正 戴进贤 查天气 @户部尚书 史贻直 算成本 @户部尚书 史贻直',
  }
  assert.deepEqual(groupActivity([handling, second, dispatch], 220).working, [handling, second])
  assert.deepEqual(
    groupFlights([{ ...idle, role: '尚书省' }], [dispatch])
      .map((f) => f.to)
      .sort(),
    ['钦天监', '户部'].sort(),
  )
})
