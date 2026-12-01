# Prism

บอท Discord สำหรับห้องเสียงส่วนตัว แต่งเซิร์ฟเวอร์ ทิกเก็ต เพลง และการ์ดสะสม พร้อมเว็บชุมชนบน Vercel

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

## รันบอท Prism บน Discord

เว็บใช้ Vercel ส่วนห้องเสียงอัตโนมัติใช้บอท Node.js ที่เปิดค้างไว้เพื่อรับเหตุการณ์จาก Discord Gateway รันในเครื่องสำหรับทดสอบหรือบนโฮสต์ที่รองรับ process ต่อเนื่องและมีพื้นที่จัดเก็บถาวร

1. ใช้แอป Discord สำหรับทดสอบหรือเลือกแอป Prism ที่จะใช้รันบอท ใน Discord Developer Portal ให้ติดตั้งด้วย scopes `bot` และ `applications.commands` เปิด **Guild Install** และให้สิทธิ์ View Channel, Send Messages, Read Message History, Connect, Speak, Move Members, Manage Channels และ Manage Roles แก่บอท
2. สำหรับแอปที่ใช้ Gateway ให้ช่อง **Interactions Endpoint URL** ว่าง การตั้งค่า URL จะส่งคำสั่งไปที่เว็บแทน worker ถ้าแอป Prism เดิมกำลังรับคำสั่งบน Vercel ให้ใช้แอปทดสอบอีกตัวระหว่างทดสอบ worker แล้วค่อยสลับเมื่อพร้อม
3. ใช้ Node.js 24.17 ขึ้นไป จาก `apps/bot` ให้คัดลอก `.env.example` เป็น `.env` แล้วกรอก Bot Token, Application ID และ ID เซิร์ฟเวอร์ทดสอบ คีย์ของ worker เก็บใน `apps/bot/.env` หรือระบบ secrets ของโฮสต์

```sh
cd apps/bot
npm install
npm run launch
```

ดู [คำสั่งทั้งหมดและแผนฟีเจอร์ถัดไป](apps/bot/COMMANDS.md) คำสั่ง `launch` ตรวจการตั้งค่ากับ Discord ลงทะเบียนคำสั่งในเซิร์ฟเวอร์ทดสอบ แล้วเริ่มบอท ใช้ `npm start` เมื่อลงทะเบียนแล้ว และ `npm test` เพื่อรันทดสอบ

ใช้ worker หนึ่งตัวต่อแอปและเก็บโฟลเดอร์ `data/` บนดิสก์ถาวรเพื่อให้บอทจำห้อง การตั้งค่าทิกเก็ต เครดิต และคลังการ์ดหลังรีสตาร์ต

หากใช้ Docker ให้ build จากรากรีโปด้วย `docker build -f apps/bot/Dockerfile -t prism-discord-bot .` แล้วรัน `docker run --init --env-file apps/bot/.env -e PRISM_STATE_PATH=/data/voice.json -v prism-voice:/data prism-discord-bot` ใช้ `npm run doctor` และ `npm run register -- --apply` จาก `apps/bot` ก่อนเริ่มทดสอบ ถ้าจะเปิดเพลงผ่าน Docker ให้เมานต์โฟลเดอร์ไฟล์เสียงที่ `/music` แบบอ่านอย่างเดียว

### ห้องเสียง Join to Create

- สร้างห้องเสียงถาวรชื่อ เช่น **➕ สร้างห้อง** แล้วใช้ `/voice setup` เลือกห้องนั้นเป็น `lobby` และเลือก `category` ได้ตามต้องการ
- เมื่อสมาชิกเข้าห้อง lobby บอทจะเปิดห้องส่วนตัวและย้ายสมาชิกเข้าไป เจ้าของใช้ `/voice invite`, `/voice rename` และ `/voice limit` ขณะอยู่ในห้องเพื่อให้สิทธิ์เพื่อน เปลี่ยนชื่อ และจำกัดจำนวนคน
- ห้องชั่วคราวปิดเองหลังว่างประมาณ 20–35 วินาทีตามรอบตรวจ ผู้ดูแลใช้ `/voice off` เพื่อหยุดสร้างห้องใหม่ บทบาทที่มี Administrator ยังเห็นห้องตามระบบสิทธิ์ของ Discord

### จัดห้องด้วยธีม

ใช้ `/decorator preview` เลือกธีมชุมชนเกม เรียนและพักผ่อน คาเฟ่ หรือสตูดิโอครีเอเตอร์ จากนั้นเลือกภาษาไทยหรืออังกฤษ ดูแผนและกดยืนยันจากข้อความส่วนตัวใน Discord ภายใน 5 นาที บอทจะเพิ่มเฉพาะหมวดและห้องที่ยังขาด หากต้องการห้องทีมดูแลให้ระบุ `staff-role` แล้วตรวจรายการพรีวิว ถ้าหยุดกลางทางให้ใช้คำสั่งเดิมเพื่อดูแผนล่าสุดและสร้างส่วนที่เหลือ

### ทิกเก็ต เครดิต และเพลง

ตั้งค่า `/ticket setup` แล้วใช้ `/ticket panel` เพื่อวางปุ่มในห้องช่วยเหลือ สมาชิกใช้ `/daily` รับ 120 เครดิตต่อวัน แลก 60 เครดิตต่อการ์ดด้วย `/gacha` และเปิดดูคลังด้วย `/inventory`

สำหรับเพลง ให้ติดตั้ง FFmpeg ที่มีตัวเข้ารหัส libopus และวางไฟล์เสียงที่ได้รับอนุญาตใน `apps/bot/music/` หรือกำหนด `PRISM_MUSIC_DIR` จากนั้นใช้ `/music tracks` และ `/music play` ใน Discord

## ทดสอบคำสั่ง Prism ผ่าน Vercel HTTP endpoint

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
