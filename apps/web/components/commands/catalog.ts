import type { Availability } from '@/lib/product'
import type { Localized } from '@/lib/i18n'
import type { Permission } from '@/lib/discord/permissions'
export { bitfield, type Permission } from '@/lib/discord/permissions'

export const categories = [
  { id: 'music', label: 'เพลง', en: 'Music' },
  { id: 'economy', label: 'เครดิตและเกม', en: 'Economy' },
  { id: 'cards', label: 'การ์ดสะสม', en: 'Cards' },
  { id: 'decorator', label: 'จัดเซิร์ฟเวอร์', en: 'Decorator' },
  { id: 'ticket', label: 'ระบบทิกเก็ต', en: 'Ticket' },
  { id: 'admin', label: 'ดูแลและแจ้งเตือน', en: 'Admin & Notifications' },
] as const

export type Category = (typeof categories)[number]
export type CategoryId = Category['id']

export const actorBase = ['VIEW_CHANNEL', 'USE_APPLICATION_COMMANDS'] as const satisfies readonly Permission[]
const botText = ['VIEW_CHANNEL', 'SEND_MESSAGES'] as const satisfies readonly Permission[]
export const botEmbed = [...botText, 'EMBED_LINKS'] as const satisfies readonly Permission[]
const botAudio = ['VIEW_CHANNEL', 'CONNECT', 'SPEAK'] as const satisfies readonly Permission[]
const botTicket = [...botEmbed, 'MANAGE_CHANNELS', 'MANAGE_ROLES'] as const satisfies readonly Permission[]

type PlannedStatus = 'spec' | 'proposal'
type Rules = {
  actor?: readonly Permission[]
  bot?: readonly Permission[]
  condition?: Localized
  cooldown?: Localized
}

export type Command = {
  category: CategoryId
  name: string
  description: Localized
  example: string | Localized
  status: Availability
  syntax?: string
  transport?: 'prefix'
} & Rules

function planned(
  category: CategoryId,
  name: string,
  description: Localized,
  example: string | Localized,
  _status: PlannedStatus,
  rules: Rules = {},
): Command {
  return { category, name, description, example, status: 'coming-soon', ...rules }
}

const copy = (th: string, en: string): Localized => ({ th, en })

// Moderation commands that exist: registered per server when Cases → Moderation slash commands is on.
function moderation(name: string, description: Localized, example: Localized, rules: Rules): Command {
  const setup = copy('เปิดได้ที่แดชบอร์ด → Cases → Moderation slash commands', 'Turn on in Dashboard → Cases → Moderation slash commands.')
  const condition = rules.condition ? copy(`${rules.condition.th} · ${setup.th}`, `${rules.condition.en} ${setup.en}`) : setup
  return { category: 'admin', name, description, example, status: 'beta', ...rules, condition }
}

const sameVoice = copy('ผู้ใช้ต้องอยู่ในห้องเสียงเดียวกับบอท', 'You must be in the same voice channel as the bot.')
const credits = copy('ใช้เครดิตเสมือน Prism', 'This uses virtual Prism credits.')
const ticketStaff = copy('ต้องเป็นทีมดูแลที่มีสิทธิ์เข้าถึงทิกเก็ตนี้', 'You must be a member of the support team with access to this ticket.')
const aboveTarget = copy('ลำดับบทบาทสูงสุดของผู้ใช้และบอทต้องสูงกว่าเป้าหมาย โดยเจ้าของเซิร์ฟเวอร์ได้รับข้อยกเว้นสำหรับลำดับบทบาทของผู้ใช้', 'Your highest role and the bot’s highest role must both outrank the target’s. The server owner is exempt from the user-side role check.')

