import themes from '../../web/lib/discord/room-themes.json' with { type: 'json' }

export { themes }
const channelTypes = { text: 0, voice: 2, group: 4 }
const view = 1n << 10n

export function getTheme(id, language) {
  const theme = themes.find(item => item.id === id)
  if (!theme || !['th', 'en'].includes(language)) return null
  return {
    name: theme.labels[language],
    rooms: theme.rooms.map(({ names, ...room }) => ({ ...room, name: names[language] })),
  }
}

function isPrivateFor(channel, { guildId, botId, roleId }) {
  const overwrites = channel.permissionOverwrites?.cache
  return Boolean(
    overwrites?.get(guildId)?.deny.has(view)
    && overwrites.get(roleId)?.allow.has(view)
    && overwrites.get(botId)?.allow.has(view)
    && [...overwrites.values()].every(entry =>
      !entry.allow.has(view) || entry.id === roleId || entry.id === botId),
  )
}

export function planRooms(theme, channels, permissions) {
  const items = new Map()
  for (const room of theme.rooms) {
    const type = channelTypes[room.type]
    const parent = room.parent ? items.get(room.parent) : null
    const parentId = parent?.existingId ?? null
    const matches = room.parent && !parentId ? [] : channels.filter(channel =>
      channel.type === type && channel.name === room.name && channel.parentId === parentId,
    )
    const matchingChannel = matches[0]
    let reason = ''
    if (room.parent && (!parent || parent.status === 'blocked')) reason = 'หมวดหมู่ใช้งานไม่ได้'
    else if (room.restricted && !permissions.roleId) reason = 'ยังไม่ได้เลือกบทบาททีมดูแล'
    else if (matches.length > 1) reason = 'มีหลายห้องชื่อเดียวกัน'
    else if (room.restricted && matchingChannel && !isPrivateFor(matchingChannel, permissions)) {
      reason = 'ห้องเดิมมีสิทธิ์ต่างจากห้องทีมดูแล'
    }

    items.set(room.key, {
      ...room, type, reason,
      status: reason ? 'blocked' : matchingChannel ? 'reuse' : 'create',
      existingId: !reason && matchingChannel ? matchingChannel.id : null,
    })
  }
  return [...items.values()]
}

export function planFingerprint(plan) {
  return JSON.stringify(plan.map(({ key, status, existingId, reason }) => [key, status, existingId, reason]))
}

export async function applyRoomPlan(plan, create) {
  const resolved = new Map()
  let created = 0
  for (const item of plan) {
    if (item.status === 'blocked') continue
    if (item.existingId) {
      resolved.set(item.key, item.existingId)
      continue
    }
    try {
      const parentId = item.parent ? resolved.get(item.parent) : null
      if (item.parent && !parentId) throw new Error('Missing parent category')
      resolved.set(item.key, await create(item, parentId))
      created += 1
    } catch (error) {
      return { created, failed: item.name, error }
    }
  }
  return { created }
}
