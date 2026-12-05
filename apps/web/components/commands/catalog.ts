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
  // /music runs the same commands through the website and the Music Worker (Dashboard → Music adds it to the server).
  ...prefixCommands.filter(([verb]) => !['help', 'ping', 'list'].includes(verb)).map(([verb, th, en, requirement, usage, example]): Command => ({
    category: 'music', status: 'beta', name: `/music ${verb}`,
    description: copy(th, en), syntax: usage ? `/music ${verb} ${verb === 'play' ? 'query' : 'position'}:${usage}` : `/music ${verb}`,
    example: example ? `/music ${verb} ${verb === 'play' ? 'query' : 'position'}:${example}` : `/music ${verb}`,
    bot: verb === 'play' ? ['VIEW_CHANNEL', 'CONNECT', 'SPEAK'] : [],
    actor: requirement === queueManagement ? ['MANAGE_GUILD'] : undefined,
    condition: copy('เปิดได้ที่แดชบอร์ด → Music และต้องตั้ง Music Worker พร้อม PRISM_MUSIC_DATABASE_URL',
      'Turn on in Dashboard → Music. Needs the Music Worker with PRISM_MUSIC_DATABASE_URL set.'),
    cooldown: copy('ไม่มีคูลดาวน์เฉพาะคำสั่ง ตอบกลับภายใน ~2 วินาทีเมื่อ Worker ออนไลน์', 'No command-specific cooldown. Replies in about 2 seconds when the worker is online.'),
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
  planned('music', '/volume', copy('ปรับระดับเสียงที่บอทส่งเข้าห้องเสียง', 'Adjust the bot’s volume in the voice channel.'), '/volume percent:65', 'proposal', { bot: botAudio, condition: sameVoice }),
  planned('music', '/leave', copy('ให้ Prism ออกจากห้องเสียง', 'Have Prism leave the voice channel.'), '/leave', 'proposal', { condition: sameVoice }),

  // Shards and cards that exist: registered per server when Dashboard → Shards is on.
  ...([
    ['balance', 'ดูยอด Shards และอันดับของคุณ', 'Check your Shards and rank.', '/shards balance'],
    ['daily', 'รับ Shards รายวัน (รีเซ็ตเที่ยงคืนเวลาไทย)', 'Collect daily Shards (resets at midnight Bangkok time).', '/shards daily'],
    ['work', 'ทำงานรับ Shards ตามช่วงรอที่ตั้งไว้', 'Work for Shards after the configured cooldown.', '/shards work'],
    ['coinflip', 'วางเดิมพัน Shards ทายหัวหรือก้อย', 'Bet Shards on heads or tails.', '/shards coinflip bet:50 side:heads'],
    ['dice', 'วางเดิมพัน Shards ทายเลขลูกเต๋า ถูกได้ 5 เท่า', 'Bet Shards on a die roll; a correct guess pays five times.', '/shards dice bet:50 number:4'],
  ] as const).map(([sub, th, en, example]): Command => ({
    category: 'economy', name: `/shards ${sub}`, description: copy(th, en), example, status: 'beta', bot: [],
    condition: copy('เปิดได้ที่แดชบอร์ด → Shards (เกมเปิดแยกได้)', 'Turn on in Dashboard → Shards. Games can be turned on separately.'),
    cooldown: copy('daily วันละครั้ง, work ตามคูลดาวน์ที่ตั้งไว้ คำสั่งที่ส่งซ้ำไม่จ่ายซ้ำ', 'Daily once a day, work after its cooldown. A retried command never pays twice.'),
  })),
  ...([
    ['draw', 'เปิดซองการ์ด 1 ใบด้วย Shards (Holo 100, Prism 300) การ์ดเก็บในคอลเลกชันของคุณ', 'Open one card with Shards (Holo 100, Prism 300) and keep it in your collection.', '/cards draw pack:holo'],
    ['inventory', 'ดูการ์ดที่คุณมีในเซิร์ฟเวอร์นี้', 'See the cards you own in this server.', '/cards inventory'],
    ['trade', 'เสนอแลกการ์ดกับสมาชิก ขอการ์ดหรือ Shards กลับได้ หรือให้ฟรี ผู้รับกดยอมรับ/ปฏิเสธ หมดอายุใน 24 ชม.', 'Offer a card to a member for a card, Shards or as a gift. They accept or decline; offers expire in 24 hours.', '/cards trade member:@Ari give:N-001 want:N-003'],
  ] as const).map(([sub, th, en, example]): Command => ({
    category: 'cards', name: `/cards ${sub}`, description: copy(th, en), example, status: 'beta', bot: [],
    condition: copy('ใช้ได้เมื่อเปิด Shards ในแดชบอร์ด อัตราออกเหมือนหน้า Cards', 'Available while Shards is on. Odds match the Cards page.'),
    cooldown: copy('ไม่มีคูลดาวน์ คำสั่งที่ส่งซ้ำไม่หัก Shards ซ้ำ', 'No cooldown. A retried command never charges twice.'),
  })),
  planned('economy', '/pay', copy('โอนเครดิต Prism ให้สมาชิกคนอื่นในเซิร์ฟเวอร์', 'Send Prism credits to another server member.'), '/pay member:@Ari amount:100', 'spec', { condition: copy('ต้องมียอดเครดิตเพียงพอ', 'You need enough credits to complete this action.') }),
  planned('economy', '/leaderboard', copy('ดูอันดับยอดเครดิต Prism ของสมาชิก', 'See how members rank by Prism credit balance.'), '/leaderboard', 'spec', { bot: botEmbed }),
  planned('economy', '/history', copy('ดูรายการรับ จ่าย และโอนเครดิตของคุณ', 'View credits earned, spent, and transferred.'), '/history', 'spec'),
  planned('economy', '/slots', copy('หมุนสล็อตและดูผลของรอบ', 'Spin the slots and see the result.'), '/slots amount:25', 'proposal', { condition: credits, cooldown: copy('คูลดาวน์ต่อรอบอยู่ระหว่างกำหนด', 'The cooldown between rounds is pending.') }),
  planned('economy', '/blackjack', copy('เริ่มรอบแบล็กแจ็กเพื่อเลือกจั่วหรืออยู่', 'Start a hand of blackjack and choose whether to hit or stand.'), '/blackjack amount:25', 'proposal', { condition: credits, cooldown: copy('คูลดาวน์ต่อรอบอยู่ระหว่างกำหนด', 'The cooldown between rounds is pending.') }),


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
  moderation('/warn', copy('บันทึกคำเตือนพร้อมเหตุผลในประวัติเคส และส่ง DM แจ้งสมาชิก (ปิดได้ด้วย dm:false)', 'Record a warning with its reason in the case history and DM the member (dm:false skips the DM).'), copy('/warn member:@Ari reason:ส่งข้อความซ้ำ', '/warn member:@Ari reason:Repeated messages'), {
    actor: ['MODERATE_MEMBERS'], bot: [], condition: copy('ผู้ใช้ต้องมียศสูงกว่าเป้าหมาย ถ้าเปิด Cases → Automatic punishment คำเตือนที่ครบจำนวนจะลงโทษอัตโนมัติด้วยสิทธิ์ของผู้เตือน', 'Your highest role must outrank the member. With Cases → Automatic punishment on, the warning that reaches the count applies the punishment with your permissions.'),
  }),
  moderation('/warnings', copy('ดูคำเตือนล่าสุด 10 รายการและจำนวนทั้งหมดของสมาชิก', 'See a member’s 10 most recent warnings and their total.'), copy('/warnings member:@Ari', '/warnings member:@Ari'), {
    actor: ['MODERATE_MEMBERS'], bot: [],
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
  ...(['rank', 'levels'] as const).map((name): Command => ({
    category: 'admin', name: `/${name}`, example: `/${name}`, status: 'beta', bot: [],
    description: name === 'rank' ? copy('ดูเลเวล Light อันดับ และความคืบหน้าของคุณ', 'View your Light level, rank and progress.')
      : copy('ดู 10 อันดับ Light สูงสุดของเซิร์ฟเวอร์และอันดับของคุณ', 'View the server’s top 10 Light levels and your own rank.'),
    condition: copy('เปิด Light ได้ที่แดชบอร์ด → Light · Levels (XP จากแชตหรือเสียงต้องใช้ Member Worker)', 'Turn on Light in Dashboard → Light · Levels. Chat or voice XP needs the Member Worker.'),
    cooldown: copy('Chat XP ได้ตามช่วงรอที่ตั้งไว้ คำสั่งไม่มีคูลดาวน์เฉพาะ', 'Chat XP follows the configured interval. No command-specific cooldown.'),
  })),
  // Registered per server by lib/community/tools.ts when the matching dashboard module is on.
  ...([
    ['/profile view', 'ดูโปรไฟล์เซิร์ฟเวอร์ของคุณหรือของสมาชิกคนอื่น', 'Show your server profile or another member’s.', '/profile view member:@Ari', 'profiles'],
    ['/profile bio', 'ตั้งคำแนะนำตัวในโปรไฟล์ (ไม่เกิน 160 ตัวอักษร เว้นว่างเพื่อลบ)', 'Set your profile bio (up to 160 characters; leave empty to clear).', '/profile bio text:Hello!', 'profiles'],
    ['/chamber name', 'เปลี่ยนชื่อห้องเสียงส่วนตัวของคุณ (1 ครั้งทุก 10 นาที)', 'Rename your private voice Chamber (once every 10 minutes).', '/chamber name name:Study room', 'chambers'],
    ['/chamber limit', 'ตั้งจำนวนคนที่เข้าห้องได้ (0 = ไม่จำกัด)', 'Set how many members can join (0 for no limit).', '/chamber limit members:5', 'chambers'],
    ['/chamber lock', 'ล็อกห้อง คนใหม่เข้าไม่ได้', 'Lock your Chamber so nobody new can join.', '/chamber lock', 'chambers'],
    ['/chamber unlock', 'ปลดล็อกห้องให้เข้าได้อีกครั้ง', 'Let members join your Chamber again.', '/chamber unlock', 'chambers'],
    ['/remind set', 'ตั้งเตือนความจำในห้องนี้ (1 นาทีถึง 30 วัน)', 'Set a reminder in this channel (1 minute to 30 days).', '/remind set minutes:30 text:Stand-up', 'reminders'],
    ['/remind list', 'ดูเตือนความจำของคุณ', 'Show your reminders.', '/remind list', 'reminders'],
    ['/remind cancel', 'ยกเลิกเตือนความจำตามหมายเลขจาก /remind list', 'Cancel a reminder by its number from /remind list.', '/remind cancel id:1', 'reminders'],
  ] as const).map(([name, th, en, example, module]): Command => ({
    category: 'admin', name, description: copy(th, en), example, status: 'beta',
    bot: module === 'chambers' && /lock/.test(name) ? ['MANAGE_ROLES'] : module === 'chambers' ? ['MANAGE_CHANNELS'] : [],
    condition: {
      profiles: copy('เปิดได้ที่แดชบอร์ด → Profiles & Facets', 'Turn on in Dashboard → Profiles & Facets.'),
      chambers: copy('เปิดได้ที่แดชบอร์ด → Chambers ต้องเป็นเจ้าของห้อง และต้องใช้ Member Worker เพื่อสร้างห้อง', 'Turn on in Dashboard → Chambers. You must own the Chamber; creating Chambers needs the Member Worker.'),
      reminders: copy('เปิดได้ที่แดชบอร์ด → Scheduled messages & reminders การส่งเตือนต้องใช้ Member Worker', 'Turn on in Dashboard → Scheduled messages & reminders. Delivery needs the Member Worker tick.'),
    }[module],
    cooldown: name === '/chamber name' ? copy('เปลี่ยนชื่อได้ 1 ครั้งทุก 10 นาที', 'One rename every 10 minutes.') : copy('ไม่มีคูลดาวน์เฉพาะคำสั่ง', 'No command-specific cooldown.'),
  })),
]