const prefixBot = ['VIEW_CHANNEL', 'SEND_MESSAGES', 'READ_MESSAGE_HISTORY'] as const
const workerRequired = 'Requires a configured Voice Worker. Use the prefix configured by your server.'
const connectedVoice = 'Join a voice channel. If Prism is connected, use that same channel.'
const playbackControl = 'You must be the current requester or have Manage Server.'
const queueManagement = 'Requires Manage Server.'
const prefixCommands = [
  ['help', 'ดูรายการคำสั่งบอท', 'Show the worker command list.'],
  ['ping', 'ตรวจการตอบสนอง', 'Check whether the worker is responding.'],
  ['list', 'ดูรายการเพลง', 'List configured catalog tracks.'],
  ['play', 'เปิดเพลงหรือเพิ่มเข้าคิว', 'Find a track by title or catalog ID, then play or queue it.', connectedVoice, '<song or catalog ID>', 'lofi study'],
  ['queue', 'ดูเพลงและคิวปัจจุบัน', 'View the current track and pending queue.', connectedVoice],
  ['remove', 'นำเพลงออกจากคิว', 'Remove a pending track by its queue position.', 'You can remove your own requests. A server manager can remove any request.', '<position>', '2'],
  ['shuffle', 'สลับเพลงในคิว', 'Shuffle the pending tracks.', queueManagement],
  ['clear', 'ล้างคิวเพลง', 'Clear pending tracks while the current track keeps playing.', queueManagement],
  ['pause', 'พักเพลง', 'Pause the current track.', playbackControl],
  ['resume', 'เล่นเพลงต่อ', 'Resume the current track.', playbackControl],
  ['skip', 'ข้ามเพลง', 'Skip the current track.', playbackControl],
  ['stop', 'หยุดและออกจากห้อง', 'Stop playback and disconnect.', playbackControl],
] as const

