import Link from 'next/link'
import { pageMetadata } from '@/lib/site-metadata'

export const metadata = pageMetadata({
  title: 'ข้อกำหนดการใช้บริการ',
  description: 'ข้อกำหนดสำหรับการใช้เว็บไซต์ บอท Discord เครดิตและไอเทมเสมือน รวมถึงโหมดทดลองของ Prism',
  path: '/terms',
})

export default function TermsPage() {
  return (
    <main className="page-shell max-w-[860px] py-8 sm:py-12">
      <header className="mb-8 border-b border-white/10 pb-6 sm:mb-10">
        <h1 className="text-3xl font-bold sm:text-5xl">ข้อกำหนดการใช้บริการ</h1>
        <p className="muted mt-3 max-w-[65ch] leading-relaxed">
          ข้อกำหนดนี้ใช้กับเว็บไซต์และบอท Discord ของ Prism ครอบคลุมการเข้าสู่ระบบ การจัดการเซิร์ฟเวอร์ และการใช้โหมดทดลอง
        </p>
      </header>

      <div className="space-y-7">
        <section aria-labelledby="account-title">
          <h2 id="account-title" className="text-xl font-semibold sm:text-2xl">บัญชี Discord และสิทธิ์จัดการเซิร์ฟเวอร์</h2>
          <p className="muted mt-2 leading-relaxed">
            การลงชื่อเข้าใช้และการติดตั้งบอทใช้บัญชี Discord โปรดติดตั้งและจัดการ Prism เฉพาะในเซิร์ฟเวอร์
            ที่คุณได้รับอนุญาต ให้สิทธิ์บอทเท่าที่ฟีเจอร์ที่เปิดใช้ต้องการ และปฏิบัติตามกฎของเซิร์ฟเวอร์กับ
            {' '}<a href="https://discord.com/terms" className="font-medium text-indigo-200 underline underline-offset-4">ข้อกำหนดของ Discord</a>
          </p>
        </section>

        <section aria-labelledby="features-title">
          <h2 id="features-title" className="text-xl font-semibold sm:text-2xl">บริการจริงและโหมดทดลอง</h2>
          <p className="muted mt-2 leading-relaxed">
            ฟีเจอร์ที่ระบุว่าเป็นตัวอย่างหรือพรีวิวใช้ข้อมูลจำลอง การลองเล่นเพลง สุ่มการ์ด หรือเปลี่ยนการตั้งค่าในโหมดทดลอง
            ไม่มีผลต่อเซิร์ฟเวอร์ Discord จริง ความพร้อมของฟีเจอร์จริงขึ้นกับการติดตั้งบอท สิทธิ์ Discord และการเปิดใช้งานของเซิร์ฟเวอร์
          </p>
        </section>

        <section aria-labelledby="credits-title">
          <h2 id="credits-title" className="text-xl font-semibold sm:text-2xl">เครดิตและไอเทมเสมือน</h2>
          <p className="muted mt-2 leading-relaxed">
            เครดิต Prism, Prism Dust, การ์ดสะสม และไอเทมเสมือนทุกประเภทมีไว้เพื่อความบันเทิงภายใน Prism เท่านั้น
            ห้ามซื้อหรือขายด้วยเงินจริง ห้ามแลกเปลี่ยนเป็นเงิน สินค้า หรือบริการภายนอก และห้ามถอนหรือแลกคืนเป็นเงินสด
            กาชาและมินิเกมในโหมดทดลองใช้เครดิตและไอเทมจำลอง
          </p>
        </section>

        <section aria-labelledby="fair-use-title">
          <h2 id="fair-use-title" className="text-xl font-semibold sm:text-2xl">การใช้งานและการดูแลชุมชน</h2>
          <p className="muted mt-2 leading-relaxed">
            ห้ามใช้ Prism เพื่อส่งสแปม คุกคาม เข้าถึงข้อมูลโดยไม่มีสิทธิ์ หรือรบกวนการทำงานของระบบ
            ผู้ดูแลเซิร์ฟเวอร์เป็นผู้กำหนดว่าบทบาทใดมีสิทธิ์ใช้คำสั่งและเข้าถึงทิกเก็ต
            โปรดเปิดเผยเนื้อหาทิกเก็ตเฉพาะกับผู้ที่เกี่ยวข้อง
          </p>
        </section>

        <section aria-labelledby="policy-title">
          <h2 id="policy-title" className="text-xl font-semibold sm:text-2xl">ข้อมูลและคำขอลบ</h2>
          <p className="muted mt-2 leading-relaxed">
            อ่านวิธีใช้ข้อมูลจาก Discord การจัดการคุกกี้ และแนวทางสำหรับ Transcript ใน
            {' '}<Link href="/privacy" className="font-medium text-indigo-200 underline underline-offset-4">นโยบายความเป็นส่วนตัว</Link>
            {' '}หรือดู <Link href="/privacy#data-requests" className="font-medium text-indigo-200 underline underline-offset-4">วิธีขอเข้าถึง แก้ไข หรือลบข้อมูล</Link>
          </p>
        </section>
      </div>
    </main>
  )
}
