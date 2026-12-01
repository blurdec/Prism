const emptyGraceMs = 20_000

export function roomName(name) {
  const cleaned = name.trim().replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/gu, ' ')
  return `🔒・${[...cleaned.trim()].slice(0, 45).join('') || 'Prism'}`
}

export function createVoiceRooms(store, discord, now = Date.now) {
  const emptySince = new Map()

  async function join(guildId, ownerId, lobbyId, displayName) {
    const settings = store.get(guildId)
    const stillInLobby = () => discord.ready(guildId) && discord.channelOf(guildId, ownerId) === lobbyId
    if (lobbyId !== settings.lobbyId || !stillInLobby()) return

    const existingId = Object.keys(settings.rooms).find(id => settings.rooms[id] === ownerId)
    if (existingId && await discord.voiceExists(guildId, existingId)) {
      if (!stillInLobby()) return
      emptySince.delete(existingId)
      await discord.move(guildId, ownerId, existingId)
      return
    }

    if (existingId) {
      store.update(guildId, current => { delete current.rooms[existingId] })
      emptySince.delete(existingId)
    }
    if (!stillInLobby()) return

    const roomId = await discord.create(guildId, ownerId, roomName(displayName), settings.categoryId)
    try {
      store.update(guildId, current => { current.rooms[roomId] = ownerId })
    } catch (error) {
      await discord.remove(guildId, roomId).catch(() => {})
      throw error
    }
    if (stillInLobby()) {
      await discord.move(guildId, ownerId, roomId)
    }
  }

  async function sweep(guildId) {
    if (!discord.ready(guildId)) return
    for (const roomId of Object.keys(store.get(guildId).rooms)) {
      if (discord.occupied(guildId, roomId)) {
        emptySince.delete(roomId)
        continue
      }
      const started = emptySince.get(roomId)
      if (started === undefined) {
        emptySince.set(roomId, now())
        continue
      }
      if (now() - started < emptyGraceMs) continue

      const exists = await discord.voiceExists(guildId, roomId)
      if (!discord.ready(guildId)) return
      if (discord.occupied(guildId, roomId)) {
        emptySince.delete(roomId)
        continue
      }
      if (exists) await discord.remove(guildId, roomId)
      store.update(guildId, current => { delete current.rooms[roomId] })
      emptySince.delete(roomId)
    }
  }

  return { join, sweep, markOccupied: roomId => emptySince.delete(roomId) }
}
