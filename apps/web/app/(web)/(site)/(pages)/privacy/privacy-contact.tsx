import 'server-only'

import { Mail } from 'lucide-react'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'
import { readSupportInvite } from '@/lib/discord/support-invite'
import type { Locale } from '@/lib/i18n'

const emailPattern = /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

function readContactEmail() {
  const email = process.env.PRISM_PRIVACY_CONTACT_EMAIL?.trim() || process.env.NEON_PRIVACY_CONTACT_EMAIL?.trim()
  if (!email || email.length > 254 || !emailPattern.test(email)) return null
  return email
}

const copy = {
  th: {
    heading: 'ขอเข้าถึง แก้ไข หรือลบข้อมูล',
    steps: [
      'ติดต่อทีม Prism ผ่านช่องทางรับคำขอที่เผยแพร่ หากใช้ Discord ให้ติดต่อแบบส่วนตัว',
      'ระบุประเภทคำขอ เช่น ขอให้ลบข้อมูลจากฐานข้อมูลของ Prism พร้อมระบุข้อมูลที่เกี่ยวข้องและรหัสผู้ใช้ Discord (User ID) หากเป็นข้อมูลของเซิร์ฟเวอร์หรือทิกเก็ต ให้ระบุรหัสเซิร์ฟเวอร์ (Guild ID) หรือหมายเลขทิกเก็ตด้วย',
      'ยืนยันตัวตนหากทีมดูแลร้องขอ เพื่อให้ทีมตรวจสอบความเป็นเจ้าของและระบุข้อมูลตามคำขอได้',
    ],
    omit: 'โปรดงดแนบรหัสผ่าน โทเค็น หรือสำเนาข้อความทิกเก็ตในคำขอ',
    subject: 'คำขอเกี่ยวกับข้อมูลส่วนบุคคล Prism',
    email: 'ส่งอีเมลถึงทีม Prism',
    support: 'เข้าร่วม Discord เพื่อติดต่อทีมดูแล',
    missing: 'Prism ยังไม่ได้เผยแพร่ช่องทางรับคำขอลบข้อมูลจากฐานข้อมูลของโครงการ สำหรับคำขอลบหรือแก้ไขข้อมูลทิกเก็ตเฉพาะเซิร์ฟเวอร์ โปรดติดต่อผู้ดูแลเซิร์ฟเวอร์ที่เปิดทิกเก็ตผ่านช่องทางส่วนตัว โดยแจ้งหมายเลขทิกเก็ตเพื่อให้ผู้ดูแลตรวจสอบ',
    revoke: 'ผู้ใช้สามารถออกจากระบบผ่านแดชบอร์ด หรือถอนสิทธิ์ของ Prism ในเมนู Authorized Apps ของ Discord สำหรับการลบข้อความต้นฉบับใน Discord ให้ดำเนินการผ่าน Discord หรือติดต่อผู้ดูแลเซิร์ฟเวอร์',
  },
  en: {
    heading: 'Request access, correction, or deletion',
    steps: [
      'Contact the Prism team through a published request channel. If you use Discord, contact the team privately.',
      'Describe your request, such as deleting data from Prism’s database. Include the relevant details and your Discord user ID. For server or ticket data, include the guild ID or ticket number.',
      'Verify your identity if the team asks. This helps the team confirm ownership and locate the data in your request.',
    ],
    omit: 'Please leave passwords, tokens, and copies of ticket messages out of your request.',
    subject: 'Prism personal data request',
    email: 'Email the Prism team',
    support: 'Join Discord to contact the team',
    missing: 'Prism does not currently publish a contact channel for project database deletion requests. To correct or delete data from a ticket in a specific server, contact that server’s administrators privately and provide the ticket number so they can look it up.',
    revoke: 'You can sign out from the dashboard or revoke Prism’s access in Discord’s Authorized Apps settings. To remove original Discord messages, use Discord or ask a server administrator.',
  },
}

export function PrivacyContact({ locale }: { locale: Locale }) {
  const email = readContactEmail()
  const supportInvite = readSupportInvite()
  const t = copy[locale]

  return (
    <section id="data-requests" aria-labelledby="data-requests-title" className="panel scroll-mt-24">
      <h2 id="data-requests-title" className="text-xl font-semibold sm:text-2xl">{t.heading}</h2>
      <ol className="muted mt-3 list-decimal space-y-2 pl-6 leading-relaxed">
        {t.steps.map(step => <li key={step}>{step}</li>)}
      </ol>
      <p className="muted mt-3 leading-relaxed">{t.omit}</p>
      {email || supportInvite ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {email && (
            <a href={`mailto:${email}?subject=${encodeURIComponent(t.subject)}`} className="button button-primary">
              <Mail size={16} aria-hidden="true" />{t.email}
            </a>
          )}
          {supportInvite && <DiscordSupportLink href={supportInvite} className="button">{t.support}</DiscordSupportLink>}
        </div>
      ) : <p className="muted mt-3 leading-relaxed">{t.missing}</p>}
      <p className="muted mt-3 leading-relaxed">{t.revoke}</p>
    </section>
  )
}
