import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { PaymentReview } from '@/components/premium/payment-review'
import { readOwner } from '@/lib/premium/owner'
import { getLocale } from '@/lib/site-locale'
import '../../../../../premium.css'

// Prism owners only: PromptPay slips to check against the bank account. Everyone else gets a 404.
export const metadata = { title: 'Premium payments', robots: { index: false, follow: false } }

export default async function PaymentReviewPage() {
  if (!await readOwner({ cookies: await cookies() })) notFound()
  const locale = await getLocale()
  return <main className="page pp">
    <div className="wrap">
      <p className="m">PRISM // PAYMENTS</p>
      <h1 className="ph1">{locale === 'th' ? 'ตรวจสลิป Premium' : 'Premium slips'}</h1>
      <p className="lead">{locale === 'th'
        ? 'เช็คยอดและเวลาในสลิปกับบัญชีธนาคารของคุณก่อนกดอนุมัติ อนุมัติแล้ว Premium ของเซิร์ฟเวอร์จะต่ออายุทันที และรูปสลิปจะถูกลบ'
        : 'Check each slip’s amount and time against your bank account before approving. Approval extends the server’s Premium at once and deletes the slip image.'}</p>
      <PaymentReview locale={locale} />
    </div>
  </main>
}
