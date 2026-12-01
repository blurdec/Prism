import type { Permission } from '@/lib/discord/permissions'
import { communityCommands } from '@/lib/discord/community-commands'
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
  condition?: string
  cooldown?: string
}

export type Command = {
  category: CategoryId
  name: string
  description: string
  example: string
  status: PlannedStatus | 'handled'
} & Rules

function planned(
  category: CategoryId,
  name: string,
  description: string,
  example: string,
  status: PlannedStatus,
  rules: Rules = {},
): Command {
  return { category, name, description, example, status, ...rules }
}

const sameVoice = 'ผู้ใช้ต้องอยู่ในห้องเสียงเดียวกับบอท'
const dj = `${sameVoice} และมีบทบาท DJ หากเซิร์ฟเวอร์กำหนดไว้`
const credits = 'ใช้เครดิตเสมือน Prism'
const ticketStaff = 'ต้องเป็นทีมดูแลที่มีสิทธิ์เข้าถึงทิกเก็ตนี้'
const aboveTarget = 'ลำดับบทบาทสูงสุดของผู้ใช้และบอทต้องสูงกว่าเป้าหมาย โดยเจ้าของเซิร์ฟเวอร์ได้รับข้อยกเว้นสำหรับลำดับบทบาทของผู้ใช้'

