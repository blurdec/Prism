// Built-in looks for the level-up message. Shared by the dashboard, the Discord card and the picture renderer.

export const levelThemes = [
  { id: 'prism', name: 'ปริซึม · Prism', color: '#a5a1ff', from: '#0b0b14', to: '#1e1b4b', bar: 'linear-gradient(90deg, #fb7185, #fbbf24, #34d399, #38bdf8, #a78bfa)' },
  { id: 'aurora', name: 'ออโรรา · Aurora', color: '#34d399', from: '#03140f', to: '#0f3b46', bar: 'linear-gradient(90deg, #34d399, #22d3ee)' },
  { id: 'sakura', name: 'ซากุระ · Sakura', color: '#f9a8d4', from: '#1f0a17', to: '#4a1d3a', bar: 'linear-gradient(90deg, #fbcfe8, #f472b6)' },
  { id: 'sunset', name: 'พระอาทิตย์ตก · Sunset', color: '#fb923c', from: '#1f0906', to: '#4a1d0f', bar: 'linear-gradient(90deg, #facc15, #fb923c, #f43f5e)' },
  { id: 'ocean', name: 'ทะเล · Ocean', color: '#38bdf8', from: '#051221', to: '#0c2f4f', bar: 'linear-gradient(90deg, #22d3ee, #3b82f6)' },
  { id: 'gold', name: 'ทองคำ · Gold', color: '#facc15', from: '#140f03', to: '#3a2a07', bar: 'linear-gradient(90deg, #fde68a, #f59e0b)' },
  { id: 'mono', name: 'ขาวดำ · Mono', color: '#e4e4e7', from: '#09090b', to: '#27272a', bar: 'linear-gradient(90deg, #a1a1aa, #fafafa)' },
] as const

export type LevelThemeId = typeof levelThemes[number]['id']
export const levelThemeIds = levelThemes.map(theme => theme.id) as LevelThemeId[]
export const levelTheme = (id: string) => levelThemes.find(theme => theme.id === id) ?? levelThemes[0]

/** Ready-made wording an admin can pick and then edit. */
export const levelMessagePresets = [
  { name: 'ส่องแสง', title: '✨ เลเวลอัป!', message: '{member} ขึ้นเป็น **เลเวล {level}** แล้ว ส่องแสงต่อไปนะ' },
  { name: 'ยินดีด้วย', title: '🎉 ยินดีด้วย!', message: 'เก่งมาก {member}! ตอนนี้อยู่ **เลเวล {level}** แล้ว' },
  { name: 'เกมเมอร์', title: '⚔️ LEVEL UP', message: '{member} เก็บ EXP ครบ อัปเป็น **Lv.{level}** แล้ว!' },
  { name: 'น่ารัก', title: '🌸 โตขึ้นอีกนิดแล้ว', message: '{member} เลเวล **{level}** แล้วน้า ขอบคุณที่อยู่กับ {server} 💕' },
  { name: 'English', title: '✨ Level up!', message: '{member} just reached **level {level}**. Keep shining!' },
] as const
