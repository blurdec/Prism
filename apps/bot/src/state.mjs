import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const snowflake = /^[1-9][0-9]{0,19}$/
const validId = value => typeof value === 'string' && snowflake.test(value)

function readState(path) {
  let state
  try {
    state = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
  if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Invalid Prism voice state file')
  for (const [guildId, guild] of Object.entries(state)) {
    if (!validId(guildId) || !guild || (guild.lobbyId !== null && !validId(guild.lobbyId))
      || (guild.categoryId !== null && !validId(guild.categoryId))
      || !guild.rooms || Array.isArray(guild.rooms) || typeof guild.rooms !== 'object'
      || !Object.entries(guild.rooms).every(([channelId, ownerId]) => validId(channelId) && validId(ownerId))) {
      throw new Error('Invalid Prism voice state entry')
    }
  }
  return state
}

export function openVoiceStore(path) {
  let state = readState(path)
  return {
    guildIds: () => Object.keys(state),
    get: guildId => structuredClone(state[guildId] ?? { lobbyId: null, categoryId: null, rooms: {} }),
    update(guildId, apply) {
      const current = this.get(guildId)
      apply(current)
      const next = { ...state, [guildId]: current }
      mkdirSync(dirname(path), { recursive: true })
      const temporary = `${path}.tmp`
      writeFileSync(temporary, JSON.stringify(next), { mode: 0o600 })
      renameSync(temporary, path)
      state = next
    },
  }
}

export function serializeByGuild() {
  const pending = new Map()
  return (guildId, work) => {
    const next = (pending.get(guildId) ?? Promise.resolve()).catch(() => {}).then(work)
    pending.set(guildId, next)
    return next.finally(() => {
      if (pending.get(guildId) === next) pending.delete(guildId)
    })
  }
}
