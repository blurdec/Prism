import type { Availability } from '@/lib/product'
import type { Localized } from '@/lib/i18n'
import type { Permission } from '@/lib/discord/permissions'
export { bitfield, type Permission } from '@/lib/discord/permissions'

export const categories = [
  { id: 'utility', label: 'ทั่วไป', en: 'Utility' },
  { id: 'music', label: 'เพลง', en: 'Music' },
  { id: 'economy', label: 'เครดิตและเกม', en: 'Economy' },
  { id: 'cards', label: 'การ์ดสะสม', en: 'Cards' },
  { id: 'ticket', label: 'ทิกเก็ต', en: 'Tickets' },
  { id: 'moderation', label: 'ดูแลเซิร์ฟเวอร์', en: 'Moderation' },
  { id: 'voice', label: 'ห้องเสียง', en: 'Voice' },
  { id: 'events', label: 'กิจกรรม', en: 'Events' },
  { id: 'invites', label: 'คำเชิญ', en: 'Invites' },
  { id: 'admin', label: 'ดูแลและแจ้งเตือน', en: 'Admin & Notifications' },
] as const

export type Category = (typeof categories)[number]
export type CategoryId = Category['id']

export const actorBase = ['VIEW_CHANNEL', 'USE_APPLICATION_COMMANDS'] as const satisfies readonly Permission[]
const botText = ['VIEW_CHANNEL', 'SEND_MESSAGES'] as const satisfies readonly Permission[]
export const botEmbed = [...botText, 'EMBED_LINKS'] as const satisfies readonly Permission[]
const botTicket = [...botEmbed, 'MANAGE_CHANNELS', 'MANAGE_ROLES'] as const satisfies readonly Permission[]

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
  setup?: { view: string; guide: string }
} & Rules

const copy = (th: string, en: string): Localized => ({ th, en })

// Moderation commands that exist: registered per server when Cases → Moderation slash commands is on.
function moderation(name: string, description: Localized, example: Localized, rules: Rules): Command {
  const setup = copy('เปิดได้ที่แดชบอร์ด → Cases → Moderation slash commands', 'Turn on in Dashboard → Cases → Moderation slash commands.')
  const condition = rules.condition ? copy(`${rules.condition.th} · ${setup.th}`, `${rules.condition.en} ${setup.en}`) : setup
  return { category: 'moderation', name, description, example, status: 'beta', ...rules, condition, setup: { view: 'cases', guide: '/docs/moderation' } }
}

const ticketStaff = copy('ต้องเป็นทีมดูแลที่มีสิทธิ์เข้าถึงทิกเก็ตนี้', 'You must be a member of the support team with access to this ticket.')
const aboveTarget = copy('ลำดับบทบาทสูงสุดของผู้ใช้และบอทต้องสูงกว่าเป้าหมาย โดยเจ้าของเซิร์ฟเวอร์ได้รับข้อยกเว้นสำหรับลำดับบทบาทของผู้ใช้', 'Your highest role and the bot’s highest role must both outrank the target’s. The server owner is exempt from the user-side role check.')

