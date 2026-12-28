import { defineConfig, loadEnv } from 'vite'
import type { Connect } from 'vite'

// Limit the local bridge to the operations used by this UI. The browser never
// supplies an upstream URL or credentials.
const routes = new Map([
  ['/api/live-status', 'GET'],
  ['/api/agents-status', 'GET'],
  ['/api/create-task', 'POST'],
  ['/api/task-action', 'POST'],
  ['/api/review-action', 'POST'],
])
export default defineConfig(({ mode }) => {
  const { EDICT_URL = 'http://127.0.0.1:7891', EDICT_TOKEN } = loadEnv(mode, process.cwd(), 'EDICT_')
  const bridge: Connect.NextHandleFunction = async (req, res, next) => {
    const path = req.url ?? ''
    if (!path.startsWith('/api/')) return next()
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    function fail(code: number, error: string) {
      res.statusCode = code
      res.end(JSON.stringify({ ok: false, error }))
    }
    if (!routes.has(path) || routes.get(path) !== req.method) return fail(404, '未知请求')
    const origin = req.headers.origin
    if (
      (origin && origin !== 'http://' + req.headers.host && origin !== 'https://' + req.headers.host) ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      return fail(403, '仅允许同源操作')
    try {
      let body: string | undefined
      if (req.method === 'POST') {
        if (req.headers['content-type'] !== 'application/json') return fail(415, '需要 JSON')
        body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 8192) return fail(413, '请求过长')
        }
        try {
          JSON.parse(body)
        } catch {
          return fail(400, '格式有误')
        }
      }
      const response = await fetch(EDICT_URL.replace(/\/$/, '') + path, {
        method: req.method,
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Content-Type': 'application/json',
          ...(EDICT_TOKEN ? { Authorization: 'Bearer ' + EDICT_TOKEN } : {}),
        },
      })
      const data: unknown = await response.json()
      res.statusCode = response.status
      res.end(JSON.stringify(data))
    } catch {
      fail(
        502,
        req.method === 'POST'
          ? 'Edict 未确认操作，请先核对圣旨簿再重试'
          : '无法连接 Edict，请检查服务地址和运行状态',
      )
    }
  }
  const configure = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use(bridge)
  }
  return {
    plugins: [{ name: 'edict', configureServer: configure, configurePreviewServer: configure }],
    server: { host: '127.0.0.1', port: 5186, cors: false },
    preview: { host: '127.0.0.1', cors: false },
  }
})