export const commands: Command[] = [
  {
    category: 'admin', name: `/${communityCommands.help.name}`, description: communityCommands.help.description,
    example: `/${communityCommands.help.name}`, status: 'handled', bot: [],
    condition: 'ต้องลงทะเบียนคำสั่งในเซิร์ฟเวอร์ก่อนใช้งาน',
  },
  {
    category: 'cards', name: `/${communityCommands.gacha.name}`, description: communityCommands.gacha.description,
    example: `/${communityCommands.gacha.name}`, status: 'handled', bot: [],
    condition: 'ต้องลงทะเบียนคำสั่งในเซิร์ฟเวอร์ ผลสุ่มแสดงเฉพาะผู้ใช้และไม่บันทึกลงคลัง',
  },
  {
    category: 'admin', name: '/prism-status', description: 'ตรวจการรับ Interaction ของ Prism และเปิดปุ่มทดสอบการตอบกลับกับ Modal',
    example: '/prism-status', status: 'handled', bot: [],
    condition: 'ผู้ดูแลแอปต้องลงทะเบียนคำสั่งในเซิร์ฟเวอร์ที่ใช้ทดสอบ',
    cooldown: 'ตัวจัดการปัจจุบันไม่มีคูลดาวน์ระดับแอป',
  },

  planned('music', '/join', 'ให้ Prism เข้าห้องเสียงที่คุณอยู่', '/join', 'proposal', { bot: botAudio, condition: 'ผู้ใช้ต้องเข้าห้องเสียงก่อน' }),
  planned('music', '/play', 'ค้นหาเพลงหรือเพิ่มเพลงจากแหล่งที่ได้รับอนุญาตลงในคิว', '/play query:lofi study beats', 'proposal', { bot: botAudio, condition: 'ผู้ใช้ต้องเข้าห้องเสียงก่อน และอยู่ห้องเดียวกับบอทเมื่อบอทเชื่อมต่ออยู่' }),
  planned('music', '/pause', 'หยุดเพลงปัจจุบันชั่วคราวโดยเก็บตำแหน่งเดิมไว้', '/pause', 'proposal', { condition: dj }),
  planned('music', '/resume', 'เล่นเพลงต่อจากตำแหน่งที่หยุดไว้', '/resume', 'proposal', { bot: botAudio, condition: dj }),
  planned('music', '/skip', 'ข้ามเพลงปัจจุบันแล้วเล่นเพลงถัดไปในคิว', '/skip', 'proposal', { bot: botAudio, condition: dj }),
  planned('music', '/queue', 'ดูเพลงที่กำลังเล่นและลำดับเพลงที่รออยู่', '/queue', 'proposal', { condition: 'ใช้ดูคิวได้โดยไม่ต้องมีบทบาท DJ' }),
  planned('music', '/clearqueue', 'นำเพลงที่รอเล่นทั้งหมดออกจากคิว', '/clearqueue', 'proposal', { condition: dj }),
  planned('music', '/volume', 'ปรับระดับเสียงที่บอทส่งเข้าห้องเสียง', '/volume percent:65', 'proposal', { bot: botAudio, condition: dj }),
  planned('music', '/leave', 'ให้ Prism ออกจากห้องเสียง', '/leave', 'proposal', { condition: dj }),

  planned('economy', '/balance', 'ดูยอดเครดิต Prism ของคุณ', '/balance', 'spec'),
  planned('economy', '/daily', 'รับเครดิต Prism รายวัน', '/daily', 'spec', { cooldown: 'รับได้วันละครั้ง รอบรีเซ็ตอยู่ระหว่างกำหนด' }),
  planned('economy', '/work', 'ทำกิจกรรมเพื่อรับเครดิต Prism', '/work', 'spec', { cooldown: 'ระยะเวลารอก่อนทำงานซ้ำอยู่ระหว่างกำหนด' }),
  planned('economy', '/pay', 'โอนเครดิต Prism ให้สมาชิกคนอื่นในเซิร์ฟเวอร์', '/pay member:@Ari amount:100', 'spec', { condition: 'ต้องมียอดเครดิตเพียงพอ' }),
  planned('economy', '/leaderboard', 'ดูอันดับยอดเครดิต Prism ของสมาชิก', '/leaderboard', 'spec', { bot: botEmbed }),
  planned('economy', '/history', 'ดูรายการรับ จ่าย และโอนเครดิตของคุณ', '/history', 'spec'),
  planned('economy', '/slots', 'หมุนสล็อตและดูผลของรอบ', '/slots amount:25', 'proposal', { condition: credits, cooldown: 'คูลดาวน์ต่อรอบอยู่ระหว่างกำหนด' }),
  planned('economy', '/coinflip', 'เลือกด้านของเหรียญแล้วดูผลการทาย', '/coinflip side:heads amount:25', 'proposal', { condition: credits, cooldown: 'คูลดาวน์ต่อรอบอยู่ระหว่างกำหนด' }),
  planned('economy', '/blackjack', 'เริ่มรอบแบล็กแจ็กเพื่อเลือกจั่วหรืออยู่', '/blackjack amount:25', 'proposal', { condition: credits, cooldown: 'คูลดาวน์ต่อรอบอยู่ระหว่างกำหนด' }),

  planned('cards', '/gacha', 'ใช้เครดิต Prism เพื่อสุ่มการ์ดสะสม ดูอัตราออกได้ในคลังการ์ด', '/gacha', 'spec', { condition: 'ต้องมียอดเครดิตเพียงพอ' }),
  planned('cards', '/inventory', 'ดูคลังการ์ดของคุณ รวมทั้งการ์ดที่มีซ้ำ', '/inventory rarity:epic', 'spec'),

  {
    category: 'decorator', name: '/decorator preview', description: 'เลือกหนึ่งในสี่ธีม พรีวิวห้องและกดยืนยันเพื่อสร้างเฉพาะห้องที่ขาด',
    example: '/decorator preview theme:cozy-cafe locale:th', status: 'handled',
    actor: ['MANAGE_GUILD'], bot: ['VIEW_CHANNEL', 'MANAGE_CHANNELS'],
    condition: 'ใช้ในเซิร์ฟเวอร์ที่รัน Prism Gateway หากเลือกสร้างห้องทีมดูแลต้องระบุบทบาทและให้บอทมี Manage Roles',
  },
  {
    category: 'decorator', name: '/voice setup', description: 'เลือกห้องเสียงที่สมาชิกจะเข้ามาเพื่อสร้างห้องส่วนตัวอัตโนมัติ',
    example: '/voice setup lobby:สร้างห้อง', status: 'handled',
    actor: ['MANAGE_GUILD'], bot: ['VIEW_CHANNEL', 'CONNECT', 'SPEAK', 'MOVE_MEMBERS', 'MANAGE_CHANNELS', 'MANAGE_ROLES'],
    condition: 'ใช้ในเซิร์ฟเวอร์ที่รัน Prism Gateway',
  },
  {
    category: 'decorator', name: '/voice off', description: 'ปิดการสร้างห้องส่วนตัวใหม่',
    example: '/voice off', status: 'handled', actor: ['MANAGE_GUILD'], bot: [],
  },
  {
    category: 'decorator', name: '/voice invite', description: 'ให้สิทธิ์เพื่อนเข้าห้องเสียงส่วนตัว',
    example: '/voice invite member:@Ari', status: 'handled', bot: ['MANAGE_ROLES'],
    condition: 'ผู้เรียกต้องเป็นเจ้าของและอยู่ในห้องส่วนตัว',
  },
  {
    category: 'decorator', name: '/voice rename', description: 'เปลี่ยนชื่อห้องเสียงส่วนตัว',
    example: '/voice rename name:ห้องของ Ari', status: 'handled', bot: ['MANAGE_CHANNELS'],
    condition: 'ผู้เรียกต้องเป็นเจ้าของและอยู่ในห้องส่วนตัว',
  },
  {
    category: 'decorator', name: '/voice limit', description: 'กำหนดจำนวนคนสูงสุดในห้องเสียงส่วนตัว ใช้ 0 เพื่อไม่จำกัด',
    example: '/voice limit people:4', status: 'handled', bot: ['MANAGE_CHANNELS'],
    condition: 'ผู้เรียกต้องเป็นเจ้าของและอยู่ในห้องส่วนตัว',
  },

  planned('ticket', '/ticket panel', 'เผยแพร่แผงเปิดทิกเก็ตพร้อมปุ่มเลือกหัวข้อ', '/ticket panel channel:#support', 'proposal', {
    actor: ['MANAGE_GUILD'], bot: botEmbed, condition: 'บอทต้องส่งข้อความและ Embed ได้ในห้องที่จะวางแผง',
  }),
  planned('ticket', '/ticket open', 'เลือกหัวข้อเพื่อเปิดห้องช่วยเหลือส่วนตัว', '/ticket open topic:technical', 'proposal', {
    bot: botTicket, condition: 'ขั้นตอนหลักเริ่มจากปุ่มบนแผง และใช้สิทธิ์เฉพาะผู้เปิดกับทีมดูแล',
  }),
  planned('ticket', '/ticket claim', 'รับเรื่องเพื่อให้ผู้เปิดทิกเก็ตรู้ว่าใครกำลังช่วยเหลือ', '/ticket claim', 'proposal', {
    bot: botText, condition: ticketStaff,
  }),
  planned('ticket', '/ticket close', 'ปิดทิกเก็ตและเก็บประวัติการสนทนาสำหรับผู้มีสิทธิ์', '/ticket close reason:แก้ไขแล้ว', 'proposal', {
    bot: [...botTicket, 'READ_MESSAGE_HISTORY'], condition: ticketStaff,
  }),
  planned('ticket', '/ticket transcript', 'ขอเปิดประวัติของทิกเก็ตที่คุณมีสิทธิ์เข้าถึง', '/ticket transcript ticket:example-ticket', 'proposal', {
    condition: 'ส่งลิงก์ประวัติที่เก็บไว้ให้เฉพาะผู้เปิดทิกเก็ตและทีมดูแลที่มีสิทธิ์',
  }),

  planned('admin', '/clear', 'ลบข้อความได้ถึง 100 ข้อความต่อครั้ง พร้อมตัวกรองสมาชิกหรือข้อความบอท', '/clear amount:20 filter:bots', 'spec', {
    actor: ['MANAGE_MESSAGES'], bot: ['VIEW_CHANNEL', 'READ_MESSAGE_HISTORY', 'MANAGE_MESSAGES'],
    condition: 'Discord อนุญาตให้ลบแบบกลุ่มเฉพาะข้อความที่อายุน้อยกว่า 14 วัน',
  }),
  planned('admin', '/warn', 'บันทึกคำเตือนพร้อมเหตุผลในประวัติสมาชิก', '/warn member:@Ari reason:ส่งข้อความซ้ำ', 'spec', {
    actor: ['MODERATE_MEMBERS'], condition: 'เสนอให้ใช้สิทธิ์ Moderate Members สำหรับการบันทึกคำเตือนของ Prism',
  }),
  planned('admin', '/warnings', 'เปิดดูประวัติคำเตือนของสมาชิก', '/warnings member:@Ari', 'spec', {
    actor: ['MODERATE_MEMBERS'], condition: 'เสนอให้ใช้สิทธิ์ Moderate Members สำหรับการอ่านประวัติคำเตือน',
  }),
  planned('admin', '/timeout', 'จำกัดการส่งข้อความและการเข้าร่วมห้องเสียงของสมาชิกชั่วคราว', '/timeout member:@Ari duration:10m reason:ส่งข้อความซ้ำ', 'spec', {
    actor: ['MODERATE_MEMBERS'], bot: ['MODERATE_MEMBERS'], condition: `${aboveTarget} และยกเว้นเจ้าของเซิร์ฟเวอร์หรือสมาชิกที่มี Administrator จากการถูก timeout`,
  }),
  planned('admin', '/kick', 'นำสมาชิกออกจากเซิร์ฟเวอร์ สมาชิกกลับมาได้ด้วยคำเชิญ', '/kick member:@Ari reason:ละเมิดกฎเซิร์ฟเวอร์', 'spec', {
    actor: ['KICK_MEMBERS'], bot: ['KICK_MEMBERS'], condition: aboveTarget,
  }),
  planned('admin', '/ban', 'แบนสมาชิกเพื่อป้องกันการกลับเข้าเซิร์ฟเวอร์', '/ban member:@Ari reason:ละเมิดกฎซ้ำ', 'spec', {
    actor: ['BAN_MEMBERS'], bot: ['BAN_MEMBERS'], condition: aboveTarget,
  }),
  planned('admin', '/rank', 'ดูเลเวลและแถบความคืบหน้า XP ของสมาชิก', '/rank member:@Ari', 'spec', {
    cooldown: 'Chat XP มีช่วงรอสะสมตามการตั้งค่า เช่น 1 นาทีต่อครั้ง ส่วนคูลดาวน์ของคำสั่งอยู่ระหว่างกำหนด',
  }),
  planned('admin', '/levels', 'ดูอันดับเลเวลประจำเซิร์ฟเวอร์', '/levels', 'spec', { bot: botEmbed }),
]
