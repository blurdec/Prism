# Prism

เว็บชุมชนสำหรับบอท Discord พร้อมเดโมเพลง มินิเกมและจัดห้อง คลังการ์ด คู่มือคำสั่ง แดชบอร์ด กระดานอันดับ และสถานะบริการ

[เว็บไซต์ Prism](https://prism-bot-community.vercel.app/)

## เริ่มใช้งาน

ใช้ Node.js 24 แล้วรันจาก `apps/web`

```sh
npm ci
npm run dev
```

หน้าเว็บและเดโมเปิดได้ด้วยค่าตั้งต้น เมื่อต้องการเชื่อมบริการจริง ให้คัดลอก `apps/web/.env.example` เป็น `apps/web/.env.local` และตั้งค่ารหัสผ่านหรือคีย์ในเครื่องหรือใน Vercel

- ตั้ง `DISCORD_APPLICATION_ID` และ `DISCORD_PUBLIC_KEY` สำหรับ Discord Interactions ที่ `/api/discord/interactions`
- ลงทะเบียน Redirect URLs `/api/auth/callback` สำหรับล็อกอิน และ `/api/auth/callback/discord` สำหรับติดตั้งบอท โดยใช้โดเมนที่เปิดใช้งานจริง
- ตั้ง `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI` และ `DASHBOARD_SESSION_SECRET` สำหรับ OAuth2 และ session ฝั่งเซิร์ฟเวอร์ ตัวแปรสุดท้ายต้องเป็นคีย์สุ่มรูปแบบ hex 64 อักขระ
- ข้อมูลจริงใช้ Supabase ที่มี private schema `neon` ของ Prism อยู่แล้ว ระบุ `SUPABASE_DATABASE_URL` ของโครงการนั้น และอนุมัติกิลด์ที่จะเผยแพร่ใน `NEON_PUBLIC_LEADERBOARD_GUILDS`
- ตั้ง `NEON_SUPPORT_DISCORD_URL` เป็นลิงก์เชิญ Discord ซัพพอร์ตจริงเพื่อแสดงปุ่มใน Navbar, Hero และ Footer จากนั้น deploy ใหม่
- ลิงก์โหวตในเมนู หน้าแรก และหน้าแพ็กเกจใช้ `https://top.gg`

ใช้ `apps/web` เป็น Root Directory เมื่อเชื่อมรีโปกับ Vercel

## ทดสอบคำสั่ง Prism ใน Discord

ตั้ง **Interactions Endpoint URL** ใน Discord Developer Portal ให้ชี้ไปที่ `/api/discord/interactions` ของ deployment ที่มีโค้ดชุดนี้ และติดตั้งแอปในเซิร์ฟเวอร์ทดสอบ

จาก `apps/web` ใช้ `npm run discord:register-community` เพื่อดูรายการคำสั่งก่อนลงทะเบียน จากนั้นตั้ง `DISCORD_APPLICATION_ID`, `DISCORD_TEST_GUILD_ID` และ `DISCORD_BOT_TOKEN` ใน environment ของเครื่อง แล้วรัน `npm run discord:register-community -- --apply` เพื่อเพิ่มหรืออัปเดตเฉพาะสองคำสั่งในเซิร์ฟเวอร์ทดสอบ เก็บ Bot Token ไว้ในเครื่องที่รันสคริปต์

- `/prism-help` แสดงคำสั่งแนะนำและลิงก์คู่มือ
- `/gacha-preview` สุ่มการ์ด Holo ตามอัตราบนเว็บ แสดงผลเฉพาะคนที่เรียกคำสั่ง เปิดฟรีและไม่บันทึกการ์ดลงคลัง

## ตรวจสอบโค้ด

```sh
npm run typecheck
npm test
npm run build
```

ซอร์สเว็บชุดนี้ตรงกับ Prism Production พร้อมภาพการ์ดเวกเตอร์ ชุดทดสอบ และการปรับ Landing Page ล่าสุด ไฟล์ migration ของ Supabase อยู่ภายนอกชุดซอร์สที่ deploy ไปยัง Vercel
