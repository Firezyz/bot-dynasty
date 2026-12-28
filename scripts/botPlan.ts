// Offline, portable creation data only. Never include local Orca account identifiers.
import { roster } from '../src/botRoster.ts'
console.log(
  JSON.stringify(
    roster.map(({ name, purpose }) => ({ name, purpose, agent: 'codex' })),
    null,
    2,
  ),
)
