import 'server-only'

import { Mail, MessageCircle } from 'lucide-react'

const emailPattern = /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

function readContactEmail() {
  const email = process.env.NEON_PRIVACY_CONTACT_EMAIL?.trim()
  if (!email || email.length > 254 || !emailPattern.test(email)) return null
  return email
}

function readSupportInvite() {
  const invite = process.env.NEON_SUPPORT_DISCORD_URL?.trim()
  if (!invite) return null

  try {
    const url = new URL(invite)
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) return null

    const validPath = (url.hostname === 'discord.gg' && /^\/[a-z\d_-]+\/?$/i.test(url.pathname))
      || (url.hostname === 'discord.com' && /^\/invite\/[a-z\d_-]+\/?$/i.test(url.pathname))
    return validPath ? url.href : null
  } catch {
    return null
  }
}

export function PrivacyContact() {
  const email = readContactEmail()
  const supportInvite = readSupportInvite()

  return (
    <section id="data-requests" aria-labelledby="data-requests-title" className="panel scroll-mt-24">
      <h2 id="data-requests-title" className="text-xl font-semibold sm:text-2xl">ขอเข้าถึง แก้ไข หรือลบข้อมูล</h2>
      <ol className="muted mt-3 list-decimal space-y-2 pl-6 leading-relaxed">
        <li>ติดต่อทีม Prism ผ่านช่องทางรับคำขอที่เผยแพร่ หากใช้ Discord ให้ติดต่อแบบส่วนตัว</li>
        <li>ระบุประเภทคำขอ เช่น ขอให้ลบข้อมูลจากฐานข้อมูลของ Prism พร้อมระบุข้อมูลที่เกี่ยวข้องและรหัสผู้ใช้ Discord (User ID) หากเป็นข้อมูลของเซิร์ฟเวอร์หรือทิกเก็ต ให้ระบุรหัสเซิร์ฟเวอร์ (Guild ID) หรือหมายเลขทิกเก็ตด้วย</li>
        <li>ยืนยันตัวตนหากทีมดูแลร้องขอ เพื่อให้ทีมตรวจสอบความเป็นเจ้าของและระบุข้อมูลตามคำขอได้</li>
      </ol>
      <p className="muted mt-3 leading-relaxed">โปรดงดแนบรหัสผ่าน โทเค็น หรือสำเนาข้อความทิกเก็ตในคำขอ</p>
      {email || supportInvite ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {email && (
            <a href={`mailto:${email}?subject=${encodeURIComponent('คำขอเกี่ยวกับข้อมูลส่วนบุคคล Prism')}`} className="button button-primary">
              <Mail size={16} aria-hidden="true" /> ส่งอีเมลถึงทีม Prism
            </a>
          )}
          {supportInvite && (
            <a href={supportInvite} className="button">
              <MessageCircle size={16} aria-hidden="true" /> เข้าร่วม Discord สำหรับติดต่อทีมดูแล
            </a>
          )}
        </div>
      ) : (
        <p className="muted mt-3 leading-relaxed">
          Prism ยังไม่ได้เผยแพร่ช่องทางรับคำขอลบข้อมูลจากฐานข้อมูลของโครงการ สำหรับคำขอลบหรือแก้ไขข้อมูลทิกเก็ตเฉพาะเซิร์ฟเวอร์
          โปรดติดต่อผู้ดูแลเซิร์ฟเวอร์ที่เปิดทิกเก็ตผ่านช่องทางส่วนตัว โดยแจ้งหมายเลขทิกเก็ตเพื่อให้ผู้ดูแลตรวจสอบ
        </p>
      )}
      <p className="muted mt-3 leading-relaxed">
        ผู้ใช้สามารถออกจากระบบผ่านแดชบอร์ด หรือถอนสิทธิ์ของ Prism ในเมนู Authorized Apps ของ Discord
        สำหรับการลบข้อความต้นฉบับใน Discord ให้ดำเนินการผ่าน Discord หรือติดต่อผู้ดูแลเซิร์ฟเวอร์
      </p>
    </section>
  )
}
