import assert from 'node:assert/strict'
import { test } from 'node:test'
import { roster } from './botRoster.ts'
import { botName } from '../plugin/officials.ts'
import { groupRules, updateSoul } from './groupRules.ts'

test('群规则只替换标记区域并保留原身份和用户限制', () => {
  const original = '# 角色\n\n## Never\n\n- 需要人类批准\n'
  for (const { role } of roster) {
    const updated = updateSoul(original, role) + '\n自定义规则'
    assert.ok(updated.startsWith(original))
    assert.equal(updateSoul(updated, role), updated)
    assert.equal(updateSoul(updated.replace('群内转交', '旧规则'), role), updated)
    assert.throws(() => updateSoul(updated + updated, role))
    assert.throws(() => updateSoul(updated.split('<!-- /bot-dynasty:group -->')[0], role))
  }
  assert.throws(() => updateSoul(original, '其他人'))
})
test('苏培盛按复杂度分派，三省依次拟审派发，主办直接回奏', () => {
  for (const [role, next] of [
    ['苏培盛', '太子'],
    ['太子', '中书省'],
    ['中书省', '门下省'],
    ['门下省', '尚书省'],
    ['门下省', '中书省'],
  ]) {
    assert.ok(groupRules(role).includes('@' + botName(next) + ' '))
  }
  assert.ok(groupRules('苏培盛').includes('【简办】 @钦天监监正 戴进贤 '))
  assert.ok(groupRules('尚书省').includes('【会办·主办】'))
  for (const { role } of roster.filter((r) => r.role.endsWith('部') || r.role === '钦天监')) {
    const rule = groupRules(role)
    assert.ok(rule.includes('【协办复命】 @军机大臣 鄂尔泰 '))
    assert.ok(rule.includes('【回奏】') && rule.includes('回奏不加任何提及'))
    assert.ok(!rule.includes('@总管太监 苏培盛'))
  }
})
