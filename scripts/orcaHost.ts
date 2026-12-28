import { spawnSync } from 'node:child_process'
import { planRoster, type OrcaBot } from '../src/botRoster.ts'

const command =
  process.env.ORCA_CLI_COMMAND ||
  (process.env.ORCA_DEV_REPO_ROOT ? 'orca-dev' : process.platform === 'linux' ? 'orca-ide' : 'orca')

export function orca(args: string[]) {
  const result = spawnSync(command, [...args, '--environment', 'local', '--json'], {
    encoding: 'utf8',
    timeout: 30000,
    maxBuffer: 12 * 1024 * 1024,
  })
  if (result.error) throw result.error
  const response = JSON.parse(result.stdout || result.stderr)
  if (!response.ok) throw new Error(response.error?.message ?? 'Orca 操作失败')
  return response.result
}
export function inspectBots() {
  const result: unknown = orca(['bot', 'list'])
  if (!result || typeof result !== 'object' || !('bots' in result) || !Array.isArray(result.bots))
    throw new Error('无法读取 Orca Bot 名单，停止初始化')
  return planRoster(result.bots as OrcaBot[])
}
