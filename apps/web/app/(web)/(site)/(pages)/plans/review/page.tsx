import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { PaymentReview } from '@/components/premium/payment-review'
import { readOwner } from '@/lib/premium/owner'
import { getLocale } from '@/lib/site-locale'
import { installsBySource } from '@/lib/growth/server'
import { verificationStage } from '@/lib/growth/sources'
import { readShardReport } from '@/lib/status/shard-database'
import '../../../../../premium.css'

// Prism owners only: PromptPay slips to check against the bank account. Everyone else gets a 404.
export const metadata = { title: 'Prism owner', robots: { index: false, follow: false } }

export default async function PaymentReviewPage() {
  const owner = await readOwner({ cookies: await cookies() })
  if (!owner) notFound()
  const locale = await getLocale()
  const th = locale === 'th'
  const [sources, report] = await Promise.all([installsBySource(owner.config).catch(() => []), readShardReport()])
  const servers = 'shards' in report ? report.shards.reduce((sum, shard) => sum + shard.servers, 0) : null
  const stage = servers === null ? null : verificationStage(servers)
  const stageText = stage === 'cap' ? (th ? 'ถึง 100 เซิร์ฟเวอร์แล้ว: ถ้ายังไม่ยืนยันบอท จะเข้าเซิร์ฟเวอร์ใหม่ไม่ได้' : 'At 100 servers: an unverified bot can’t join new servers.')
    : stage === 'apply' ? (th ? 'ยื่นยืนยันบอทได้แล้ว: Developer Portal → App Verification (ใช้บัตรประชาชนผ่าน Stripe) แล้วเปิด Discovery' : 'You can apply now: Developer Portal → App Verification (photo ID through Stripe), then turn on Discovery.')
    : stage === 'soon' ? (th ? 'ใกล้ 76 เซิร์ฟเวอร์ที่ยื่นยืนยันบอทได้ เตรียมบัตรประชาชนไว้' : 'Close to 76 servers, where you can apply for verification. Have a photo ID ready.')
    : th ? 'ยื่นยืนยันบอทได้เมื่อเกิน 75 เซิร์ฟเวอร์ และต้องผ่านก่อนถึง 100' : 'Verification opens above 75 servers and is required before 100.'
  return <main className="page pp">
    <div className="wrap">
      <p className="m">PRISM // PAYMENTS</p>
      <h1 className="ph1">{locale === 'th' ? 'ตรวจสลิป Premium' : 'Premium slips'}</h1>
      <p className="lead">{locale === 'th'
        ? 'เช็คยอดและเวลาในสลิปกับบัญชีธนาคารของคุณก่อนกดอนุมัติ อนุมัติแล้ว Premium ของเซิร์ฟเวอร์จะต่ออายุทันที และรูปสลิปจะถูกลบ'
        : 'Check each slip’s amount and time against your bank account before approving. Approval extends the server’s Premium at once and deletes the slip image.'}</p>
      <PaymentReview locale={locale} />

      <h2 className="ph1" style={{ fontSize: '1.6rem', marginTop: 56 }}>{th ? 'การเติบโต' : 'Growth'}</h2>
      <div className="pp-card" style={{ marginTop: 16 }}>
        <p className="m">SERVERS {servers ?? '—'} / 100</p>
        <p>{stageText}</p>
        <p className="muted">{th ? 'เชิญจากแต่ละช่องทาง 30 วันล่าสุด ใส่ ?ref= ท้ายลิงก์เชิญ เช่น /invite?ref=tiktok เพื่อแยกช่องทาง' : 'Servers added per source in the last 30 days. Add ?ref= to the invite link, e.g. /invite?ref=tiktok, to tell channels apart.'}</p>
        {sources.length ? <ul className="pp-list">{sources.map(row => <li key={row.source}><b>{row.servers}</b>&nbsp;{row.source}</li>)}</ul>
          : <p className="muted">{th ? 'ยังไม่มีข้อมูล' : 'No installs recorded yet.'}</p>}
        <p className="muted">{process.env.TOPGG_WEBHOOK_SECRET ? (th ? 'รับโหวต top.gg แล้ว: คนที่โหวตได้ /shards daily เพิ่ม 50% 12 ชั่วโมง' : 'top.gg votes are on: voters get 50% more from /shards daily for 12 hours.')
          : (th ? 'ยังไม่ได้ต่อ top.gg: ใส่ TOPGG_WEBHOOK_SECRET ใน Vercel และตั้ง Webhook บน top.gg ไปที่ /api/webhooks/topgg' : 'top.gg isn’t connected: set TOPGG_WEBHOOK_SECRET in Vercel and point the top.gg webhook at /api/webhooks/topgg.')}</p>
      </div>
    </div>
  </main>
}
