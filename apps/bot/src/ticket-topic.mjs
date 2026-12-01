const topicPrefix = 'prism-ticket:'
const idPattern = '[1-9][0-9]{0,19}'
const ticketPattern = new RegExp(`^${topicPrefix}(${idPattern}):(${idPattern}):(open|closed):(-|${idPattern})$`)

export function readTicketTopic(topic) {
  const match = ticketPattern.exec(topic ?? '')
  if (!match) return null
  return { ownerId: match[1], roleId: match[2], state: match[3], claimedBy: match[4] }
}

export const ticketTopic = ({ ownerId, roleId, state, claimedBy }) => `${topicPrefix}${ownerId}:${roleId}:${state}:${claimedBy}`
