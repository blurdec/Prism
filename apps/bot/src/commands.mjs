import { communityCommands } from '../../web/lib/discord/community-commands.ts'
import { themes } from './themes.mjs'

const subcommand = (name, description, options = []) => ({ type: 1, name, description, options })
const option = (type, name, description, required = true, extra = {}) => ({ type, name, description, required, ...extra })

export const commands = [
  ...Object.values(communityCommands),
  { type: 1, name: 'prism-status', description: 'ตรวจการตอบกลับของ Prism' },
  {
    type: 1, name: 'voice', description: 'ตั้งค่าและควบคุมห้องเสียงส่วนตัว',
    options: [
      subcommand('setup', 'เลือกห้องเสียงที่สมาชิกจะเข้ามาเพื่อสร้างห้องส่วนตัว', [
        option(7, 'lobby', 'ห้องเสียงสำหรับเข้ามาสร้างห้อง', true, { channel_types: [2] }),
        option(7, 'category', 'หมวดสำหรับห้องส่วนตัว (ค่าเริ่มต้นใช้หมวดเดียวกับ lobby)', false, { channel_types: [4] }),
      ]),
      subcommand('off', 'หยุดสร้างห้องเสียงส่วนตัวใหม่'),
      subcommand('rename', 'เปลี่ยนชื่อห้องเสียงของคุณ', [option(3, 'name', 'ชื่อห้องใหม่', true, { max_length: 80 })]),
      subcommand('limit', 'ตั้งจำนวนคนสูงสุดในห้องของคุณ', [option(4, 'people', '0 หมายถึงไม่จำกัด', true, { min_value: 0, max_value: 99 })]),
      subcommand('invite', 'ให้สมาชิกคนหนึ่งเข้าห้องส่วนตัวของคุณได้', [option(6, 'member', 'สมาชิกที่ต้องการเชิญ')]),
    ],
  },
  {
    type: 1, name: 'decorator', description: 'พรีวิวและสร้างโครงสร้างห้อง Discord จากธีม Prism',
    default_member_permissions: '32',
    options: [
      subcommand('preview', 'ดูห้องที่จะใช้ต่อหรือสร้างใหม่ แล้วกดยืนยันเพื่อเริ่ม', [
        option(3, 'theme', 'เลือกธีมเซิร์ฟเวอร์', true, { choices: themes.map(theme => ({ name: theme.labels.th, value: theme.id })) }),
        option(3, 'locale', 'ภาษาของชื่อห้อง (ค่าเริ่มต้นเป็นไทย)', false, {
          choices: [{ name: 'ภาษาไทย', value: 'th' }, { name: 'English', value: 'en' }],
        }),
        option(8, 'staff-role', 'บทบาทที่เข้าห้องทีมดูแลได้ ถ้าธีมมีห้องนี้', false),
      ]),
    ],
  },
]
