import Link from 'next/link'
import { pageMetadata } from '@/lib/site-metadata'
import { PrivacyContact } from './privacy-contact'

export const metadata = pageMetadata({
  title: 'นโยบายความเป็นส่วนตัว',
  description: 'ข้อมูลที่ Prism ใช้เมื่อเข้าระบบด้วย Discord จัดการเซิร์ฟเวอร์ และขอเข้าถึง แก้ไข หรือลบข้อมูล',
  path: '/privacy',
})

export const dynamic = 'force-dynamic'

export default function PrivacyPage() {
  return (
    <main className="page-shell max-w-[860px] py-8 sm:py-12">
      <header className="mb-8 border-b border-white/10 pb-6 sm:mb-10">
        <h1 className="text-3xl font-bold sm:text-5xl">นโยบายความเป็นส่วนตัว</h1>
        <p className="muted mt-3 max-w-[65ch] leading-relaxed">
          นโยบายนี้อธิบายการใช้ข้อมูลส่วนบุคคลเมื่อผู้ใช้เรียกคำสั่งบอท เข้าสู่ระบบ หรือจัดการเซิร์ฟเวอร์ผ่านเว็บไซต์
          รวมถึงวิธีขอเข้าถึง แก้ไข หรือลบข้อมูลที่ Prism จัดเก็บ
        </p>
      </header>

      <div className="space-y-7">
        <section aria-labelledby="discord-data-title">
          <h2 id="discord-data-title" className="text-xl font-semibold sm:text-2xl">ข้อมูลจาก Discord</h2>
          <p className="muted mt-2 leading-relaxed">
            เมื่อผู้ใช้ลงชื่อเข้าใช้ Prism จะขอสิทธิ์ OAuth2 <code>identify</code> และ <code>guilds</code> เพื่ออ่านรหัสผู้ใช้ Discord
            (User ID) ชื่อบัญชี รูปโปรไฟล์ (Avatar) รหัสเซิร์ฟเวอร์ (Guild ID) ชื่อเซิร์ฟเวอร์ และสิทธิ์ของผู้ใช้
            แดชบอร์ดแสดงเฉพาะเซิร์ฟเวอร์ที่ผู้ใช้มีสิทธิ์จัดการ เมื่อผู้ใช้ส่งคำสั่ง กดปุ่ม หรือส่งแบบฟอร์ม
            Discord จะส่งข้อมูลการโต้ตอบ เช่น รหัสผู้ใช้ รหัสเซิร์ฟเวอร์ รหัสช่อง และค่าที่กรอกเพื่อให้ Prism ดำเนินการตามคำขอ
          </p>
        </section>

        <section aria-labelledby="cookie-title">
          <h2 id="cookie-title" className="text-xl font-semibold sm:text-2xl">คุกกี้สำหรับการเข้าสู่ระบบ</h2>
          <p className="muted mt-2 leading-relaxed">
            Prism ใช้คุกกี้เข้ารหัสแบบ HttpOnly ชั่วคราวไม่เกิน 10 นาทีเพื่อเก็บค่า OAuth state และ PKCE verifier
            เว็บตรวจ state เมื่อ Discord ส่งคุณกลับมาและแลกรหัสเป็นโทเค็นบนเซิร์ฟเวอร์
            คุกกี้เซสชันที่เข้ารหัสเก็บโทเค็นเข้าถึงได้นานไม่เกิน 8 ชั่วโมง หรือตามอายุโทเค็นหากสั้นกว่า
            ระบบใช้ Secure บน HTTPS และล้างคุกกี้ทั้งสองเมื่อคุณออกจากระบบ
          </p>
        </section>

        <section aria-labelledby="server-data-title">
          <h2 id="server-data-title" className="text-xl font-semibold sm:text-2xl">ข้อมูลเซิร์ฟเวอร์และโหมดทดลอง</h2>
          <p className="muted mt-2 leading-relaxed">
            แดชบอร์ดที่เชื่อมต่อจริงอ่านการตั้งค่าและสถิติจาก Supabase เช่น ยอดเครดิต จำนวนสมาชิกที่ได้รับ XP
            จำนวนการ์ด และจำนวนทิกเก็ต เมื่อผู้ดูแลเปลี่ยนการตั้งค่า ระบบบันทึกรหัสผู้ดำเนินการ ประเภทเหตุการณ์
            และชื่อรายการที่แก้ไขเพื่อให้ตรวจสอบย้อนหลังได้ เว็บให้บริการผ่าน Vercel
          </p>
          <p className="muted mt-2 leading-relaxed">
            ห้องทดลอง คลังสะสม และการตั้งค่าในโหมดพรีวิวอาจบันทึกข้อมูลตัวอย่างในพื้นที่จัดเก็บของเบราว์เซอร์
            คุณล้างข้อมูลตัวอย่างได้จากการตั้งค่าข้อมูลเว็บไซต์ของเบราว์เซอร์
          </p>
        </section>

        <section aria-labelledby="tickets-title">
          <h2 id="tickets-title" className="text-xl font-semibold sm:text-2xl">ประวัติการสนทนาในทิกเก็ต</h2>
          <p className="muted mt-2 leading-relaxed">
            แดชบอร์ดเวอร์ชันนี้ให้ทดลองดาวน์โหลด Transcript จากข้อมูลตัวอย่าง
            เมื่อเปิดใช้ Transcript จริง ไฟล์ที่บันทึกข้อความในทิกเก็ตจะอยู่ในพื้นที่จัดเก็บแบบส่วนตัวของ Supabase
            โดยตรวจสิทธิ์ฝั่งเซิร์ฟเวอร์ก่อนออกลิงก์ดาวน์โหลดชั่วคราว การเข้าถึงจำกัดเฉพาะผู้เปิดทิกเก็ต
            และผู้ดูแลหรือเจ้าหน้าที่ที่ได้รับบทบาทสำหรับทิกเก็ตนั้น ผู้ใช้ควรส่งเฉพาะข้อมูลที่จำเป็นต่อการช่วยเหลือ
            และจำกัดการเผยแพร่ลิงก์ดาวน์โหลดไว้กับผู้มีสิทธิ์
          </p>
        </section>

        <PrivacyContact />

        <p className="muted text-sm leading-relaxed">
          การใช้บัญชี Discord และข้อมูลที่ Discord ประมวลผลอยู่ภายใต้
          {' '}<a href="https://discord.com/privacy" className="font-medium text-indigo-200 underline underline-offset-4">นโยบายความเป็นส่วนตัวของ Discord</a>
          {' '}อ่านข้อกำหนดเพิ่มเติมใน <Link href="/terms" className="font-medium text-indigo-200 underline underline-offset-4">ข้อกำหนดการใช้บริการ Prism</Link>
        </p>
      </div>
    </main>
  )
}