export const commands: Command[] = [
  ...prefixCommands.map(([verb, th, en, requirement, usage, example]): Command => ({
    category: ['help', 'ping'].includes(verb) ? 'admin' : 'music',
    status: 'beta', transport: 'prefix', name: `!prism ${verb}`,
    description: copy(th, en), syntax: usage ? `!prism ${verb} ${usage}` : `!prism ${verb}`,
    example: example ? `!prism ${verb} ${example}` : `!prism ${verb}`,
    bot: verb === 'play' ? [...prefixBot, 'CONNECT', 'SPEAK'] : prefixBot,
    actor: requirement === queueManagement ? ['MANAGE_GUILD'] : undefined,
    condition: copy('ต้องตั้งค่า Voice Worker', [workerRequired, requirement !== undefined && connectedVoice, requirement !== connectedVoice && requirement].filter(Boolean).join(' ')),
    cooldown: copy('ไม่มีคูลดาวน์เฉพาะคำสั่งใน Voice Worker', 'No command-specific cooldown in the Voice Worker.'),
  })),
  ...(['help', 'ping'] as const).map((name): Command => ({
    category: 'admin', name: `/${name}`, example: `/${name}`, status: 'beta', bot: [],
    description: name === 'help' ? copy('ดูรายการคำสั่งบอท', 'Show the Prism command list.') : copy('ตรวจการตอบสนอง', 'Check whether Prism is responding.'),
    condition: copy('ต้องลงทะเบียนคำสั่ง', 'The application must register this slash command.'),
    cooldown: copy('ไม่มีคูลดาวน์เฉพาะคำสั่ง', 'No command-specific cooldown.'),
  })),
  {
    category: 'admin', name: '/prism-status', description: copy('ตรวจการรับ Interaction ของ Prism และเปิดปุ่มทดสอบการตอบกลับกับ Modal', 'Check whether Prism receives interactions and open controls to test replies and modals.'),
    example: '/prism-status', status: 'beta', bot: [],
    condition: copy('ผู้ดูแลแอปต้องลงทะเบียนคำสั่งในเซิร์ฟเวอร์ที่ใช้ทดสอบ', 'The app administrator must register the command in the test server.'),
    cooldown: copy('ตัวจัดการปัจจุบันไม่มีคูลดาวน์ระดับแอป', 'The current handler has no application-level cooldown.'),
  },

  planned('music', '/join', copy('ให้ Prism เข้าห้องเสียงที่คุณอยู่', 'Have Prism join your voice channel.'), '/join', 'proposal', { bot: botAudio, condition: copy('ผู้ใช้ต้องเข้าห้องเสียงก่อน', 'You must join a voice channel first.') }),
  planned('music', '/play', copy('ค้นหาเพลงหรือเพิ่มเพลงจากแหล่งที่ได้รับอนุญาตลงในคิว', 'Search for music or add a track from an authorized source to the queue.'), '/play query:lofi study beats', 'proposal', { bot: botAudio, condition: copy('ผู้ใช้ต้องเข้าห้องเสียงก่อน และอยู่ห้องเดียวกับบอทเมื่อบอทเชื่อมต่ออยู่', 'Join a voice channel first. If the bot is connected, join its channel.') }),
  planned('music', '/pause', copy('หยุดเพลงปัจจุบันชั่วคราวโดยเก็บตำแหน่งเดิมไว้', 'Pause the current track and keep its playback position.'), '/pause', 'proposal', { condition: sameVoice }),
  planned('music', '/resume', copy('เล่นเพลงต่อจากตำแหน่งที่หยุดไว้', 'Resume the current track from the last position.'), '/resume', 'proposal', { bot: botAudio, condition: sameVoice }),
  planned('music', '/skip', copy('ข้ามเพลงปัจจุบันแล้วเล่นเพลงถัดไปในคิว', 'Skip the current track and play the next one in the queue.'), '/skip', 'proposal', { bot: botAudio, condition: sameVoice }),
  planned('music', '/queue', copy('ดูเพลงที่กำลังเล่นและลำดับเพลงที่รออยู่', 'See what is playing and which tracks are next.'), '/queue', 'proposal'),
  planned('music', '/clearqueue', copy('นำเพลงที่รอเล่นทั้งหมดออกจากคิว', 'Remove every pending track from the queue.'), '/clearqueue', 'proposal', { condition: sameVoice }),
  planned('music', '/volume', copy('ปรับระดับเสียงที่บอทส่งเข้าห้องเสียง', 'Adjust the bot’s volume in the voice channel.'), '/volume percent:65', 'proposal', { bot: botAudio, condition: sameVoice }),
  planned('music', '/leave', copy('ให้ Prism ออกจากห้องเสียง', 'Have Prism leave the voice channel.'), '/leave', 'proposal', { condition: sameVoice }),

  planned('economy', '/balance', copy('ดูยอดเครดิต Prism ของคุณ', 'Check your Prism credit balance.'), '/balance', 'spec'),
  planned('economy', '/daily', copy('รับเครดิต Prism รายวัน', 'Claim your daily Prism credits.'), '/daily', 'spec', { cooldown: copy('รับได้วันละครั้ง รอบรีเซ็ตอยู่ระหว่างกำหนด', 'Available once a day. The reset time is pending.') }),
  planned('economy', '/work', copy('ทำกิจกรรมเพื่อรับเครดิต Prism', 'Complete an activity to earn Prism credits.'), '/work', 'spec', { cooldown: copy('ระยะเวลารอก่อนทำงานซ้ำอยู่ระหว่างกำหนด', 'The interval between work activities is pending.') }),
  planned('economy', '/pay', copy('โอนเครดิต Prism ให้สมาชิกคนอื่นในเซิร์ฟเวอร์', 'Send Prism credits to another server member.'), '/pay member:@Ari amount:100', 'spec', { condition: copy('ต้องมียอดเครดิตเพียงพอ', 'You need enough credits to complete this action.') }),
  planned('economy', '/leaderboard', copy('ดูอันดับยอดเครดิต Prism ของสมาชิก', 'See how members rank by Prism credit balance.'), '/leaderboard', 'spec', { bot: botEmbed }),
  planned('economy', '/history', copy('ดูรายการรับ จ่าย และโอนเครดิตของคุณ', 'View credits earned, spent, and transferred.'), '/history', 'spec'),
  planned('economy', '/slots', copy('หมุนสล็อตและดูผลของรอบ', 'Spin the slots and see the result.'), '/slots amount:25', 'proposal', { condition: credits, cooldown: copy('คูลดาวน์ต่อรอบอยู่ระหว่างกำหนด', 'The cooldown between rounds is pending.') }),
  planned('economy', '/coinflip', copy('เลือกด้านของเหรียญแล้วดูผลการทาย', 'Pick heads or tails and see the result.'), '/coinflip side:heads amount:25', 'proposal', { condition: credits, cooldown: copy('คูลดาวน์ต่อรอบอยู่ระหว่างกำหนด', 'The cooldown between rounds is pending.') }),
  planned('economy', '/blackjack', copy('เริ่มรอบแบล็กแจ็กเพื่อเลือกจั่วหรืออยู่', 'Start a hand of blackjack and choose whether to hit or stand.'), '/blackjack amount:25', 'proposal', { condition: credits, cooldown: copy('คูลดาวน์ต่อรอบอยู่ระหว่างกำหนด', 'The cooldown between rounds is pending.') }),

  planned('cards', '/gacha', copy('ใช้เครดิต Prism เพื่อสุ่มการ์ดสะสม ดูอัตราออกได้ในคลังการ์ด', 'Spend Prism credits to draw a collectible card. See drop rates in the Card Codex.'), '/gacha', 'spec', { condition: copy('ต้องมียอดเครดิตเพียงพอ', 'You need enough credits to complete this action.') }),
  planned('cards', '/inventory', copy('ดูคลังการ์ดของคุณ รวมทั้งการ์ดที่มีซ้ำ', 'View your collection, including duplicate cards.'), '/inventory rarity:epic', 'spec'),

  planned('decorator', '/decorator preview', copy('เทียบธีมกับโครงสร้างปัจจุบันเพื่อดูห้องที่ใช้ต่อ ห้องที่จะสร้าง และสิทธิ์ที่ขาด', 'Compare a theme with your server to see which channels will be reused or created and which permissions are missing.'), copy('/decorator preview theme:study-and-chill locale:th', '/decorator preview theme:study-and-chill locale:en'), 'proposal', {
    actor: ['MANAGE_GUILD'], bot: ['VIEW_CHANNEL'], condition: copy('เป็นทางลัดที่เสนอสำหรับพรีวิวในแดชบอร์ด', 'Proposed shortcut for the dashboard preview.'),
  }),
  planned('decorator', '/decorator apply', copy('สร้างห้องและหมวดหมู่จากธีมที่ตรวจพรีวิวแล้ว งานเดิมรันต่อได้โดยไม่สร้างห้องซ้ำ', 'Create channels and categories from a reviewed theme. An existing job can resume without duplicating channels.'), '/decorator apply template:study-and-chill', 'proposal', {
    actor: ['MANAGE_GUILD'], bot: ['VIEW_CHANNEL', 'MANAGE_CHANNELS'], condition: copy('ต้องยืนยันพรีวิวก่อน หากธีมแก้สิทธิ์เฉพาะช่อง บอทต้องมี MANAGE_ROLES เพิ่ม', 'Confirm the preview first. Themes that change channel overrides also require MANAGE_ROLES on the bot.'),
  }),
  planned('decorator', '/decorator status', copy('ตรวจสถานะและผลการสร้างห้องของงานที่เริ่มไว้', 'Check the status and results of an existing channel setup job.'), '/decorator status job:example-job', 'proposal', {
    actor: ['MANAGE_GUILD'], bot: [],
  }),

  planned('ticket', '/ticket panel', copy('เผยแพร่แผงเปิดทิกเก็ตพร้อมปุ่มเลือกหัวข้อ', 'Publish a ticket panel with controls to choose a topic.'), '/ticket panel channel:#support', 'proposal', {
    actor: ['MANAGE_GUILD'], bot: botEmbed, condition: copy('บอทต้องส่งข้อความและ Embed ได้ในห้องที่จะวางแผง', 'The bot must be able to send messages and embeds in the target channel.'),
  }),
  planned('ticket', '/ticket open', copy('เลือกหัวข้อเพื่อเปิดห้องช่วยเหลือส่วนตัว', 'Choose a topic and open a private support channel.'), '/ticket open topic:technical', 'proposal', {
    bot: botTicket, condition: copy('ขั้นตอนหลักเริ่มจากปุ่มบนแผง และใช้สิทธิ์เฉพาะผู้เปิดกับทีมดูแล', 'The main flow starts from the panel button. Access is restricted to the requester and support staff.'),
  }),
  planned('ticket', '/ticket claim', copy('รับเรื่องเพื่อให้ผู้เปิดทิกเก็ตรู้ว่าใครกำลังช่วยเหลือ', 'Claim a ticket so the requester knows who is helping.'), '/ticket claim', 'proposal', {
    bot: botText, condition: ticketStaff,
  }),
  planned('ticket', '/ticket close', copy('ปิดทิกเก็ตและเก็บประวัติการสนทนาสำหรับผู้มีสิทธิ์', 'Close a ticket and retain its transcript for authorized users.'), copy('/ticket close reason:แก้ไขแล้ว', '/ticket close reason:Resolved'), 'proposal', {
    bot: [...botTicket, 'READ_MESSAGE_HISTORY'], condition: ticketStaff,
  }),
  planned('ticket', '/ticket transcript', copy('ขอเปิดประวัติของทิกเก็ตที่คุณมีสิทธิ์เข้าถึง', 'Request a transcript for a ticket you can access.'), '/ticket transcript ticket:example-ticket', 'proposal', {
    condition: copy('ส่งลิงก์ประวัติที่เก็บไว้ให้เฉพาะผู้เปิดทิกเก็ตและทีมดูแลที่มีสิทธิ์', 'Stored transcripts are shared only with the requester and authorized support staff.'),
  }),

  planned('admin', '/clear', copy('ลบข้อความได้ถึง 100 ข้อความต่อครั้ง พร้อมตัวกรองสมาชิกหรือข้อความบอท', 'Delete up to 100 messages at a time, with filters for members or bot messages.'), '/clear amount:20 filter:bots', 'spec', {
    actor: ['MANAGE_MESSAGES'], bot: ['VIEW_CHANNEL', 'READ_MESSAGE_HISTORY', 'MANAGE_MESSAGES'],
    condition: copy('Discord อนุญาตให้ลบแบบกลุ่มเฉพาะข้อความที่อายุน้อยกว่า 14 วัน', 'Discord allows bulk deletion only for messages under 14 days old.'),
  }),
  planned('admin', '/warn', copy('บันทึกคำเตือนพร้อมเหตุผลในประวัติสมาชิก', 'Record a warning and its reason in a member’s history.'), copy('/warn member:@Ari reason:ส่งข้อความซ้ำ', '/warn member:@Ari reason:Repeated messages'), 'spec', {
    actor: ['MODERATE_MEMBERS'], condition: copy('เสนอให้ใช้สิทธิ์ Moderate Members สำหรับการบันทึกคำเตือนของ Prism', 'Prism proposes using Moderate Members to record warnings.'),
  }),
  planned('admin', '/warnings', copy('เปิดดูประวัติคำเตือนของสมาชิก', 'View a member’s warning history.'), '/warnings member:@Ari', 'spec', {
    actor: ['MODERATE_MEMBERS'], condition: copy('เสนอให้ใช้สิทธิ์ Moderate Members สำหรับการอ่านประวัติคำเตือน', 'Prism proposes using Moderate Members to view warning history.'),
  }),
  moderation('/timeout', copy('จำกัดการส่งข้อความและการเข้าร่วมห้องเสียงของสมาชิกชั่วคราว', 'Temporarily restrict a member from sending messages or joining voice channels.'), copy('/timeout member:@Ari minutes:10 reason:ส่งข้อความซ้ำ', '/timeout member:@Ari minutes:10 reason:Repeated messages'), {
    actor: ['MODERATE_MEMBERS'], bot: ['MODERATE_MEMBERS'], condition: copy(`${aboveTarget.th} และยกเว้นเจ้าของเซิร์ฟเวอร์หรือสมาชิกที่มี Administrator จากการถูก timeout`, `${aboveTarget.en} Discord prevents timeouts on the server owner and members with Administrator.`),
  }),
  moderation('/kick', copy('นำสมาชิกออกจากเซิร์ฟเวอร์ สมาชิกกลับมาได้ด้วยคำเชิญ', 'Remove a member from the server. They can return with an invitation.'), copy('/kick member:@Ari reason:ละเมิดกฎเซิร์ฟเวอร์', '/kick member:@Ari reason:Broke server rules'), {
    actor: ['KICK_MEMBERS'], bot: ['KICK_MEMBERS'], condition: aboveTarget,
  }),
  moderation('/ban', copy('แบนสมาชิกเพื่อป้องกันการกลับเข้าเซิร์ฟเวอร์', 'Ban a member to prevent them from rejoining the server.'), copy('/ban member:@Ari reason:ละเมิดกฎซ้ำ', '/ban member:@Ari reason:Repeated rule violations'), {
    actor: ['BAN_MEMBERS'], bot: ['BAN_MEMBERS'], condition: aboveTarget,
  }),
  planned('admin', '/rank', copy('ดูเลเวลและแถบความคืบหน้า XP ของสมาชิก', 'View a member’s level and XP progress.'), '/rank member:@Ari', 'spec', {
    cooldown: copy('Chat XP มีช่วงรอสะสมตามการตั้งค่า เช่น 1 นาทีต่อครั้ง ส่วนคูลดาวน์ของคำสั่งอยู่ระหว่างกำหนด', 'Chat XP follows the configured interval, such as once per minute. The command cooldown is pending.'),
  }),
  planned('admin', '/levels', copy('ดูอันดับเลเวลประจำเซิร์ฟเวอร์', 'View the server level leaderboard.'), '/levels', 'spec', { bot: botEmbed }),
]