const connectedVoice = 'Join a voice channel. If Prism is connected, use that same channel.'
const playbackControl = 'You must be the current requester or have Manage Server.'
const queueManagement = 'Requires Manage Server.'
const musicVerbs = [
  ['play', 'เปิดเพลงจากชื่อหรือลิงก์ ตอบเป็นการ์ดพร้อมปกเพลง', 'Play a song by name or link. The reply is a card with the artwork and queue position.', connectedVoice, '<song or link>', 'lofi study'],
  ['queue', 'ดูเพลงและคิวปัจจุบัน', 'View the current track and pending queue.', connectedVoice],
  ['remove', 'นำเพลงออกจากคิว', 'Remove a pending track by its queue position.', 'You can remove your own requests. A server manager can remove any request.', '<position>', '2'],
  ['shuffle', 'สลับเพลงในคิว', 'Shuffle the pending tracks.', queueManagement],
  ['clear', 'ล้างคิวเพลง', 'Clear pending tracks while the current track keeps playing.', queueManagement],
  ['pause', 'พักเพลง', 'Pause the current track.', playbackControl],
  ['resume', 'เล่นเพลงต่อ', 'Resume the current track.', playbackControl],
  ['skip', 'ข้ามเพลง', 'Skip the current track.', playbackControl],
  ['stop', 'หยุดและออกจากห้อง', 'Stop playback and disconnect.', playbackControl],
  ['leave', 'ให้ Prism หยุดเพลงและออกจากห้องเสียง', 'Stop the music and have Prism leave the voice channel.', playbackControl],
  ['join', 'เรียก Prism เข้าห้องเสียงที่คุณอยู่ (ออกเองถ้าไม่มีเพลง 5 นาที)', 'Bring Prism into your voice channel. It leaves after 5 idle minutes.', connectedVoice],
  ['volume', 'ปรับระดับเสียง 0–100', 'Set the playback volume from 0 to 100.', playbackControl, '<0–100>', '65'],
] as const

const musicOption: Record<string, string> = { play: 'query', volume: 'percent' }

