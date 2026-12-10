// Prism Premium: what it costs, what it unlocks, and the limits each tier gets. Free servers keep every limit
// they had before Premium existed; Premium only raises them or adds extras.

export const premiumPrice = { monthly: 79, yearly: 790 } as const
export const trialDays = 30

export const limits = {
  free: { liveAlerts: 5, goals: 3, timedRoles: 100 },
  premium: { liveAlerts: 20, goals: 10, timedRoles: 1000 },
} as const
export const limitsFor = (premium: boolean) => premium ? limits.premium : limits.free

export type PremiumStatus = { active: boolean; status: 'none' | 'trial' | 'active' | 'expired'; expiresAt: string | null; trialUsed: boolean }
export const noPremium: PremiumStatus = { active: false, status: 'none', expiresAt: null, trialUsed: false }

export function readPremium(row: { status: string; expiresAt: string | Date } | undefined, now = Date.now()): PremiumStatus {
  if (!row) return noPremium
  const expiresAt = new Date(row.expiresAt)
  const active = expiresAt.getTime() > now
  return { active, status: active ? (row.status === 'active' ? 'active' : 'trial') : 'expired', expiresAt: expiresAt.toISOString(), trialUsed: true }
}

/** Features listed on the Premium page. `live` features work today; the rest are marked as coming soon. */
export const premiumFeatures = [
  { id: 'alerts', icon: 'radio', live: true, th: 'แจ้งเตือนไลฟ์ 20 บัญชีต่อแพลตฟอร์ม', en: '20 live-alert accounts per platform', freeTh: '5 บัญชี', freeEn: '5 accounts' },
  { id: 'goals', icon: 'target', live: true, th: 'เป้าหมายของเซิร์ฟเวอร์พร้อมกัน 10 เป้า', en: '10 server goals at once', freeTh: '3 เป้า', freeEn: '3 goals' },
  { id: 'timed', icon: 'timer', live: true, th: 'ยศชั่วคราว 1,000 ยศ', en: '1,000 timed roles', freeTh: '100 ยศ', freeEn: '100 roles' },
  { id: 'badge', icon: 'gem', live: true, th: 'ป้าย Premium ในแดชบอร์ด', en: 'Premium badge in the dashboard', freeTh: '—', freeEn: '—' },
  { id: 'music', icon: 'music', live: false, th: 'เพลงเปิด 24/7 ไม่ออกจากห้อง', en: '24/7 music that stays in the channel', freeTh: 'ออกเมื่อห้องว่าง', freeEn: 'Leaves when empty' },
  { id: 'cards', icon: 'image', live: false, th: 'ธีมการ์ดเลเวลและต้อนรับแบบพิเศษ', en: 'Exclusive level and welcome card themes', freeTh: '7 ธีม', freeEn: '7 themes' },
  { id: 'reports', icon: 'chart', live: false, th: 'สถิติย้อนหลัง 1 ปี', en: 'One year of analytics history', freeTh: '30 วัน', freeEn: '30 days' },
] as const
