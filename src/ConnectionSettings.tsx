import { useState } from 'react'
import { connection, remember } from './host.ts'

export function ConnectionSettings({ onApply, disabled }: { onApply: () => void; disabled: boolean }) {
  const [port, setPort] = useState(String(connection.port))
  const [token, setToken] = useState('')
  const [forget, setForget] = useState(false)
  const [saved, setSaved] = useState(false)
  const valid = /^\d{1,5}$/.test(port) && Number(port) > 0 && Number(port) <= 65535
  return (
    <form
      className="connection"
      onChange={() => setSaved(false)}
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid || disabled) return
        if (forget || Number(port) !== connection.port) connection.token = ''
        if (token.trim()) connection.token = token.trim()
        connection.port = Number(port)
        remember('dynasty.port', String(connection.port))
        setToken('')
        setForget(false)
        setSaved(true)
        onApply()
      }}
    >
      <h4>本机 Edict</h4>
      <label>
        端口
        <input
          className="search"
          inputMode="numeric"
          value={port}
          onChange={(e) => setPort(e.target.value)}
          maxLength={5}
          required
        />
      </label>
      <label>
        访问令牌（可选）
        <input
          className="search"
          type="password"
          autoComplete="off"
          value={token}
          maxLength={4096}
          placeholder={connection.token ? '已填写，留空保留' : '仅限本次打开面板期间'}
          onChange={(e) => setToken(e.target.value)}
        />
      </label>
      {connection.token && !token && (
        <label>
          <input type="checkbox" checked={forget} onChange={(e) => setForget(e.target.checked)} />{' '}
          清除令牌
        </label>
      )}
      <div className="buttons">
        <button disabled={disabled || !valid} type="submit">
          应用连接设置
        </button>
        {saved && <small>已应用</small>}
      </div>
      <p className="tip">
        仅连接 127.0.0.1。切换端口会清除原令牌。应用后选择「连接 Edict」即可读取看板。
      </p>
    </form>
  )
}
