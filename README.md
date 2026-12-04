# Prism

เว็บชุมชนสำหรับบอท Discord พร้อมเดโมเพลง มินิเกมและจัดห้อง คลังการ์ด คู่มือคำสั่ง แดชบอร์ด กระดานอันดับ และสถานะบริการ

[เว็บไซต์ Prism](https://prism-bot-community.vercel.app/)

## สถานะงานและงานค้าง

ทุกบอทและเอเจนต์ที่ทำงานในรีโปนี้ต้องอัปเดตส่วนนี้ก่อนส่งต่องาน ตาม [กติกาการทำงาน](AGENTS.md) ระบุสิ่งที่ทำ งานค้าง การตรวจสอบจริง และขั้นตอนถัดไป เก็บรายละเอียดเพิ่มเติมไว้ใน [บันทึกส่งต่องาน](docs/HANDOFF.md)

**4 ธันวาคม 2026 · ส่วน A: Server setup wizard** (branch `feature/server-setup-wizard`, local + pushed เท่านั้น ยังไม่ merge/deploy) เพิ่มหน้า Dashboard → Server → **Server setup** (ลิงก์จาก Quick Setup) สร้างหมวด ห้อง และยศจากเทมเพลต Community, Gaming, Study/Class, Creator (ไทย/อังกฤษ เก็บเป็นข้อมูลใน `apps/web/lib/server-setup/templates.json`) สไตล์ชื่อ Soft Prism (ค่าเริ่มต้น), Prism Glow, Clean แยกใน `styles.json` และอักษรที่อนุญาตชุดเดียวใน `glyphs.json` มีระดับ Safe/Extended, ตัวคั่น, ชื่อเต็ม/ย่อ, ช่องว่างทดลอง (ปิดเป็นค่าเริ่มต้น) แก้ชื่อรายห้องในพรีวิวได้ ชื่อที่ผิดกฎ (ZWJ, ธง, variation selector, อิโมจิกำหนดเอง, >100 ตัว) fallback เป็นชื่อเรียบโดยไม่ล้มทั้งงาน dry-run ฝั่งเซิร์ฟเวอร์แสดง Will create / Use existing / Similar / Duplicate / Needs permission พร้อมลิมิต (ห้อง 500, 50 ต่อหมวด, ยศ 250) ชื่อคล้ายหรือซ้ำต้องให้ผู้ใช้เลือก ต้องติ๊กยืนยันก่อนเขียน สร้างทีละรายการพร้อม X-Audit-Log-Reason, จัดการ 429, ทำต่อได้ด้วย run id โดยไม่สร้างซ้ำ, อ่านชื่อที่ Discord ส่งกลับมาแสดงในรายงาน, ไม่ลบหรือเปลี่ยนชื่อของเดิม, ยศใหม่ไม่มี Administrator และอยู่ใต้ยศ Prism migration ใหม่ `20261204000100_prism_server_setup_runs.sql` (RLS เปิด, revoke anon/authenticated) **ยังไม่ได้ลงบน Supabase Production** ผลตรวจ: typecheck, lint, unit 138, integration 70 (+1 ทดสอบฐานข้อมูลจริงที่ข้ามเมื่อไม่มี `PRISM_TEST_DATABASE_URL`; รันกับ Postgres 16 ในเครื่องผ่าน 5/5), build, Worker 27 ผ่านบน Node 24 ตรวจหน้า 390px และ 1280px ไม่มีล้นแนวนอน ป้าย "Apply room templates" เป็น Requires setup จนกว่าจะทดสอบในกิลด์ทดสอบ [รายละเอียด](docs/HANDOFF.md#server-setup-wizard)

ขั้นถัดไปของส่วน A: (1) ลง migration บน Supabase แล้วตรวจว่า anon/authenticated อ่านไม่ได้ (2) deploy preview แล้วรันทั้ง 4 เทมเพลตในกิลด์ทดสอบ ทั้ง Safe และ Extended (3) เปิดดูชื่อบน iOS, Android และเดสก์ท็อป บันทึกอักษรที่แสดงเป็นกล่อง แล้วตัดออกจาก `glyphs.json` (4) ยืนยันลิมิต Discord กับเอกสารทางการ (session นี้เข้า discord.com ไม่ได้) ส่วน B ยังไม่เริ่ม

**4 ธันวาคม 2026 · Wave 4: Go-live readiness** (branch `feature/wave4-readiness`) หน้า Setup & permissions เพิ่มการ์ด **Go-live readiness** ตรวจ 19 โมดูลจาก Wave 0–3 (Welcome/Goodbye/DM, Auto roles, Raid, Server logs, Protected roles, Tickets, Light, Rays, Shards, Profiles, Chambers, Starboard, Scheduled, Auto delete, Staff, Anti-nuke) ด้วยข้อมูลจริงจาก Discord ฝั่งเซิร์ฟเวอร์ ได้แก่ สิทธิ์ของ Prism ทั้งระดับเซิร์ฟเวอร์และ overwrite ของห้องที่เลือก ลำดับยศที่ Prism ต้องให้ ห้องที่ถูกลบหรือผิดประเภท Interactions Endpoint URL และ Privileged Intents จาก `/applications/@me` และสถานะ Member Worker เดิม แต่ละโมดูลบอก Ready / Needs setup / Can’t check / Off พร้อมวิธีแก้และลิงก์ไปหน้าตั้งค่า อ่านอย่างเดียว ไม่เขียน Discord หรือฐานข้อมูล ไม่มี migration ถ้าอ่านค่าตั้งไม่ได้จะไม่รายงานว่าโมดูลไหนพร้อมหรือปิด ย้าย `channelPermissions` ไปไว้ใน `lib/discord/permissions.ts` ให้ใช้ร่วมกัน ผลตรวจด้วย Node 24.23.0: lint, typecheck, build, unit 127 และ integration 66 ผ่าน Worker 27 tests ผ่าน หน้าจอ 390/1280px ไม่มีส่วนล้น งานถัดไปคือเปิดหน้า Setup ด้วยบัญชีแอดมินในกิลด์ทดสอบแล้วแก้ตามรายการ [รายละเอียด](docs/HANDOFF.md#wave-4-readiness)

**4 ธันวาคม 2026 · Request Composer, คู่มือ และรายงานทิกเก็ต** เพิ่มเครื่องมือร่างคำขอใน Dashboard ที่คัดลอกไป Discord ได้ รองรับคำขอสั่งซื้อ ขอความช่วยเหลือ หรือขอชำระเงินแบบยืนยันด้วยทีมงาน เพิ่มคู่มือ Tickets, Moderation และ Community Tools พร้อมค้นหา ตัวกรอง และตารางอ้างอิง เพิ่มดาวน์โหลด CSV ยอดทิกเก็ตรายวัน ตรวจ TypeScript, ESLint, Production Build, unit 117 และ integration 63 ผ่าน Check Slip และ SlipOK เก็บไว้สำหรับงานในอนาคต [บันทึกส่งต่องาน](docs/HANDOFF.md#prism-feature-guides-and-requests)

**4 ธันวาคม 2026 · Community automation** เพิ่ม Invite Tracking, Voice XP ใน Light, Reaction Roles, Scheduled Announcements, Shop Status และ Discord FAQ ใน Dashboard ใช้ Scheduled Messages & Reminders ของ Wave 3 และลง migration สำหรับระบบที่เพิ่มใหม่ใน Supabase แล้ว ตรวจสิทธิ์ตารางใหม่ว่าเปิด RLS และ Data API อ่านไม่ได้ FAQ ส่งจากเว็บได้โดยตรง ส่วนระบบอัตโนมัติรอ Member Worker ที่อัปเดตและ relay token บน Production [ผลตรวจและขั้นตอนเปิดใช้](docs/HANDOFF.md#community-automation)

**4 ธันวาคม 2026 · ตรวจ Blockd ใน Chrome อีกครั้ง** พบ Check Slip Premium เพิ่มในหมวด Shop รายการอ้างอิงปัจจุบันมี 34 เมนู ยืนยันสะสม 32 เมนู รวม Documentation และข้อจำกัด Premium ของ Ticket Analytics เหลือ Moderation Settings และ Ticket Settings ที่ Chrome หลุดก่อนโหลดหน้า [ผลตรวจ](docs/HANDOFF.md#blockd-dashboard-review)

**3 ธันวาคม 2026 · Wave 3: Shards, Profiles, Chambers, เครื่องมือเซิร์ฟเวอร์, Staff และ Anti-nuke** (branch `feature/wave3-server-tools`) (1) **Shards** เครดิตใน PostgreSQL แบบ atomic ล็อกแถวกระเป๋าด้วย `FOR UPDATE` และมี idempotency key ไม่ซ้ำต่อกิลด์ มีประวัติธุรกรรม `/shards daily`, `/shards work` (cooldown) และมินิเกม coinflip/dice จำกัดเดิมพัน ปรับยอดจาก Dashboard ได้ (2) **Profiles + Facets** `/profile` แสดง Light, Shards และ Facets ตั้ง bio ได้ แจก/ถอน Facet จาก Dashboard (3) **Chambers** เข้าห้อง lobby แล้วได้ห้องเสียงส่วนตัว ลบเมื่อห้องว่าง `/chamber name|limit|lock|unlock` เปลี่ยนชื่อได้ครั้งเดียวใน 10 นาที รันซ้ำไม่สร้างห้องซ้ำ (4) **Starboard** (5) **Scheduled messages และ `/remind`** ส่งครั้งเดียว รายวัน หรือรายสัปดาห์ (6) **Auto delete และ Slowmode** (7) **Staff** ยศ Prism Manager เข้า Dashboard ได้เฉพาะโมดูลที่อนุญาต ตรวจยศจาก Discord ทุกคำขอ (8) **Anti-nuke** อ่าน Audit Log ค่าเริ่มต้นแจ้งเตือนอย่างเดียว โหมด strip ถอดยศอันตรายได้ ไม่แบนเอง Music control จาก Dashboard ยังไม่ทำเพราะ Lavalink บน Production ยังไม่ตั้งค่า ใช้ตาราง `prism.wallets`, `prism.transactions` และ `prism.audit_logs` เดิม เพิ่มตารางใน `prism_community` เปิด RLS และ revoke จาก anon/authenticated ผลตรวจด้วย Node 24.23.0: lint, typecheck, build, unit 104 และ integration 58 ผ่าน (รวมกับ main ล่าสุด) Worker 22 tests ผ่าน ตรวจ SQL กับ PGlite รวมการเดิมพันพร้อมกัน และหน้าจอ 390/1280px ทุกฟีเจอร์ยังเป็น Needs setup งานถัดไปคือเชื่อม Member Worker ให้สิทธิ์ Prism แล้วทดสอบตาม [รายการทดสอบ](docs/HANDOFF.md#wave-3-server-tools)

**3 ธันวาคม 2026 · Ticket Analytics และ Invite Insights** เพิ่มรายงานทิกเก็ต 7, 30 และ 90 วันจากข้อมูลเดิม และสรุปจำนวนการใช้ลิงก์เชิญที่ยังเปิดจาก Discord แยกตามผู้สร้าง ทั้งสองหน้าใช้สิทธิ์ Manage Server ของบัญชีผู้ดูแล และ Invite Insights ต้องให้ Prism มี Manage Server เพื่ออ่านจำนวนครั้งที่ใช้ ไม่ต้องรัน Worker ผลตรวจเว็บ TypeScript, lint, build, unit 94 และ integration 53 ผ่าน ตรวจคิวรีด้วย PostgreSQL ในเครื่อง ข้อมูลประวัติว่าใครเข้าเซิร์ฟเวอร์ด้วยลิงก์ใดยังต้องทำ Invite Tracking หลังเปิด Member Worker [บันทึกส่งต่องาน](docs/HANDOFF.md#dashboard-ticket-invite-insights)

**3 ธันวาคม 2026 · เตรียมเปิด Member Worker** เพิ่ม Docker Compose แยกสำหรับ Member Worker และขั้นตอนทดสอบ Verification กับ Sticky Messages ในกิลด์เดียวกัน ตรวจ Compose ว่ารันเฉพาะ Worker และปฏิเสธเมื่อขาด token ที่จำเป็น ผ่านชุดทดสอบ Worker 19 และเว็บเฉพาะส่วน 14 รายการ Production ยังตอบ 503 ที่ member relay และยังไม่มีโฮสต์ถาวรที่เข้าถึงได้ ขั้นถัดไปคือเชื่อมโฮสต์ ตั้ง token ให้ตรงกับ Vercel แล้วทดสอบใน Discord จริง [บันทึกการเปิดใช้งาน](docs/HANDOFF.md#member-worker-rollout)

**3 ธันวาคม 2026 · Blockd Dashboard additions** เพิ่ม Bot Profile สำหรับตั้งชื่อเล่น ประวัติ รูปโปรไฟล์ และแบนเนอร์ของ Prism รายเซิร์ฟเวอร์ผ่าน Discord REST เพิ่ม Sticky Messages แบบตั้งคูลดาวน์รายห้องและปิดการ Mention และเปลี่ยนไอคอนเมนูที่ซ้ำกัน ตรวจ TypeScript, lint, production build, เว็บ unit 92 และ integration 52, Worker 19 และทดสอบ migration กับ PostgreSQL ในเครื่อง เพิ่มตาราง private บน Supabase และตรวจ RLS แล้ว Production ยังไม่มี relay token สำหรับ Sticky Messages ต้องตั้งค่าทั้งสองฝั่งและอัปเดต Member Worker ก่อนทดสอบส่งใน Discord จริง ทดสอบ Bot Profile ในกิลด์ทดสอบก่อนประกาศว่าผ่านการใช้งานจริง รายการงานที่ยังเหลือและขั้นตอนส่งต่ออยู่ใน [บันทึก Blockd Dashboard additions](docs/HANDOFF.md#blockd-dashboard-additions)

**3 ธันวาคม 2026 · Verification Panel** เพิ่มใน Dashboard → Welcome & Goodbye ให้ผู้ดูแลเลือกห้องและยศ เขียนข้อความรับกฎ ดูพรีวิว และเผยแพร่ปุ่ม Accept rules ผ่านระบบ Button Roles เดิม ทดสอบเว็บ 87 unit และ 50 integration ผ่าน ให้ทดสอบเผยแพร่และกดรับยศในเซิร์ฟเวอร์ทดสอบจริงต่อ [วิธีทดสอบ](docs/HANDOFF.md#verification-panel)

**3 ธันวาคม 2026 · เมนู Dashboard และ Blockd** เปลี่ยนไอคอน Overview เป็นรูปบ้านและ Analytics & insights เป็นกราฟ ตรวจ build, TypeScript, lint, unit 87 และ integration 49 ผ่าน ขึ้น Production แล้ว รอบตรวจ Blockd ใน Chrome เห็น 33 เมนูและเปิดดูได้ 29 หน้า เหลือ Moderation Settings, Ticket Settings, Premium Ticket Analytics และ Documentation งานถัดไปคือตรวจส่วนที่ค้างและพิจารณา Verification Panel, Sticky Messages และ Invite Tracking ตามขอบเขตใน HANDOFF [ผลเทียบ](docs/HANDOFF.md#blockd-dashboard-review)

**3 ธันวาคม 2026 · สถานะ Member Worker** Overview แสดงการเชื่อม Discord ตามรายงานจาก Worker ทุกนาทีและเตือนเมื่อรายงานเก่ากว่า 3 นาที ใช้ relay และฐานข้อมูลเดิม ผลตรวจเว็บ build, lint, TypeScript, unit 87, integration 49 และ Worker 18 ผ่าน เพิ่มตารางสถานะบน Supabase แล้ว ขณะตรวจ Production ยังขาด relay token และไม่มีรายงานจากโฮสต์ ขั้นต่อไปคือตั้งค่าทั้งสองฝั่ง เปิด Worker รุ่นนี้และทดสอบ Welcome/Goodbye/DM ในกิลด์ทดสอบ [รายละเอียด](docs/HANDOFF.md#member-worker-health)

[PR #15](https://github.com/blurdec/Prism/pull/15) ขึ้น [Production รุ่น 9f98c81](https://vercel.com/blurdecs-projects/prism-bot/Bzc2gjtv7uruWGXHLLKYcKTFHrZU) แล้ว ตรวจหลัง deploy ว่า Dashboard และ Status ตอบ 200 และ API Greetings ตอบ 401 เมื่อยังไม่ล็อกอิน

ลำดับงานส่งต่อสำหรับรอบถัดไป

1. เชื่อม Member Worker แล้วใช้สมาชิกทดสอบเข้าและออก ตรวจ Welcome, DM, Auto Role, Goodbye และกราฟสมาชิกในกิลด์เดียวกัน
2. Staff Management เป็นข้อเสนอถัดไป ใช้ Tickets และ Moderation เดิมทำคิวงาน แสดงผู้รับผิดชอบ และตรวจสิทธิ์เข้าถึง Transcript
3. ทดสอบ Voice Worker และ Lavalink บนโฮสต์ก่อนเพิ่ม Music Control และ Private Voice Rooms ใน Dashboard

Polls, Events, Giveaways และ XP มีโค้ดบน main แล้ว งานที่ค้างคือทดสอบกับ Discord จริง

**3 ธันวาคม 2026 · Wave 2: Tickets, Events, Polls, Giveaways, Light และ Rays** (branch `feature/wave2-community`) (1) **Tickets** ตั้งหมวด ยศทีม และห้องบันทึก เผยแพร่ Panel แบบ Components V2 สมาชิกเปิดได้คนละหนึ่งทิกเก็ต ทีมกด Claim และสมาชิกหรือทีมกด Close ผ่าน Discord Interactions เมื่อปิดจะบันทึก **Transcript v2** (รวมข้อความ Embed และ Components V2 ไฟล์แนบเก็บเพียงชื่อและขนาด) ลงตาราง private ใน PostgreSQL และเปิดจาก Dashboard ผ่านลิงก์ที่หมดอายุใน 60 วินาทีหลังตรวจสิทธิ์ (2) **Events** สร้าง Scheduled Event ของ Discord (3) **Polls** ใช้ Poll ของ Discord ที่โหวตได้คนละครั้ง (4) **Giveaways** เข้าร่วมได้คนละหนึ่งสิทธิ์ สุ่มครั้งเดียวแบบ atomic มี Reroll/Cancel และจบอัตโนมัติเมื่อมี Worker (5) **Light · Levels** XP จากข้อความพร้อม cooldown ตรวจซ้ำในฐานข้อมูล ยศรางวัล ประกาศเลเวล `/rank` และ leaderboard จาก `member_levels` ที่ไม่แสดงตัวตน (6) **Rays** Custom slash commands สูงสุด 10 คำสั่ง และ Autoresponders สูงสุด 20 กฎ ตอบหรือให้ยศ คำขอสร้างทุกชนิดมี request id และ nonce กันโพสต์ซ้ำ ขยาย `prism.tickets` และ `prism.member_levels` เดิม เพิ่มตาราง transcript และ giveaway ใน schema ส่วนตัว `prism_community` เปิด RLS และ revoke จาก anon/authenticated ผลตรวจด้วย Node 24.23.0: lint, typecheck, build, unit 86 และ integration 49 ผ่าน Worker 18 tests ผ่าน ตรวจ SQL กับ PGlite และหน้าจอ 390/1280px ทุกฟีเจอร์ยังเป็น Needs setup งานถัดไปคือตั้ง Interactions Endpoint และ Member Worker แล้วทดสอบตาม [รายการทดสอบ](docs/HANDOFF.md#wave-2-community)

**3 ธันวาคม 2026 · Wave 1: Moderation และความปลอดภัยของเซิร์ฟเวอร์** (branch `feature/wave1-moderation-safety`) เพิ่ม 5 ส่วนใน Dashboard โดยไม่สร้างตารางใหม่ ค่าตั้งเก็บใน `prism.guilds.settings_json` แยกคีย์ต่อโมดูล เคสและบันทึกเก็บใน `prism.audit_logs` ที่ Activity log อ่านอยู่แล้ว และนับการเข้าจาก `prism_greetings.member_activity` (1) **Moderation cases** บันทึก warn พร้อมเหตุผล ผู้ทำ เวลา และ DM แจ้งสมาชิกได้ Kick/Ban/Timeout จาก Member actions ถูกบันทึกเป็นเคสอัตโนมัติ กรองตามสมาชิก ผู้ทำ และประเภท แบ่งหน้า 20 รายการ (2) **Protected roles** สูงสุด 20 ยศ กันคำสั่งลงโทษจาก Dashboard กัน Raid protection และ sync เป็น `exempt_roles` ของกฎ AutoMod ที่ Prism สร้าง (3) **Refract · Auto roles** ให้ยศสูงสุด 5 ยศตอนเข้า ทันทีหรือหน่วง 1–60 นาที ตรวจลำดับยศและสิทธิ์ของ Prism และผู้ตั้งค่า ปฏิเสธยศที่มีสิทธิ์ดูแล และบันทึกเหตุผลเมื่อให้ไม่ได้ (4) **Raid protection** คะแนนความเสี่ยงจากอายุบัญชี รูปโปรไฟล์ค่าเริ่มต้น และ join burst ตั้งเกณฑ์และการลงโทษ (บันทึก/timeout/kick/ban) มี Emergency lockdown ที่ใช้ Discord invite pause ยกเลิกได้ และหยุดคำเชิญอัตโนมัติเมื่อเกิด burst ได้ (5) **Server logs** ข้อความแก้ไข/ลบ สมาชิกเข้า/ออก เปลี่ยนยศ และเปลี่ยนห้อง ส่งลงห้องที่เลือก มี ignore list ห้อง/ยศ ไม่เก็บเนื้อหาข้อความลงฐานข้อมูล และลบ metadata ตามอายุที่ตั้ง 1–90 วัน Member Worker ส่งต่อเหตุการณ์ใหม่และถือ timer ของ auto role แบบหน่วงเวลา ข้อความในบันทึกต้องเปิด Message Content Intent และ `PRISM_MEMBER_MESSAGE_CONTENT=true` ผลตรวจด้วย Node 24.23.0: lint, typecheck, build, unit 76 และ integration 44 ผ่าน Worker typecheck และ 15 tests ผ่านทั้ง `npm test` และ `node --import tsx --test` ตรวจ SQL ทั้งหมดกับ PostgreSQL (PGlite) ว่า FK, กันเคสซ้ำ, retention, แบ่งหน้า, แยกกิลด์ และ RLS ถูกต้อง ตรวจหน้าจอที่ 390 และ 1280px ด้วยข้อมูลจำลอง ไม่มีส่วนล้น ทั้ง 5 ฟีเจอร์ยังเป็น Needs setup เพราะต้องใช้ Member Worker งานถัดไปคือเชื่อม Member Worker ตาม Wave 0 แล้วทดสอบในกิลด์ทดสอบตาม [รายการทดสอบ](docs/HANDOFF.md#wave-1-moderation-safety)

**3 ธันวาคม 2026 · Wave 0: เตรียมเชื่อม Member Worker** (branch `docs/wave0-member-worker-setup` แก้เอกสารเท่านั้น ไม่มีโค้ดใหม่) ตรวจ `main` และ Production รุ่น `0396678` ตรงกัน Vercel Production ยังไม่มี `PRISM_MEMBER_EVENTS_TOKEN` (ตรวจชื่อคีย์เท่านั้น ไม่ได้อ่านค่า) ทำให้ relay ตอบ 503 และ Welcome/Goodbye/สถิติ join-leave ยังไม่ทำงาน เพิ่มรายการตั้งค่าสำหรับเจ้าของ วิธีรันบนโฮสต์ การตรวจผล และความหมายของ log ใน [คู่มือ Worker](apps/voice-worker/README.md#owner-setup-checklist) พบว่า `compose.yaml` และ `CMD` ของ Dockerfile เริ่มเฉพาะ Music Worker ต้อง override คำสั่งเป็น `node dist/src/member-events.js` และคำสั่ง `node --import tsx --test` ใช้กับ Worker ไม่ได้ในโคลนใหม่เพราะ Worker ไม่มี tsx ให้ใช้ `npm test` แทน ผลตรวจด้วย Node 24.23.0: เว็บ lint, typecheck, build, unit 58 และ integration 39 ผ่าน Worker typecheck, build และ unit 9 ผ่าน PR #1, #2, #4, #7, #8 ยัง mergeable=false และไม่แตะไฟล์ Worker หรือ Welcome งานถัดไปคือเจ้าของเปิด Server Members Intent ตั้ง token บน Vercel แล้ว redeploy เริ่ม Member Worker บนโฮสต์ และทดสอบ join, leave และ DM ในกิลด์ทดสอบ ดู [บันทึกส่งต่องาน](docs/HANDOFF.md#wave-0-member-worker)

**3 ธันวาคม 2026 · Overview บนมือถือแบบกะทัดรัด** (PR #11 merge แล้ว ขึ้น Production รุ่น `0396678` สถานะ Ready) ลดการเลื่อนบนจอต่ำกว่า 640px โดยไม่เปลี่ยนเดสก์ท็อปและ drawer เดิม Server status แสดง Gateway/API คู่กันและตัวเลขสองคอลัมน์ Needs attention ซ่อนคำอธิบายย่อยบนมือถือแต่คงชื่อรายการ สถานะ และลิงก์แก้ไข Quick Setup, Recent changes, Live alert deliveries, Membership activity และ Activity overview แสดงสรุปหนึ่งบรรทัดพร้อมปุ่ม Show/Hide หน้า Overview ที่ 390px สั้นลงจากประมาณ 3,800px เหลือ 1,940px Lint, typecheck, build, unit 58 และ integration 39 ผ่าน ตรวจ Chrome ที่ 320, 390 และ 1280px ไม่มีส่วนล้นหรือ console error งานถัดไปคือลองบนโทรศัพท์จริงหลังล็อกอิน

**3 ธันวาคม 2026 · Overview: Needs attention และสรุปสถานะ** (PR #10 merge แล้ว ขึ้น Production รุ่น `ab34554` สถานะ Ready ตรวจหน้า Dashboard แบบไม่ล็อกอินได้ 200 ยังไม่ได้ตรวจด้วยบัญชีแอดมินจริง) เพิ่มการ์ด Needs attention ที่รวม Gateway, Member Worker, AutoMod, ผู้ให้บริการ Live alerts และสิทธิ์ของ Prism พร้อมลิงก์ไปหน้าที่แก้ได้ เพิ่มผลตรวจยศและสิทธิ์ในหน้า Setup & permissions และแสดงจำนวนปัญหาบน Overview จากโมดูลเดียวกัน แยกกฎลำดับยศออกมาเป็น `lib/dashboard/role-hierarchy.ts` ให้ตัวแก้ Roles/Channels ใช้ร่วมกัน เพิ่ม Recent changes by admins จาก Activity log เดิม และผลส่งล่าสุดรายบัญชีจากคิว `prism_notifications` ตัวเลข Active alerts เปลี่ยนมานับจาก `prism_notifications` เพราะ `neon.social_alerts` เป็น view ของ `prism.social_alerts` ที่ตัวส่งไม่ได้อ่าน การ์ด Members คงตัวเลขประมาณจาก Discord และแสดง joins/leaves 7 วันเมื่อมี relay token ถ้าไม่มีจะบอกว่าต้องตั้งค่าอะไร หน้า Overview ใช้การ์ดนี้แทนรายการ Recent activity เดิม ส่วนหน้า Activity log ยังเหมือนเดิม ผลตรวจในเครื่องด้วย Node 24.23.0: lint, typecheck, build, unit 58 และ integration 39 ผ่าน ตรวจ Chrome ที่ 320, 390 และ 1280px ด้วย Discord จำลองและ PostgreSQL ในเครื่อง ไม่มีส่วนล้นแนวนอน drawer มือถือยังใช้ได้ ข้อมูลแยกตามกิลด์ถูกต้อง ยังไม่ได้ตรวจกับกิลด์จริงหรือบน Preview ที่ล็อกอินแล้ว งานถัดไปคือ review PR แล้วตรวจ Preview ด้วยบัญชีแอดมินจริง ดู [บันทึกส่งต่องาน](docs/HANDOFF.md#overview-needs-attention)

**3 ธันวาคม 2026 · ตรวจระบบก่อนขยาย Dashboard** ตรวจ `main` รุ่น `71fd788` เทียบ Production และ Supabase พบว่ามี Overview, Quick Actions, Recent activity, AutoMod และกราฟสมาชิก 7 วันแล้ว แก้การแสดง Recent activity เมื่ออ่านข้อมูลไม่ได้ ตรวจ build, TypeScript, lint, unit 48, integration 36 และ Worker 9 ผ่าน การส่ง Welcome/Goodbye, สถิติสมาชิกสด และเพลงใน Discord ยังรอทดสอบกับ Worker และกิลด์จริง งานถัดไปคือเชื่อม Member Worker แล้วทดสอบ join, leave และ DM ในกิลด์ทดสอบ ดู [ผลตรวจและลำดับงานที่เสนอ](docs/HANDOFF.md#audit-community-platform)

| ส่วนงาน | ทำแล้ว | งานค้างและขั้นตอนถัดไป |
| --- | --- | --- |
| Dashboard | แยก 21 มุมมองตามหมวด พร้อม Quick Setup และคลัง 47 ฟีเจอร์ ใช้ลิงก์ตรงและกลับไปเลือกเซิร์ฟเวอร์ได้ เพิ่มรายการห้องและบทบาทที่อ่านจาก Discord รวมกับ Embed, Live alerts และ Activity มี Switch server และบัญชี Discord ในแถบข้าง เมื่อเลือกเซิร์ฟเวอร์จะเปิดหน้าจัดการเต็มพื้นที่ในแท็บเดิม บนมือถือมีแถบบนแบบย่อและเมนูเลื่อนด้านข้าง | ล็อกอินด้วยบัญชีที่มีสิทธิ์ Manage Server เพื่อทดสอบข้อมูลและการบันทึกบนเซิร์ฟเวอร์จริง |
| Docs | เพิ่ม 14 หัวข้อแยกหน้า ค้นหัวข้อได้ มีสารบัญในหน้าและลิงก์ย้อนกลับ/ถัดไป | อัปเดตหัวข้อเมื่อมีโมดูลหรือขั้นตอนตั้งค่าใหม่ |
| เพลงหน้าแรก | เครื่องเล่นและคิวเล่นไฟล์บรรเลงต้นฉบับของ Prism สามเพลง มี Play, Pause, Previous, Next และแถบเลื่อนเวลา | Discord voice และข้อมูล Shard สดรอตั้ง Voice Worker และ Lavalink ดู [คู่มือ Worker](apps/voice-worker/README.md) |
| ระบบจัดการชุมชน | ตัวแก้ Embed และตัวตั้งกฎ Live alerts ใช้ระบบเดิม รายการห้องและบทบาทอ่านข้อมูลจริง เพิ่ม Button Roles สำหรับรับและถอดบทบาทด้วยปุ่ม | Emoji Reaction Roles, Invite Tracking และห้องเสียงส่วนตัวอัตโนมัติยังต้องทำส่วนบอทและทดสอบจริง |
| Community (Wave 2) | Tickets + Transcript v2, Events, Polls, Giveaways, Light · Levels และ Rays · Custom commands / Autoresponders ใน Dashboard | ตั้ง Interactions Endpoint และ Member Worker แล้วทดสอบตาม [HANDOFF](docs/HANDOFF.md#wave-2-community) |
| Server tools (Wave 3) | Shards, Profiles + Facets, Chambers, Starboard, Scheduled messages / `/remind`, Auto delete + Slowmode, Staff managers และ Anti-nuke (แจ้งเตือนเป็นค่าเริ่มต้น) | เชื่อม Member Worker ให้ Prism มี Move Members, View Audit Log และ Manage Messages แล้วทดสอบตาม [HANDOFF](docs/HANDOFF.md#wave-3-server-tools) Music control รอ Lavalink |
| Go-live readiness (Wave 4) | Setup & permissions ตรวจ 19 โมดูลกับสิทธิ์ ยศ ห้อง Interactions endpoint, intents และ Member Worker จริง พร้อมวิธีแก้ | เปิดด้วยบัญชีแอดมินในกิลด์ทดสอบแล้วแก้ตามรายการ [HANDOFF](docs/HANDOFF.md#wave-4-readiness) |
| Welcome & Goodbye | แยกข้อความต้อนรับ ข้อความลา และ Welcome DM เลือก preset อังกฤษ/ไทย แก้ข้อความหรือ Embed ใส่ตัวแปร สี รูป Avatar และ Banner พร้อมพรีวิวและบันทึกแยก | เปิด Server Members Intent ตั้ง Relay token บน Vercel และ Member Worker จากนั้นทดสอบด้วยบัญชีเข้า–ออกจริง ดู [คู่มือ Worker](apps/voice-worker/README.md#welcome-goodbye-and-welcome-dms) |
| Anti-spam | Dashboard → Moderation → Anti-spam ตั้ง Spam content และ Mention spam ผ่าน Discord AutoMod จำกัด 1–50 แท็กต่อข้อความและเปิดตรวจ mention raid ได้ กฎเดิมที่สร้างบน Discord แสดงแบบอ่านอย่างเดียว กฎของ Prism ยกเว้น Protected roles อัตโนมัติ | ให้ Prism มี Manage Server ในเซิร์ฟเวอร์ทดสอบ เปิดกฎแล้วลองแท็กเกินเพดานด้วยบัญชีสมาชิก จากนั้นตรวจผลใน Discord AutoMod |
| Moderation และความปลอดภัย (Wave 1) | Moderation cases, Protected roles, Refract · Auto roles, Raid protection พร้อม lockdown และ Server logs ใน Dashboard ใช้ตารางเดิมทั้งหมด | เชื่อม Member Worker แล้วทดสอบในกิลด์ทดสอบตาม [HANDOFF](docs/HANDOFF.md#wave-1-moderation-safety) |
| แจ้งเตือนสด | Dashboard → Live รวม Live alerts & embeds และ Announcement embeds ตั้งข้อความแจ้งเตือนแยกแต่ละบัญชีสำหรับ Twitch, YouTube และ TikTok | เชื่อม EventSub, ตัวตรวจ YouTube หรือตัวส่ง TikTok ตามแพลตฟอร์มที่ต้องการ แล้วทดสอบการส่งในห้องทดสอบ |

**3 ธันวาคม 2026 UTC** แยก Dashboard และ Docs พร้อมเพิ่มเพลงหน้าแรก Vercel Preview Build, lint, unit 45 และ integration 21 ผ่าน ตรวจว่า WAV ทั้งสามมีเสียงและอ่านได้ Production ผ่านแล้ว ตรวจค้นหา Docs และเล่น/เปลี่ยน/พักไฟล์จริงทั้งสามเพลงในเบราว์เซอร์ หน้า Dashboard แสดง Discord sign-in งานต่อคือทดสอบเมนูและข้อมูลหลังล็อกอินด้วยบัญชีแอดมิน สถานะรุ่นล่าสุดดูที่ [Vercel](https://vercel.com/blurdecs-projects/prism-bot)

**3 ธันวาคม 2026 UTC · Dashboard และ Anti-spam** เพิ่มหมวด Moderation, รักษาหมวดเดิมหลัง Discord OAuth และอ่านฐานข้อมูลสถิติเฉพาะ Overview, Activity, Music, Credits และ Tickets ตรวจในเครื่องด้วย production build, typecheck, lint, unit 45 และ integration 31 ผ่าน ตรวจ Production รุ่น [56ab1b2](https://vercel.com/blurdecs-projects/prism-bot/GxUasHJ96MAN2bCvueDvhNRg8gcT) แล้ว คู่มือและ Status ตอบ 200, API ตอบ 401 เมื่อยังไม่ล็อกอิน และปุ่มเข้าสู่ระบบในหน้าหมวดส่งลิงก์กลับถูกต้อง ปรับ Navbar ให้ค้น Anti-spam ได้และรักษาหมวดตอนใช้ Discord popup ด้วย การทดสอบ AutoMod ใช้การตอบกลับ Discord จำลอง ยังรอทดสอบด้วยบัญชีแอดมินและสมาชิกในเซิร์ฟเวอร์จริง ดูขั้นตอนใน [คู่มือ Anti-spam](https://prism-bot-community.vercel.app/docs/anti-spam) และตรวจรุ่นที่ให้บริการล่าสุดใน [Vercel](https://vercel.com/blurdecs-projects/prism-bot)

**3 ธันวาคม 2026 UTC · Welcome & Goodbye และ Live** เพิ่มหมวดข้อความสมาชิกสามหน้า รวมตัวแก้ Embed ไว้ในหมวด Live พร้อมทางแก้ข้อความแยกตามบัญชีผู้ไลฟ์ Apply migration บน Supabase แล้ว ตรวจ RLS และยืนยันว่าบทบาท anon และ authenticated อ่านตารางไม่ได้ ตรวจเว็บ build, lint, unit 48, integration 33 และ Worker 9 ผ่านในเครื่อง ตรวจ [Production db368b9](https://vercel.com/blurdecs-projects/prism-bot/93nP8rYymngLmX5apCbFYiKEmJJR) แล้ว คู่มือและลิงก์เข้าหมวดตอบ 200, API ตั้งค่าตอบ 401 เมื่อยังไม่ล็อกอิน และ relay ตอบ 503 ขณะยังไม่ได้ตั้งค่า การส่งอัตโนมัติรอ Member Worker บนโฮสต์และการเปิด Server Members Intent แล้วทดสอบ join, leave และ DM ในเซิร์ฟเวอร์ทดสอบแยกกัน

**3 ธันวาคม 2026 UTC · หน้าจัดการเซิร์ฟเวอร์แบบกะทัดรัด** เอาแบนเนอร์ในหน้าเซิร์ฟเวอร์ออก ย้ายปุ่มสลับเซิร์ฟเวอร์ขึ้นบนแถบข้าง และย้ายบัญชีพร้อมปุ่ม Sign out ลงท้ายแถบ ลดขนาดหัวหน้าเลือกเซิร์ฟเวอร์ ตรวจ build, lint, unit 48 และ integration 33 ผ่าน และทดสอบเบราว์เซอร์ด้วยบัญชี Discord จำลองที่ 1280 และ 390 พิกเซล ครอบคลุมสลับเซิร์ฟเวอร์ เปลี่ยนหมวด และออกจากระบบจริงบนเครื่องพัฒนา ตรวจ [Production](https://vercel.com/blurdecs-projects/prism-bot/6HjKBraiapfRk7Nv1LSpr54DjrFB) แล้ว หน้าเลือกเซิร์ฟเวอร์แสดงหัวแบบย่อ ลิงก์เข้าหมวด Welcome ยังส่งกลับหมวดเดิม และคู่มือกับ Status ตอบ 200

**3 ธันวาคม 2026 UTC · หน้าจัดการเซิร์ฟเวอร์แยกจากเว็บหลัก** เลือกเซิร์ฟเวอร์จาก Dashboard แล้วเปิดหน้าเต็มพื้นที่โดยใช้ layout แยก ลิงก์เข้าหมวดเดิมยังเปิดได้ ตรวจในเบราว์เซอร์จำลองด้วยบัญชีทดสอบที่ 1280 และ 390 พิกเซล ครอบคลุมเลือกเซิร์ฟเวอร์ เปิดหมวด สลับกลับหน้ารวม และออกจากระบบ ตรวจหน้า Overview ที่ยังไม่มีข้อมูลพร้อม build, lint, unit 48 และ integration 33 ผ่าน ตรวจ [Production](https://vercel.com/blurdecs-projects/prism-bot/DvG1eNbfx3BgMF7mJvSiKYRBJR4Q) แล้ว หน้าเลือกเซิร์ฟเวอร์ใช้ Navbar/Footer ของเว็บหลัก ส่วนลิงก์เข้าหมวด Welcome เปิด layout แยกและส่งกลับหมวดเดิมหลังล็อกอิน

**3 ธันวาคม 2026 UTC · Dashboard บนมือถือ** คุมขนาดโลโก้ Prism และย้ายเมนูหมวดกับบัญชี Discord ลงแผงข้าง เปิดเนื้อหาต่อจากแถบสลับเซิร์ฟเวอร์แถวเดียว รองรับแป้น Escape การคืนโฟกัส และลดแอนิเมชัน Build, lint, unit 48 และ integration 33 ผ่าน ตรวจ Chromium ด้วยบัญชี Discord จำลองที่ 320–844px และเดสก์ท็อป 1280px ขึ้น [Vercel](https://vercel.com/blurdecs-projects/prism-bot/DKpxj6BnLbaLzvMT7AVFZvQMHSSR) แล้ว ตรวจหน้า Dashboard และลิงก์ตรง Activity log บนเว็บจริงก่อนล็อกอิน ยังต้องยืนยันบน iPhone ที่ล็อกอินจริง

**3 ธันวาคม 2026 UTC · รีเสิร์ช Dashboard** เทียบเอกสาร Carl-bot, ProBot, Dyno, Streamcord, Ticket Tool และ Discord กับซอร์สปัจจุบัน ตรวจ `/dashboard` และ `/docs/dashboard` แบบไม่ล็อกอินแล้วได้ HTTP 200 ทั้งคู่ แนะนำให้เริ่ม Quick Setup แบบอ่านสถานะ แล้วปรับ Live alerts ให้เห็นผลส่งรายบัญชี ดู [ผลรีเสิร์ชและเกณฑ์ทดสอบ](docs/DASHBOARD-ROADMAP.md)

**3 ธันวาคม 2026 UTC · Quick Setup และ Feature library** เพิ่ม Overview ตรวจสถานะเบื้องต้นและทางลัดเข้าเครื่องมือ คลังแสดง 45 ฟีเจอร์ใน 6 หมวด มีค้นหาและกรองตามความพร้อม ส่วน Planned เป็นรายการรอหลังบ้าน Build, lint, unit 48 และ integration 33 ผ่าน ทดสอบเบราว์เซอร์ด้วยบัญชีจำลองที่ 320–1280px ขึ้น [Vercel](https://vercel.com/blurdecs-projects/prism-bot/6hjZEzTZHHmTUNNewshyNcnBGSSx) แล้ว ตรวจลิงก์เข้าคลังและเส้นทางกลับหลังล็อกอินจากหน้า Production แบบยังไม่ล็อกอิน งานต่อคือเติมการตรวจจริงใน Quick Setup และจัดการสถานะ Live alerts รายบัญชี [Dashboard Roadmap](docs/DASHBOARD-ROADMAP.md)

**3 ธันวาคม 2026 UTC · Dashboard Upgrade** เพิ่มสถานะ Discord/Gateway, Quick actions, Search, Analytics จากข้อมูลสังเกตจริง, ตัวจัดการ Channels/Roles และ Kick/Ban/Timeout เพิ่ม Live alerts ให้เลือกห้องตามชื่อและดูผลส่งล่าสุดรายบัญชี ใช้ OAuth เดิมและตรวจสิทธิ์ก่อนเขียน Discord Apply migration ของกิจกรรมสมาชิกและคูลดาวน์เปลี่ยนชื่อช่องบน Supabase แล้ว ตรวจ build, lint, unit 48, integration 36 และ Chromium 320–1280px ด้วยการตอบกลับ Discord จำลอง ตรวจ [Vercel ช่วงแรก](https://vercel.com/blurdecs-projects/prism-bot/BQVY3HijWD2A41HQKzFS2Kzrnomf) แล้ว ลิงก์เปิดหมวดถูกต้องและ API ตอบ 401 ก่อนล็อกอิน ส่วน Live alerts ตรวจสถานะจาก PostgreSQL และการเลือกห้องบน Chromium 390px ด้วยข้อมูลทดสอบ ขึ้น [Vercel](https://vercel.com/blurdecs-projects/prism-bot/HvY3kVsZdVTAqxBw9yCkyHj7rpeP) แล้ว ตรวจเส้นทางและการปฏิเสธ API แบบยังไม่ล็อกอิน การทดสอบที่เปลี่ยนข้อมูลจริงยังรอกิลด์ทดสอบ ใช้ [Dashboard Roadmap](docs/DASHBOARD-ROADMAP.md) สำหรับลำดับงานค้างก่อนเปิดโมดูลเพิ่ม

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

## Button Roles

เปิด Dashboard เลือกเซิร์ฟเวอร์ แล้วเปิด **Button roles** เลือกห้องกับบทบาท พิมพ์ข้อความ และกดเผยแพร่ สมาชิกกดรับหรือถอดบทบาทจากข้อความใน Discord ได้ ปิดแผงโดยลบข้อความนั้น

- ผู้ดูแลต้องเข้าถึง Dashboard และจัดการบทบาทที่เลือกได้
- ให้ Prism มีสิทธิ์ **Manage Roles** และวางบทบาทของ Prism เหนือบทบาทที่จะให้สมาชิกเลือก ใช้บทบาทสมาชิกทั่วไปที่ไม่ให้สิทธิ์ดูแลหรือใช้จำกัดสมาชิก
- ปุ่มใช้ Discord Interactions ที่ตั้งค่าอยู่เดิม ระบบตรวจสิทธิ์และลำดับบทบาทใหม่เมื่อกด ทุกปุ่มผูกกับเซิร์ฟเวอร์ บทบาท และการรับหรือถอด การเปลี่ยน `DASHBOARD_SESSION_SECRET` จะทำให้ต้องเผยแพร่แผงเดิมใหม่
- ตรวจ Vercel Preview Build, lint, unit 45 และ integration 24 ผ่าน รวมการทดสอบรับและถอดบทบาทกับ Discord API จำลอง งานต่อคือให้ผู้ดูแลเผยแพร่หนึ่งแผงในห้องทดสอบและใช้บัญชีสมาชิกกดรับและถอดบทบาทจริง

## แจ้งเตือน Twitch

แดชบอร์ดรายเซิร์ฟเวอร์มีตัวแก้ข้อความ สี และตัวแปร พร้อมพรีวิว Discord ในโหมดทดลอง แบบร่างจะอยู่ในเบราว์เซอร์ ตั้งค่าช่อง Twitch ได้สูงสุด 5 ช่องต่อเซิร์ฟเวอร์ Discord

1. เชื่อม Discord OAuth2 ให้ผู้ดูแลเข้าสู่ระบบด้วยบัญชี Discord ของตัวเอง คุณสามารถใช้ OAuth2 เพื่อดูเซิร์ฟเวอร์ที่จัดการได้ก่อนเชื่อมฐานข้อมูล
2. รัน migration [Prism Twitch notifications](supabase/migrations/20261202000100_prism_twitch_notifications.sql) บน Supabase โครงการที่ใช้กับ Prism แล้วตรวจว่า `SUPABASE_DATABASE_URL` เชื่อมโครงการนั้นสำเร็จ
3. ตั้ง `DISCORD_BOT_TOKEN`, `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` และ `TWITCH_EVENTSUB_SECRET` ฝั่งเซิร์ฟเวอร์ ใช้ secret ที่สุ่มและมีความยาว 10–100 ตัวอักษร ASCII สำหรับ EventSub
4. เชิญ Prism เข้าเซิร์ฟเวอร์และมอบสิทธิ์ดูห้อง ส่งข้อความ และฝังลิงก์ให้ห้องรับแจ้งเตือน เมื่อแอดมินบันทึกกฎที่เปิดใช้งาน Prism จะสมัคร Twitch EventSub ที่ `/api/webhooks/twitch`
5. ตั้ง `CRON_SECRET` และตั้ง scheduler เรียก `GET /api/notifications/drain` พร้อม `Authorization: Bearer <CRON_SECRET>` เป็นระยะเพื่อระบายงานและลองส่งซ้ำกรณี Discord ตอบ 429 ใช้ scheduler ที่รองรับความถี่ที่ต้องการ

ตัวแปรที่ใช้ในข้อความ ได้แก่ `{streamer}`, `{twitchLogin}`, `{url}`, `{title}` และ `{game}` Discord จะไม่ส่ง ping จากข้อความในเทมเพลต ระบบจัดเก็บสถานะงานไว้ในฐานข้อมูลและหลีกเลี่ยงการส่งซ้ำเมื่อไม่สามารถยืนยันผลของคำขอ Discord ได้

## แจ้งเตือน YouTube และ TikTok LIVE

หลังล็อกอิน ให้เปิด **Dashboard → เซิร์ฟเวอร์ → Live alerts** แล้วเลือก Twitch, YouTube หรือ TikTok กด **Add account** เพื่อบันทึกได้สูงสุด 5 บัญชีต่อแพลตฟอร์มต่อเซิร์ฟเวอร์ ตั้งห้อง Discord ข้อความ และสีแยกกันได้ เปิดใช้พร้อมกันได้เมื่อเชื่อมต่อครบ ระบบเดิมของ Twitch ใช้การตั้งค่าเดิมได้

- ฐานข้อมูลใช้ [migration สำหรับแจ้งเตือนหลายแพลตฟอร์ม](supabase/migrations/20261203000100_prism_multi_platform_live_alerts.sql) ต่อจาก migration ของ Twitch แล้วรัน [migration สำหรับหลายบัญชี](supabase/migrations/20261203000200_prism_multiple_alert_accounts.sql) เพื่อเก็บกฎเดิมและเพิ่มบัญชีได้
- **YouTube** ตั้ง `YOUTUBE_DATA_API_KEY` ที่จำกัดให้ใช้เฉพาะ YouTube Data API v3 ฝั่งเซิร์ฟเวอร์ ใส่รหัสช่องรูปแบบ `UC…` ในแดชบอร์ด ตั้ง `CRON_SECRET` และให้ scheduler เรียก `GET /api/notifications/drain` พร้อม Bearer token ทุก 5 นาที ตัวตรวจเลือกหนึ่งช่องต่อรอบ มีช่วงพักอย่างน้อย 30 นาทีต่อช่อง และจำกัดการค้นหารวม 80 ครั้งต่อวันตามเวลา Pacific การแจ้งเตือนอาจล่าช้าตามจำนวนช่องและโควตา ตรวจเฉพาะไลฟ์สาธารณะที่เริ่มแล้วในช่วง 2 ชั่วโมงล่าสุด
- **TikTok LIVE** ใช้ตัวเชื่อมต่อเหตุการณ์ LIVE ที่ได้รับอนุญาต ตั้งค่า `TIKTOK_LIVE_RELAY_SECRET` เป็นค่าสุ่ม 64 ตัวอักษร hex ทั้งในตัวเชื่อมต่อและฝั่ง Prism ใช้ชื่อผู้ใช้ TikTok ในแดชบอร์ด ตั้ง scheduler ตัวเดียวกันเพื่อส่งซ้ำเมื่อ Discord ตอบ 429
- **ตัวเชื่อมต่อ TikTok** ส่ง `POST /api/webhooks/tiktok` เป็น JSON โดยมี `type: "live.started"`, `username`, `liveId` (สตริงตัวเลข), `displayName`, `title` และ `startedAt` (เวลา ISO 8601) ตั้ง header `X-Prism-Relay-Signature: t=<Unix seconds>,v1=<hex HMAC-SHA256>` โดยเซ็นข้อความ `timestamp + "." + rawBody` ด้วย secret แบบสตริง ใช้ timestamp ของคำขอใหม่เมื่อ retry และคง `liveId` เดิมไว้ Prism ตอบ 204 หลังบันทึกเข้าคิว
- **เทมเพลต** ใช้ `{streamer}`, `{account}`, `{platform}`, `{title}` และ `{url}` ได้ทั้งสามแพลตฟอร์ม Twitch ยังรองรับ `{game}` และ `{twitchLogin}`

[YouTube search.list](https://developers.google.com/youtube/v3/docs/search/list) · [TikTok Webhook Events](https://developers.tiktok.com/docs/en/webhooks-events)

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