export const commands: Command[] = [
  // /music runs through the website and the Music Worker (Dashboard → Music adds it to the server).
  ...musicVerbs.map(([verb, th, en, requirement, usage, example]): Command => ({
    category: 'music', status: 'beta', name: `/${verb}`,
    description: copy(th, en), syntax: usage ? `/${verb} ${musicOption[verb] ?? 'position'}:${usage}` : `/${verb}`,
    example: example ? `/${verb} ${musicOption[verb] ?? 'position'}:${example}` : `/${verb}`,
    bot: verb === 'play' || verb === 'join' ? ['VIEW_CHANNEL', 'CONNECT', 'SPEAK'] : [],
    actor: requirement === queueManagement ? ['MANAGE_GUILD'] : undefined,
    condition: copy('เปิดได้ที่แดชบอร์ด → Music และต้องให้ทีม Prism เปิดระบบเล่นเพลงให้เซิร์ฟเวอร์',
      'Turn on in Dashboard → Music. Music playback must also be enabled for the server by the Prism team.'),
    cooldown: copy('ไม่มีคูลดาวน์เฉพาะคำสั่ง ตอบกลับภายใน ~2 วินาทีเมื่อ Worker ออนไลน์', 'No command-specific cooldown. Replies in about 2 seconds when the worker is online.'),
  })),
  {
    category: 'music', status: 'beta', name: '/setup', example: '/setup',
    description: copy('สร้างห้องเพลงของ Prism พร้อมแผงควบคุม พิมพ์ชื่อเพลงในห้องนั้นเพื่อเล่นได้เลย', 'Create the Prism Music rooms and control panel. Type a song name in that room to play it.'),
    bot: ['VIEW_CHANNEL', 'MANAGE_CHANNELS', 'SEND_MESSAGES', 'MANAGE_MESSAGES', 'EMBED_LINKS', 'READ_MESSAGE_HISTORY'], actor: ['MANAGE_CHANNELS'],
    condition: copy('ขึ้นพร้อมคำสั่งเพลงเมื่อเปิดที่แดชบอร์ด → Music', 'Added with the music commands when Dashboard → Music is on.'),
    cooldown: copy('ไม่มีคูลดาวน์เฉพาะคำสั่ง รันซ้ำได้โดยไม่สร้างห้องซ้ำ', 'No command-specific cooldown. Running it again does not create duplicate rooms.'),
  },
  ...([
    ['join', 'เข้าห้องเสียงและอ่านข้อความในห้องแชทนี้ออกเสียง (ค่าเริ่มต้นเสียงภาษาไทย)', 'Join your voice channel and read this channel aloud (Thai voice by default).', 'voice:<language>', 'voice:th'],
    ['voice', 'เปลี่ยนภาษาเสียงอ่าน', 'Change the reading voice.', 'voice:<language>', 'voice:ja'],
    ['leave', 'หยุดอ่านและออกจากห้องเสียง', 'Stop reading and leave the voice channel.', '', ''],
  ] as const).map(([sub, th, en, usage, example]): Command => ({
    category: 'music', status: 'beta', name: `/tts ${sub}`, description: copy(th, en),
    syntax: usage ? `/tts ${sub} ${usage}` : `/tts ${sub}`, example: example ? `/tts ${sub} ${example}` : `/tts ${sub}`,
    bot: sub === 'join' ? ['VIEW_CHANNEL', 'CONNECT', 'SPEAK'] : [],
    condition: copy('ขึ้นพร้อมคำสั่งเพลงเมื่อเปิดที่แดชบอร์ด → Music ดูวิธีตั้งเสียงภาษาไทยที่ /docs/tts', 'Added with the music commands when Dashboard → Music is on. Thai voice setup: /docs/tts.'),
    cooldown: copy('อ่านทีละข้อความ รอคิวได้ 10 ข้อความ', 'Reads one message at a time, up to 10 waiting.'),
  })),
  ...(['help', 'ping'] as const).map((name): Command => ({
    category: 'admin', name: `/${name}`, example: `/${name}`, status: 'beta', bot: [],
    description: name === 'help' ? copy('ดูรายการคำสั่งบอท', 'Show the Prism command list.') : copy('ตรวจการตอบสนอง', 'Check whether Prism is responding.'),
    condition: copy('ต้องลงทะเบียนคำสั่ง', 'The application must register this slash command.'),
    cooldown: copy('ไม่มีคูลดาวน์เฉพาะคำสั่ง', 'No command-specific cooldown.'),
  })),
  {
    category: 'admin', name: '/status', description: copy('ตรวจการรับ Interaction ของ Prism และเปิดปุ่มทดสอบการตอบกลับกับ Modal', 'Check whether Prism receives interactions and open controls to test replies and modals.'),
    example: '/status', status: 'beta', bot: [],
    condition: copy('ผู้ดูแลแอปต้องลงทะเบียนคำสั่งในเซิร์ฟเวอร์ที่ใช้ทดสอบ', 'The app administrator must register the command in the test server.'),
    cooldown: copy('ตัวจัดการปัจจุบันไม่มีคูลดาวน์ระดับแอป', 'The current handler has no application-level cooldown.'),
  },

  // Shards and cards that exist: registered per server when Dashboard → Shards is on.
  ...([
    ['balance', 'ดูยอด Shards และอันดับของคุณ', 'Check your Shards and rank.', '/balance'],
    ['daily', 'รับ Shards รายวัน (รีเซ็ตเที่ยงคืนเวลาไทย)', 'Collect daily Shards (resets at midnight Bangkok time).', '/daily'],
    ['work', 'ทำงานรับ Shards ตามช่วงรอที่ตั้งไว้', 'Work for Shards after the configured cooldown.', '/work'],
    ['coinflip', 'วางเดิมพัน Shards ทายหัวหรือก้อย', 'Bet Shards on heads or tails.', '/coinflip bet:50 side:heads'],
    ['dice', 'วางเดิมพัน Shards ทายเลขลูกเต๋า ถูกได้ 5 เท่า', 'Bet Shards on a die roll; a correct guess pays five times.', '/dice bet:50 number:4'],
    ['slots', 'หมุนสล็อต 3 ช่อง ได้สามตัวเหมือนกันจ่ายสูงสุด 10 เท่า สองตัวคืนเงินเดิมพัน', 'Spin three reels. Three of a kind pays up to ten times; two of a kind returns your bet.', '/slots bet:50'],
    ['blackjack', 'เล่นแบล็กแจ็กกับเจ้ามือ กดจั่วหรืออยู่ ชนะได้ 2 เท่า แบล็กแจ็กได้ 2.5 เท่า', 'Play blackjack against the dealer with Hit and Stand buttons. A win pays 2×, a natural 2.5×.', '/blackjack bet:50'],
    ['pay', 'โอน Shards ให้สมาชิกคนอื่น', 'Give Shards to another member.', '/pay member:@Ari amount:100'],
    ['leaderboard', 'ดู 10 อันดับ Shards สูงสุดในเซิร์ฟเวอร์', 'See the 10 members with the most Shards.', '/leaderboard'],
    ['history', 'ดูรายการรับจ่าย Shards ล่าสุด 10 รายการของคุณ', 'See your 10 latest Shards transactions.', '/history'],
  ] as const).map(([sub, th, en, example]): Command => ({
    category: 'economy', name: `/${sub}`, description: copy(th, en), example, status: 'beta', bot: [],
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


  ...([
    ['end', 'ปิดรับและสุ่มผู้ชนะหนึ่งครั้ง', 'Close a running giveaway and draw winners once.'],
    ['reroll', 'สุ่มผู้ชนะชุดใหม่จากคนที่ไม่ได้ชนะรอบล่าสุด', 'Draw replacements from entrants who did not win the latest round.'],
  ] as const).map(([sub, th, en]): Command => ({
    category: 'events', name: `/giveaway ${sub}`, description: copy(th, en), example: `/giveaway ${sub} id:42`, status: 'beta',
    actor: ['MANAGE_GUILD'], bot: botEmbed, setup: { view: 'giveaways', guide: '/docs/community-tools' },
    condition: copy('ใช้หมายเลขกิฟอะเวย์จากรายการในแดชบอร์ด', 'Use the giveaway number shown in the dashboard.'),
  })),
  // Everyday commands: global, work in every server with no setup (lib/discord/utility-commands.ts).
  ...([
    ['/avatar', 'ดูรูปโปรไฟล์ของคุณหรือสมาชิกคนอื่นแบบภาพใหญ่', 'Show your or another member’s profile picture full size.', '/avatar user:@Ari'],
    ['/userinfo', 'ดูวันสร้างบัญชี วันเข้าเซิร์ฟเวอร์ และยศของสมาชิก', 'Show when a member made their account, joined, and their roles.', '/userinfo user:@Ari'],
    ['/serverinfo', 'ดูจำนวนสมาชิก คนออนไลน์ บูสต์ ยศ และอีโมจิของเซิร์ฟเวอร์', 'Show the server’s members, online count, boosts, roles and emojis.', '/serverinfo'],
    ['/poll', 'สร้างโพลของ Discord ได้ 2–10 ตัวเลือก ตั้งเวลาปิดได้', 'Start a Discord poll with 2–10 answers and a closing time.', copy('/poll question:กินอะไรดี options:ข้าวมันไก่, ก๋วยเตี๋ยว, พิซซ่า', '/poll question:Lunch? options:rice, noodles, pizza')],
    ['/roll', 'ทอยลูกเต๋า เลือกจำนวนหน้าและจำนวนลูกได้', 'Roll dice; pick the sides and how many.', '/roll sides:20 dice:2'],
    ['/choose', 'ให้ Prism สุ่มเลือกหนึ่งอย่างจากตัวเลือกที่คั่นด้วยจุลภาค', 'Let Prism pick one of your comma-separated options.', copy('/choose options:ดูหนัง, เล่นเกม, นอน', '/choose options:movie, games, sleep')],
  ] as const).map(([name, th, en, example]): Command => ({
    category: 'utility', name, description: copy(th, en), example, status: 'available',
    ...(name === '/poll' ? { bot: [...botEmbed, 'SEND_POLLS'] as Permission[] } : name === '/roll' || name === '/choose' ? {} : { bot: botEmbed }),
    condition: copy('ใช้ได้ทันทีในทุกเซิร์ฟเวอร์ ไม่ต้องตั้งค่า', 'Works in every server right away, no setup.'),
  })),
  ...([
    ['/invites', 'ดูยอดคำเชิญของคุณย้อนหลัง 30 วัน', 'Show your own tracked invites for the last 30 days.'],
    ['/invite leaderboard', 'ดู 20 อันดับคำเชิญย้อนหลัง 30 วัน', 'Show the top 20 tracked inviters over the last 30 days.'],
  ] as const).map(([name, th, en]): Command => ({
    category: 'invites', name, description: copy(th, en), example: name, status: 'beta',
    setup: { view: 'invite-tracking', guide: '/docs/community-tools' },
    condition: copy('เปิดการติดตามคำเชิญในแดชบอร์ด นับเฉพาะการเข้าที่ระบบจับคู่กับลิงก์ได้', 'Enable invite tracking in the dashboard. Only joins matched to a link count.'),
  })),

  // Tickets that exist: /ticket is registered per server while Dashboard → Tickets is on. The panel and transcripts stay in the dashboard.
  ...([
    ['open', 'เปิดห้องช่วยเหลือส่วนตัวกับทีมดูแล (เหมือนกดปุ่มบนแผง)', 'Open a private support channel with the staff team, like the panel button.', null],
    ['claim', 'รับเรื่องทิกเก็ตในห้องนี้ ให้ผู้เปิดรู้ว่าใครช่วยอยู่', 'Claim the ticket in this channel so the member knows who is helping.', ticketStaff],
    ['close', 'ปิดทิกเก็ตในห้องนี้และเก็บประวัติการสนทนา', 'Close the ticket in this channel and keep its transcript.', copy('ผู้เปิดทิกเก็ตหรือทีมดูแล', 'The member who opened it or the staff team.')],
  ] as const).map(([sub, th, en, who]): Command => ({
    category: 'ticket', name: `/ticket ${sub}`, description: copy(th, en), example: `/ticket ${sub}`, status: 'beta', bot: botTicket, setup: { view: 'tickets', guide: '/docs/tickets' },
    condition: who ? copy(`${who.th} · เปิดได้ที่แดชบอร์ด → Tickets`, `${who.en} Turn on in Dashboard → Tickets.`) : copy('เปิดได้ที่แดชบอร์ด → Tickets', 'Turn on in Dashboard → Tickets.'),
  })),

  ...([
    ['transcript', 'เปิดลิงก์ประวัติทิกเก็ตที่ปิดแล้ว', 'Open the saved transcript of a closed ticket.', '/ticket transcript id:42'],
    ['add', 'ให้สมาชิกเข้าถึงทิกเก็ตที่เปิดอยู่', 'Give a member access to this active ticket.', '/ticket add user:@Ari'],
    ['remove', 'ยกเลิกสิทธิ์ที่เพิ่มให้สมาชิกในทิกเก็ต', 'Remove a member’s explicit access to this ticket.', '/ticket remove user:@Ari'],
  ] as const).map(([sub, th, en, example]): Command => ({
    category: 'ticket', name: `/ticket ${sub}`, description: copy(th, en), example, status: 'beta',
    condition: sub === 'transcript'
      ? copy('ต้องมีสิทธิ์อ่านประวัติและลงชื่อเข้าเว็บด้วย Discord บัญชีเดียวกัน', 'Requires transcript access and the same signed-in Discord account.')
      : ticketStaff,
    bot: sub === 'transcript' ? [] : ['VIEW_CHANNEL', 'MANAGE_ROLES'],
    setup: { view: sub === 'transcript' ? 'ticket-history' : 'tickets', guide: '/docs/tickets' },
  })),

  moderation('/case view', copy('เปิดเคสจากหมายเลขในประวัติของเซิร์ฟเวอร์', 'View a case by its number in this server.'), copy('/case view id:42', '/case view id:42'), { actor: ['MODERATE_MEMBERS'], bot: [] }),
  moderation('/case list', copy('ดูเคสล่าสุด กรองตามสมาชิกและประเภทได้', 'List recent cases, optionally filtered by member and action.'), copy('/case list member:@Ari page:1', '/case list member:@Ari page:1'), { actor: ['MODERATE_MEMBERS'], bot: [] }),
  moderation('/untimeout', copy('ยกเลิก timeout และบันทึกเหตุผลเป็นเคส', 'Remove a timeout and record the reason in a case.'), copy('/untimeout member:@Ari reason:ตรวจสอบแล้ว', '/untimeout member:@Ari reason:Reviewed'), {
    actor: ['MODERATE_MEMBERS'], bot: ['MODERATE_MEMBERS'], condition: aboveTarget,
  }),
  moderation('/unban', copy('ปลดแบนจาก Discord User ID และบันทึกเหตุผลเป็นเคส', 'Unban a Discord user by ID and record the reason in a case.'), copy('/unban user:123456789012345678 reason:อุทธรณ์ผ่าน', '/unban user:123456789012345678 reason:Appeal accepted'), {
    actor: ['BAN_MEMBERS'], bot: ['BAN_MEMBERS'],
  }),

  moderation('/purge', copy('ลบข้อความล่าสุดได้ถึง 100 ข้อความ เลือกเฉพาะสมาชิกหรือเฉพาะบอทได้ ข้ามข้อความที่ปักหมุด', 'Delete up to 100 recent messages, optionally only from one member or from bots. Pinned messages are kept.'), copy('/purge amount:20 bots:true', '/purge amount:20 bots:true'), {
    actor: ['MANAGE_MESSAGES'], bot: ['VIEW_CHANNEL', 'READ_MESSAGE_HISTORY', 'MANAGE_MESSAGES'],
    condition: copy('Discord ลบแบบกลุ่มได้เฉพาะข้อความที่อายุน้อยกว่า 14 วัน', 'Discord bulk-deletes only messages under 14 days old.'),
  }),
  moderation('/warn', copy('บันทึกคำเตือนพร้อมเหตุผลในประวัติเคส และส่ง DM แจ้งสมาชิก (ปิดได้ด้วย dm:false)', 'Record a warning with its reason in the case history and DM the member (dm:false skips the DM).'), copy('/warn member:@Ari reason:ส่งข้อความซ้ำ', '/warn member:@Ari reason:Repeated messages'), {
    actor: ['MODERATE_MEMBERS'], bot: [], condition: copy('ผู้ใช้ต้องมียศสูงกว่าเป้าหมาย ถ้าเปิด Cases → Automatic punishment คำเตือนที่ครบจำนวนจะลงโทษอัตโนมัติด้วยสิทธิ์ของผู้เตือน', 'Your highest role must outrank the member. With Cases → Automatic punishment on, the warning that reaches the count applies the punishment with your permissions.'),
  }),
  moderation('/warns', copy('ดูคำเตือนล่าสุด 10 รายการและจำนวนทั้งหมดของสมาชิก', 'See a member’s 10 most recent warnings and their total.'), copy('/warns member:@Ari', '/warns member:@Ari'), {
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
    ['/voice name', 'เปลี่ยนชื่อห้องเสียงส่วนตัวของคุณ (1 ครั้งทุก 10 นาที)', 'Rename your private voice Chamber (once every 10 minutes).', '/voice name name:Study room', 'chambers'],
    ['/voice limit', 'ตั้งจำนวนคนที่เข้าห้องได้ (0 = ไม่จำกัด)', 'Set how many members can join (0 for no limit).', '/voice limit members:5', 'chambers'],
    ['/voice lock', 'ล็อกห้อง คนใหม่เข้าไม่ได้', 'Lock your Chamber so nobody new can join.', '/voice lock', 'chambers'],
    ['/voice unlock', 'ปลดล็อกห้องให้เข้าได้อีกครั้ง', 'Let members join your Chamber again.', '/voice unlock', 'chambers'],
    ['/voice claim', 'รับเป็นเจ้าของห้องที่คุณอยู่เมื่อเจ้าของเดิมออกไปแล้ว', 'Claim your current Chamber when the owner is absent.', '/voice claim', 'chambers'],
    ['/voice transfer', 'โอนห้องให้สมาชิกอีกคนที่อยู่ในห้องเดียวกัน', 'Transfer ownership to another member in the same Chamber.', '/voice transfer member:@Ari', 'chambers'],
    ['/voice hide', 'ซ่อนห้องจากสมาชิกทั่วไป', 'Hide the Chamber from members without explicit access.', '/voice hide', 'chambers'],
    ['/voice show', 'คืนการมองเห็นห้องตามสิทธิ์เดิม', 'Restore the Chamber’s visibility rules.', '/voice show', 'chambers'],
    ['/remind set', 'ตั้งเตือนความจำในห้องนี้ (1 นาทีถึง 30 วัน)', 'Set a reminder in this channel (1 minute to 30 days).', '/remind set minutes:30 text:Stand-up', 'reminders'],
    ['/remind list', 'ดูเตือนความจำของคุณ', 'Show your reminders.', '/remind list', 'reminders'],
    ['/remind cancel', 'ยกเลิกเตือนความจำตามหมายเลขจาก /remind list', 'Cancel a reminder by its number from /remind list.', '/remind cancel id:1', 'reminders'],
    ['/spectrum', 'ดูสเปกตรัมกิจกรรม 30 วันและสี Prism ของคุณหรือของสมาชิกคนอื่น', 'Show your (or a member’s) 30-day activity spectrum and Prism colour.', '/spectrum member:@Ari', 'spectrum'],
    ['/stats', 'ดูข้อความ ชั่วโมงในห้องเสียง (1, 7, 30 วัน) และอันดับในเซิร์ฟเวอร์', 'Show messages, voice hours (1, 7, 30 days) and server ranks.', '/stats member:@Ari', 'spectrum'],
    ['/goal', 'ดูเป้าหมายร่วมของเซิร์ฟเวอร์และความคืบหน้า', 'Show the server’s shared goals and progress.', '/goal', 'spectrum'],
    ['/focus start', 'เริ่มจับเวลาโฟกัสในห้องเสียง Prism พูดบอกตอนเริ่มและพัก', 'Start a focus timer in your voice channel. Prism announces focus and breaks aloud.', '/focus start minutes:25 break:5 rounds:4', 'focus'],
    ['/focus stop', 'หยุดจับเวลาโฟกัส', 'Stop the focus timer.', '/focus stop', 'focus'],
    ['/focus stats', 'เวลาโฟกัสของคุณและ 10 อันดับสัปดาห์นี้', 'Your focus time and this week’s top 10.', '/focus stats', 'focus'],
    ['/partner', 'บันทึกเซิร์ฟเวอร์พาร์ทเนอร์ใหม่ Prism โพสต์ข้อความขอบคุณพร้อมยอดสัปดาห์นี้และยอดรวมของคุณ (ทีมงาน)', 'Log a new partner server. Prism posts a thank-you with your count this week and in total (staff).', '/partner server:Sweet Bunny Shop contact:@Mint', 'partners'],
    ['/birthday set', 'บันทึกวันเกิด (วันและเดือน) Prism อวยพรตอนเที่ยงคืนเวลาไทย', 'Save your birthday (day and month). Prism greets you at midnight Bangkok time.', '/birthday set day:14 month:2', 'birthdays'],
    ['/birthday list', 'ดูวันเกิดที่กำลังจะมาถึงในเซิร์ฟเวอร์', 'Show the next birthdays in this server.', '/birthday list', 'birthdays'],
    ['/birthday remove', 'ลบวันเกิดของคุณ', 'Remove your saved birthday.', '/birthday remove', 'birthdays'],
    ['/temprole add', 'ให้ยศที่หมดอายุเอง เช่น VIP 30 วัน (ทีมงาน)', 'Give a role that ends by itself, such as VIP for 30 days (staff).', '/temprole add member:@Ari role:@VIP days:30', 'timedRoles'],
    ['/temprole remove', 'เอายศชั่วคราวออกก่อนหมดเวลา (ทีมงาน)', 'Take a timed role back early (staff).', '/temprole remove member:@Ari role:@VIP', 'timedRoles'],
    ['/temprole list', 'ดูยศชั่วคราวที่กำลังทำงาน (ทีมงาน)', 'Show running timed roles (staff).', '/temprole list', 'timedRoles'],
  ] as const).map(([name, th, en, example, module]): Command => ({
    category: module === 'chambers' ? 'voice' : 'admin', name, description: copy(th, en), example, status: 'beta',
    ...(module === 'chambers' && { setup: { view: 'chambers', guide: '/docs/community-tools' } }),
    bot: module === 'timedRoles' || (module === 'chambers' && /lock|hide|show|claim|transfer/.test(name)) ? ['MANAGE_ROLES'] : module === 'chambers' ? ['MANAGE_CHANNELS'] : name === '/focus start' ? ['VIEW_CHANNEL', 'CONNECT', 'SPEAK'] : [],
    condition: {
      profiles: copy('เปิดได้ที่แดชบอร์ด → Profiles & Facets', 'Turn on in Dashboard → Profiles & Facets.'),
      chambers: name === '/voice claim' ? copy('เข้าห้องนั้นก่อน และเจ้าของเดิมต้องออกจากห้องแล้ว', 'Join the Chamber first. Its current owner must be absent.')
        : copy('ใช้โดยเจ้าของห้อง เปิด Chambers และเชื่อม Member Worker เพื่อสร้างห้อง', 'Chamber owner only. Turn on Chambers and connect the Member Worker to create rooms.'),
      reminders: copy('เปิดได้ที่แดชบอร์ด → Scheduled messages & reminders ส่งเตือนภายในไม่กี่นาทีหลังถึงเวลา', 'Turn on in Dashboard → Scheduled messages & reminders. Reminders arrive within a few minutes of the time set.'),
      spectrum: copy('ขึ้นเมื่อเปิด Light, Shards หรือ Music ตั้งเป้าหมายและยศสีได้ที่แดชบอร์ด → สเปกตรัมและเป้าหมาย ดูวิธีที่ /docs/spectrum-goals', 'Added when Light, Shards or Music is on. Set goals and colour roles in Dashboard → Spectrum & goals. Guide: /docs/spectrum-goals.'),
      partners: copy('เปิดได้ที่แดชบอร์ด → พาร์ทเนอร์ ใช้ได้เฉพาะยศทีมงานที่ตั้งไว้หรือผู้มีสิทธิ์ Manage Server', 'Turn on in Dashboard → Partners. Only the chosen staff role or members with Manage Server can use it.'),
      birthdays: copy('เปิดได้ที่แดชบอร์ด → วันเกิดและยศชั่วคราว', 'Turn on in Dashboard → Birthdays & timed roles.'),
      timedRoles: copy('เปิดได้ที่แดชบอร์ด → วันเกิดและยศชั่วคราว ใช้ได้เฉพาะคนที่มีสิทธิ์ Manage Roles และยศสูงกว่ายศที่ให้', 'Turn on in Dashboard → Birthdays & timed roles. Needs Manage Roles and a role above the one given.'),
      focus: copy('ขึ้นพร้อมคำสั่งเพลง ต้องใช้ Music Worker และ Lavalink ดูวิธีที่ /docs/focus', 'Added with the music commands. Needs the Music Worker and Lavalink. Guide: /docs/focus.'),
    }[module],
    cooldown: name === '/voice name' ? copy('เปลี่ยนชื่อได้ 1 ครั้งทุก 10 นาที', 'One rename every 10 minutes.') : copy('ไม่มีคูลดาวน์เฉพาะคำสั่ง', 'No command-specific cooldown.'),
  })),
]
