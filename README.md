# Prism

เว็บชุมชนสำหรับบอท Discord พร้อมเดโมเพลง มินิเกมและจัดห้อง คลังการ์ด คู่มือคำสั่ง แดชบอร์ด กระดานอันดับ และสถานะบริการ

[เว็บไซต์ Prism](https://prism-bot-community.vercel.app/)

ก่อนเริ่มหรือส่งต่องาน ให้อ่าน [กติกาการทำงาน](AGENTS.md) และอัปเดต [สถานะฟีเจอร์และงานค้าง](docs/HANDOFF.md) ใน GitHub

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
- ตั้ง `PRISM_SUPPORT_DISCORD_URL` (ยังรองรับ `NEON_SUPPORT_DISCORD_URL`) เป็นลิงก์เชิญ Discord ซัพพอร์ตจริงเพื่อแสดงในเมนู FAQ หน้าแพ็กเกจ และช่องทางติดต่อ จากนั้น deploy ใหม่
- ตั้ง `PRISM_TOP_GG_URL` เป็น URL รายการจริงของ Prism บน Top.gg เช่นรูปแบบ `https://top.gg/bot/<application-id>/vote` โดย ID ต้องตรงกับ `DISCORD_APPLICATION_ID`

ใช้ `apps/web` เป็น Root Directory เมื่อเชื่อมรีโปกับ Vercel

## ตัวแก้ Embed หลังล็อกอิน Discord

เข้าสู่ระบบด้วยบัญชี Discord ของคุณ เลือกเซิร์ฟเวอร์ที่จัดการได้ แล้วเปิดเมนู **ตัวแก้ Embed** เพื่อเลือกห้อง เขียนประกาศ ดูพรีวิว บันทึกแบบร่าง และส่งเข้า Discord

- ใช้ Discord OAuth2 ของ Prism โดยลงทะเบียน `https://prism-bot-community.vercel.app/api/auth/callback` เป็น Redirect URL สำหรับ Production
- บน Supabase โครงการของ Prism ให้รัน [migration สำหรับ Embed](supabase/migrations/20261202000200_prism_embeds.sql) แล้วตั้ง `SUPABASE_DATABASE_URL` ฝั่งเซิร์ฟเวอร์ ตัวแก้ Embed ใช้ schema ส่วนตัวของตัวเองและเปิดได้โดยยังไม่มีข้อมูลใน schema `neon`
- ตั้ง `DISCORD_BOT_TOKEN` ให้ตรงกับแอปที่เชิญเข้าเซิร์ฟเวอร์ Prism จะแสดงห้องที่ทั้งบัญชีของผู้ดูแลและบอทมีสิทธิ์ใช้งาน การส่งปิดการ ping และใช้รหัสคำขอเพื่อกันข้อความซ้ำเมื่อกดส่งซ้ำจากหน้าที่เปิดอยู่

## แจ้งเตือน Twitch

แดชบอร์ดรายเซิร์ฟเวอร์มีตัวแก้ข้อความ สี และตัวแปร พร้อมพรีวิว Discord ในโหมดทดลอง แบบร่างจะอยู่ในเบราว์เซอร์ การเปิดใช้งานจริงรองรับช่อง Twitch หนึ่งช่องต่อเซิร์ฟเวอร์ Discord

1. เชื่อม Discord OAuth2 ให้ผู้ดูแลเข้าสู่ระบบด้วยบัญชี Discord ของตัวเอง คุณสามารถใช้ OAuth2 เพื่อดูเซิร์ฟเวอร์ที่จัดการได้ก่อนเชื่อมฐานข้อมูล
2. รัน migration [Prism Twitch notifications](supabase/migrations/20261202000100_prism_twitch_notifications.sql) บน Supabase โครงการที่ใช้กับ Prism แล้วตรวจว่า `SUPABASE_DATABASE_URL` เชื่อมโครงการนั้นสำเร็จ
3. ตั้ง `DISCORD_BOT_TOKEN`, `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` และ `TWITCH_EVENTSUB_SECRET` ฝั่งเซิร์ฟเวอร์ ใช้ secret ที่สุ่มและมีความยาว 10–100 ตัวอักษร ASCII สำหรับ EventSub
4. เชิญ Prism เข้าเซิร์ฟเวอร์และมอบสิทธิ์ดูห้อง ส่งข้อความ และฝังลิงก์ให้ห้องรับแจ้งเตือน เมื่อแอดมินบันทึกกฎที่เปิดใช้งาน Prism จะสมัคร Twitch EventSub ที่ `/api/webhooks/twitch`
5. ตั้ง `CRON_SECRET` และตั้ง scheduler เรียก `GET /api/notifications/drain` พร้อม `Authorization: Bearer <CRON_SECRET>` เป็นระยะเพื่อระบายงานและลองส่งซ้ำกรณี Discord ตอบ 429 ใช้ scheduler ที่รองรับความถี่ที่ต้องการ

ตัวแปรที่ใช้ในข้อความ ได้แก่ `{streamer}`, `{twitchLogin}`, `{url}`, `{title}` และ `{game}` Discord จะไม่ส่ง ping จากข้อความในเทมเพลต ระบบจัดเก็บสถานะงานไว้ในฐานข้อมูลและหลีกเลี่ยงการส่งซ้ำเมื่อไม่สามารถยืนยันผลของคำขอ Discord ได้

## บอทเพลงในห้องเสียง

ตัวเล่นเพลงใช้ Lavalink v4.2.2 รองรับ DAVE และรันคู่กับ Discord Gateway worker บนเครื่องที่เปิดต่อเนื่อง ค้นหาเพลงจาก SoundCloud หรือใช้คลังไฟล์ที่ผู้ดูแลเตรียมไว้ได้ ดูการตั้งค่าและคำสั่งใน [คู่มือ Voice Worker](apps/voice-worker/README.md)

## ตรวจสอบโค้ด

```sh
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run build
```

ไฟล์ migration ของ Embed และการแจ้งเตือน Twitch อยู่ใน `supabase/migrations` ส่วน schema `neon` เดิมสำหรับสถิติและกระดานอันดับจัดการแยกจากรีโปนี้
