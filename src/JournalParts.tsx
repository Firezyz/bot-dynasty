import { officials } from '../plugin/officials.ts'
import { sprites } from './sprite.ts'
export function stamp(at: string | number) {
  const d = new Date(at)
  return isNaN(+d)
    ? ''
    : d.toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
}
export function Avatar({ who }: { who: string }) {
  const i = officials.findIndex((o) => o[1] === who)
  return (
    <span className={'portrait ' + (who === '皇上' ? 'imperial' : '')}>
      {i < 0 ? who === '皇上' ? '御' : '旨' : <img src={sprites[i]} alt="" />}
    </span>
  )
}
export function Text({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\*\*[^*\n]+\*\*)/g)
        .map((s, i) => (i % 2 ? <strong key={i}>{s.slice(2, -2)}</strong> : s))}
    </>
  )
}
