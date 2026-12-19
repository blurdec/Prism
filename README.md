# Prism

เว็บชุมชนสำหรับบอท Discord พร้อมเดโมเพลง มินิเกมและจัดห้อง คลังการ์ด คู่มือคำสั่ง แดชบอร์ด กระดานอันดับ และสถานะบริการ

[เว็บไซต์ Prism](https://prism-bot-community.vercel.app/)

## สถานะงานและงานค้าง

ทุกบอทและเอเจนต์ที่ทำงานในรีโปนี้ต้องอัปเดตส่วนนี้ก่อนส่งต่องาน ตาม [กติกาการทำงาน](AGENTS.md) ระบุสิ่งที่ทำ งานค้าง การตรวจสอบจริง และขั้นตอนถัดไป เก็บรายละเอียดเพิ่มเติมไว้ใน [บันทึกส่งต่องาน](docs/HANDOFF.md)

**19 ธันวาคม 2026 · `function.md`**

- เพิ่ม [function.md](function.md): รายการทุกฟังก์ชันที่บอทควรมีเมื่อเสร็จสมบูรณ์ (21 หมวด รวมรายละเอียดแหล่งเพลง การค้นหา และกติกาที่ใช้กับทุกฟังก์ชัน) เขียนเป็นสเปกล้วน ไม่มีสถานะหรือประวัติงาน · เอกสารอย่างเดียว ไม่ได้รันเทสต์

**19 ธันวาคม 2026 · รวมรายการฟีเจอร์ที่เจ้าของอยากได้**

- เพิ่ม [docs/FEATURE-WISHLIST.md](docs/FEATURE-WISHLIST.md): ทุกฟีเจอร์ที่ขอหรือเลือกตั้งแต่ 7 ธ.ค. พร้อมสถานะ (ทำแล้ว / รอยืนยันใน Discord / ยังไม่ทำ / ตัดออก) และสิ่งที่เจ้าของต้องทำเอง · เอกสารอย่างเดียว ไม่ได้รันเทสต์

**18 ธันวาคม 2026 (ต่อ) · YouTube เล่นไม่ออก, แผงห้องเพลงเป็น "กำลังเล่น", หน้า Overview แบบสรุป**

- สาเหตุเสียงเงียบ (จาก snapshot Production): ค้นเจอแต่ stream YouTube โหลดไม่ได้ (youtube plays 1 / failures 2) → คิวว่าง → บอทออกหลังว่าง 30 วินาที
- Lavalink: เพิ่ม client `TVHTML5_SIMPLY`, `MWEB` และ `remoteCipher` (ค่าเริ่มต้น public `cipher.kikkia.dev`, เปลี่ยนได้ด้วย `YOUTUBE_CIPHER_URL`) · OAuth แบบเลือกเปิด (`YOUTUBE_OAUTH_ENABLED`, `YOUTUBE_REFRESH_TOKEN`; ใช้บัญชี Google สำรอง) ส่งผ่าน `compose.yaml` และอธิบายใน `.env.example`
- Worker: แผงห้องเพลง (ข้อความแรกที่ `/setup` สร้าง) เปลี่ยนเป็น "▶ กำลังเล่น" พร้อมปกเพลงใหญ่ ชื่อเพลง ศิลปิน ความยาว คนขอ และคิวถัดไป 5 เพลง; ว่างแล้วกลับเป็นแบนเนอร์
- เว็บ: หน้า Overview มีการ์ด "ภาพรวมเซิร์ฟเวอร์" (ความพร้อมโมดูล + ชิปลิงก์, สมาชิก/ออนไลน์/Ticket ที่เปิด/บูสต์, รายการ "ต้องจัดการ": Ticket รอ staff, giveaway ใกล้จบหรือหมดเวลาแต่ยังไม่ประกาศ) · `lib/dashboard/overview-todo.ts`, `components/dashboard/overview-snapshot.tsx`
- ตรวจ: web tsc, lint, unit 317/317, build ผ่าน · เดินทุกหน้าแดชบอร์ด 122 รายการ (61 view × จอคอม/มือถือ) ผ่าน 110, อีก 12 เป็นรูปจาก `cdn.discordapp.com`/`example.com` ที่เครือข่ายเครื่องตรวจบล็อก · Worker typecheck + 72/72 · `docker compose config` ส่งตัวแปร YouTube ถูก · ยังไม่ได้ลองเล่นเพลงจริง (Lavalink อยู่บน Mac ของเจ้าของ)
- ถัดไป: เจ้าของ `git pull && docker compose --profile lavalink up -d --build --force-recreate` แล้วขอเพลง ถ้ายังเงียบ ส่ง `docker compose --profile lavalink logs --tail=80 music lavalink`; ถ้าขึ้น "Sign in to confirm you're not a bot" ให้เปิด OAuth ตาม `.env.example`

**18 ธันวาคม 2026 · เพลงไม่มีเสียงแล้วบอทออกเอง และการ์ด "กำลังเล่น" ใหม่**

- อาการจากเจ้าของ: ขอเพลงจาก Spotify ในห้องเพลง บอทขึ้นการ์ด "กำลังเล่น" แต่ไม่มีเสียง สักพักออกจากห้องเอง · Production 13:24 UTC (2 นาทีหลังขอเพลง): Lavalink `ready`, ค้น YouTube/SoundCloud `ok` แต่ไม่มีการเล่นหรือความล้มเหลวที่นับได้ (`plays 0, failures 0`) จึงยังไม่รู้สาเหตุแน่ชัด: เพลงอาจโหลด stream ไม่ได้ หรือเสียงต่อ Discord ไม่ติด ต้องดู log ของ `music` และ `lavalink` บน Mac
- Worker: เพลงที่ค้นเจอแต่เล่นไม่ได้ (`loadFailed`) ลองหาเพลงเดียวกันจาก SoundCloud ด้วยชื่อ+ศิลปินอีก 1 ครั้งก่อนข้าม (`soundcloudAlternative` ใน `lavalink.ts`, `retryOrSkip` ใน `index.ts`) · `trackError` เขียนเหตุผลจาก Lavalink ลง log (`Lavalink could not play a … track: …`)
- การ์ด: ห้องเพลง (`requestCard`) และการ์ด `/play` บนเว็บ (`musicCardEmbed`) ใช้หน้าตาเดียวกัน: avatar Prism, ชื่อเพลงใหญ่, ศิลปินตัวหนา · ความยาว, ผู้ขอ, ปกเพลงภาพใหญ่ (ไม่มีปกใช้แบนเนอร์ Prism Music), footer บอกวิธีเพิ่มคิว
- ตรวจ: Worker typecheck + 72/72 (เพิ่มเทสต์ SoundCloud สำรอง) · web tsc, lint, unit 313/313, integration 139 ผ่าน 40 ข้าม (ต้องมี DB) · `music.integration.ts` 6/6 · ยังไม่ได้ลองใน Discord จริง
- ถัดไป: เจ้าของ `git pull && docker compose up -d --build` แล้วขอเพลงอีกครั้ง ถ้ายังเงียบ ส่ง `docker compose logs --tail=60 music lavalink` เพื่อดูว่าติด stream หรือ voice (เช่น `Prism Discord voice closed (code …)`)

**14 ธันวาคม 2026 · ตรวจทุกฟีเจอร์ที่เข้าถึงได้ และแก้ `/ban` คนที่ออกจากเซิร์ฟเวอร์แล้ว**

- แก้: `/ban` (และแบนจากแดชบอร์ด) ปฏิเสธผู้ใช้ที่ออกจากเซิร์ฟเวอร์ไปแล้วด้วยข้อความเรื่องยศ ทั้งที่ Discord แบนด้วย user ID ได้ ตอนนี้แบนได้และบันทึกเคส · `/kick` `/timeout` `/untimeout` กับคนที่ไม่อยู่แล้วตอบ "สมาชิกคนนี้ไม่อยู่ในเซิร์ฟเวอร์" · เจ้าของเซิร์ฟเวอร์ Prism และตัวผู้สั่งยังห้ามเหมือนเดิม (`lib/dashboard/discord-resources.ts`, เทสต์ใน `tests/discord-resources.integration.ts` ที่ fail กับโค้ดเดิม)
- ในเครื่อง: lint, typecheck ผ่าน · unit 313/313 · integration 179/179 · Worker 73/73 (รวมเทสต์ฐานข้อมูล) · build ผ่าน · Postgres 17 ใหม่ (fixture + migration ทั้ง 44 ไฟล์) · ระบบจำลอง: sweep 86 คำสั่ง ok 69 อีก 17 เป็นคำสั่งเพลง/TTS/focus ที่ต้องมี Music Worker ใน Discord จริง · แดชบอร์ดครบ 61 หน้าใน browser ไม่มี API ล้มเหลวหรือข้อความ error
- Production (อ่านอย่างเดียว): หน้าเว็บ 18 หน้า + คู่มือ 19 หน้า + sitemap/robots ตอบ 200, `/invite` ส่งไป Discord (`/plans/review` 404 เฉพาะเจ้าของตามที่ตั้งใจ) · API 61 route ไม่มี 5xx เมื่อไม่ login (`/api/webhooks/tiktok` 503 เพราะ relay TikTok ยังไม่ได้ทำ แดชบอร์ดบอกอยู่แล้ว) · คำสั่งที่ลงทะเบียนใน Discord ตรงกับโค้ด: global 12, เซิร์ฟเวอร์ทดสอบ 29 · token ของ Member Worker ผ่านทั้ง 3 webhook · community-tick 200 ทุกงาน · Lavalink: ค้น YouTube/YouTube Music/SoundCloud, ลิงก์ YouTube/SoundCloud/Spotify (หาเพลงจากหน้า Spotify เพราะยังไม่ใส่ key), TTS ไทย/อังกฤษ โหลดได้ทั้งหมด
- พบ: อีกเซิร์ฟเวอร์หนึ่งที่ไม่มีการตั้งค่าใน `prism.guilds` ยังมีคำสั่งรุ่นเก่า 17 คำสั่ง (`/gacha` `/inventory` และ `/ping` `/help` ซ้ำกับ global) ใช้แล้วตอบว่า "ไม่รองรับ" หรือ "เพลงปิดอยู่" ไม่พัง · เจ้าของอนุญาตให้ลบ: ลบ 16 คำสั่งสำเร็จ (Discord ตอบ 204 ทุกคำสั่ง) เหลือ `/setup` ตามที่ `syncGuildCommands` เก็บไว้ · ลบจากใน container `music` เฉพาะเซิร์ฟเวอร์ที่ไม่มีแถวใน `prism.guilds` และเฉพาะ 16 ชื่อที่พบ
- Deploy: push `7b13776` → Vercel success · 07:58 UTC `/api/status` เว็บ, interactions, ฐานข้อมูล, Lavalink `up`, shard live 5 เซิร์ฟเวอร์, `music.queue` ok · `/api/discord/interactions` ไม่มีลายเซ็น → 401 · ยังไม่ได้ลอง `/ban` กับคนที่ออกไปแล้วใน Discord จริง
- ยังทดสอบไม่ได้จากเครื่องนี้: เล่นเสียงจริงในห้องเสียง, ปุ่ม/คำสั่งจากสมาชิกจริง, คำขอเพลงที่ตอบ `done` บน Production (Worker insert คำขอเองไม่ได้ และ Supabase connector ไม่เห็นโปรเจกต์ Prism), รายการทดสอบใน Claude Sheet (บัญชีนี้ไม่เห็นเอกสาร)

**14 ธันวาคม 2026 · คำสั่งเพลงจากแดชบอร์ดไม่ถึงบอท: รหัสฐานข้อมูลของ Music Worker ผิด และแดชบอร์ดไม่บอก**

- พบโดยส่งคำขอ `queue` แบบ dashboard (อ่านอย่างเดียว) เข้า `prism.music_commands` จากใน container: ฐานข้อมูลตอบ `28P01 password authentication failed` · log ของ Music Worker ขึ้นข้อความเดียวกันทุก 1.5 วินาทีตั้งแต่ติดตั้งใหม่ คำสั่งจากแดชบอร์ด, `/play`, `/tts` จึงไม่มีใครรับ ทั้งที่ `/api/status` บอก live และ Lavalink `up` (รายงานก่อนหน้าที่ว่า "ไม่มีข้อผิดพลาดหลังรีสตาร์ต" ผิด เพราะ `docker compose logs --since <StartedAt>` คืนค่าว่าง)
- Worker: `createQueueHealth()` ใน `music-queue.ts` เป็น `failing` เมื่อ claim ล้มเหลว 3 ครั้งติด ส่งเฉพาะ error code (เช่น `28P01`) ไปกับรายงาน shard (`music.queue`) · เว็บ: `parseShardSnapshot` อ่าน `queue` (ค่าเสียถูกทิ้ง ไม่ปฏิเสธทั้งรายงาน) · หน้า Status: Lavalink `down` เหตุผล `worker-queue` (ไทย/อังกฤษ) · `/api/status` ไม่ส่ง error code และ `reach` (`publicShardReport`) · ความพร้อม → Music และ TTS: "Music requests reach the Music Worker" บอกวิธีแก้ตาม code (รหัสผิด/ผู้ใช้ผิด/ต่อไม่ได้/ไม่มีตาราง)
- ตรวจ: web lint, typecheck ผ่าน · unit 313/313 · Worker 71 ผ่าน 1 ข้าม (ต้องมี Postgres จริง) · `next build` ผ่าน · ยังไม่ได้ deploy/ตรวจบน Production ดูบรรทัดล่าง
- `SUPABASE_DATABASE_URL` บน Vercel เป็น Sensitive อ่านค่าไม่ได้ จึงให้ Music Worker มี login ของตัวเอง: migration `20261214000100_prism_music_worker_login.sql` สร้าง role `prism_music_worker` (NOLOGIN, จำกัด 10 connection) ให้สิทธิ์เฉพาะ `prism.music_commands` (select/update/delete), `prism.music_playlists`/`prism.guilds` (select), `prism_community.activity_daily` (select/insert/update) พร้อม RLS policy ของ role นี้ · `apps/voice-worker/music-database-login.sh` สุ่มรหัส คัดลอกคำสั่ง `alter role … login password` ไปวางใน Supabase SQL Editor ทดสอบ login จากใน Docker แล้วบันทึกและรีสตาร์ต music · readiness (28P01/28000/XX000) ชี้ไปที่สคริปต์นี้
- ตรวจเพิ่ม: Postgres 17 ใน Docker (fixture + migration ทั้งหมด) ผ่าน · Worker 73/73 รวมเทสต์ใหม่ `tests/music-worker-login.test.ts` (ใช้ `sqlMusicQueueStore` และ `countActivity` จริงด้วย role นี้ และถูกปฏิเสธ 42501 เมื่อ insert คำสั่ง, แก้ guilds, ลบ playlist, อ่าน audit_logs) · integration 178/178 · สคริปต์ทดสอบปลายทางกับ DB ทดสอบ (กด Enter ก่อนรัน SQL → ไม่บันทึก; หลังรัน → บันทึกและล้าง clipboard)
- Production: push `28138b7` → Vercel build ผ่าน (migration ลงพร้อม build) · เจ้าของรัน SQL ใน Supabase SQL Editor ("Success. No rows returned") แล้วกด Enter ใน `./music-database-login.sh`: login ผ่าน Supavisor (`prism_music_worker.<ref>`, พอร์ต 6543) สำเร็จจากใน container, บันทึก `.env` (สำรองเป็น `.env.before-music-login`) และรีสตาร์ต music ด้วย image ใหม่
- ตรวจจริง 07:34 UTC: log ของ music หลังรีสตาร์ตไม่มี `28P01`/`28000`/`XX000` · `/api/status` → `shards.mode: live`, 1 shard ต่ออยู่, 5 เซิร์ฟเวอร์, `music.queue.state: ok` (claim สำเร็จทุก 1.5 วินาที), Lavalink `ready`, YouTube/SoundCloud search `ok`
- ยังไม่ได้ทดสอบ: คำขอเพลงจริงที่ถูก claim แล้วตอบ `done` บน Production (Worker ไม่มีสิทธิ์ insert คำขอเอง และ Supabase connector ของเครื่องนี้ไม่เห็นโปรเจกต์ Prism) ทดสอบเส้นทางนี้แล้วเฉพาะกับ Postgres ทดสอบ · ถัดไป: เจ้าของใช้คำสั่งเพลงหนึ่งครั้งใน Discord หรือปุ่มในหน้า Music ของแดชบอร์ด แล้วดูว่าบอทตอบ

**14 ธันวาคม 2026 · บอทออฟไลน์: ติดตั้ง Worker ใหม่บน Mac และ setup.sh ถามซ้ำเมื่อคำตอบผิด**

- อาการ: เว็บ, Interactions และฐานข้อมูลขึ้น แต่ `/api/status` → Lavalink `down` (`worker-offline`) รายงานสุดท้ายจาก Worker 03:34 UTC สาเหตุ: Docker Desktop ปิดอยู่ ไม่มี container/image ของ Prism เหลือ และโฟลเดอร์ Prism ถูก clone ใหม่ 13:24 จึงไม่มี `apps/voice-worker/.env` (Docker Desktop ตั้งไม่ให้เปิดเองตอน login)
- `setup.sh`: คำตอบที่ผิดถามซ้ำแทนการออกทั้งสคริปต์ (เดิมพิมพ์ connection string ผิดแล้วต้องเริ่มใหม่ทั้งหมด) ตัด quote/ช่องว่าง/`Bot `/`psql ` ตรวจรูปแบบ token, `[YOUR-PASSWORD]`, เว็บแทน `postgresql://` และลองต่อ Lavalink node ของตัวเองก่อนบันทึก (`/v4/info`) · แดชบอร์ด → ความพร้อม: ข้อความ Worker ออฟไลน์บอกขั้นตอนจริง (เปิด Docker Desktop + `docker compose up -d`, clone ใหม่ให้รัน `./setup.sh`, token/Tailscale/Lavalink ในเครื่อง) · คู่มือ `apps/voice-worker/README.md` → When the bot goes offline
- Mac เจ้าของ: เปิด Docker Desktop · เจ้าของรัน `./setup.sh` ใหม่ แล้วใส่ token เดิมจาก Vercel แทน token ใหม่ (ไม่ต้องแก้ Vercel/redeploy) · node Lavalink ของตัวเองบน Tailscale ตอบ ping แต่ปฏิเสธพอร์ต 2333 จึงเปลี่ยน `.env` ไปใช้ Lavalink ใน compose (สำรองคำตอบเดิมไว้ที่ `.env.before-local-lavalink`)
- ตรวจ: web lint, typecheck ผ่าน · unit 309/309 (เพิ่มเทสต์ข้อความ Worker ออฟไลน์ใน `tests/readiness.test.ts`) · `setup.sh` ทดสอบด้วยค่าปลอมทุกกรณีผิดในโฟลเดอร์ชั่วคราว · Production: 06:52 UTC `/api/status` → `shards.mode: live`, Lavalink `up`, 5 เซิร์ฟเวอร์, log ของ Worker ไม่มีคำขอถูกปฏิเสธ
- Mac ค้างราว 13:52–13:56 และถูกรีสตาร์ต (ไม่มี panic report หรือคำเตือนหน่วยความจำ ไม่ทราบสาเหตุแน่ชัด) ระหว่างนั้น Music Worker ได้ `QUERY_TIMEOUT` ตอน claim คิว `/music` และ Members ส่ง giveaway check ไม่ถึง ทั้งหมดอยู่ในช่วงค้างเท่านั้น
- หลังรีสตาร์ต: จำกัด Docker Desktop เป็น 4 CPU / 4 GB ตามที่เจ้าของอนุญาต (`settings-store.json`, สำรองเป็น `.before-limits`) · เจ้าของ **ไม่ให้** เปิด start-at-login: หลังรีสตาร์ต Mac ต้องเปิด Docker Desktop เอง · Worker ทั้งสามใช้ RAM รวม ~555 MB · 07:00 UTC `/api/status` live, Lavalink `up`, 5 เซิร์ฟเวอร์ · 3 นาทีหลังเริ่มไม่มีข้อผิดพลาดใน log (คิว `/music` poll ทุกวินาที, community-tick 3 ครั้งผ่าน token เดิม)
- ยังไม่ได้ทดสอบ: กดปุ่มเพลงจากแดชบอร์ดและเล่นเสียงจริง (ต้อง login Discord ของเจ้าของ) · node Lavalink ของเจ้าของบน Tailscale ยังไม่เปิดพอร์ต 2333 · ยังไม่ได้ commit/push

**14 ธันวาคม 2026 · เปิดโมดูลในเซิร์ฟเวอร์ทดสอบและแก้การลงทะเบียนคำสั่ง**

- เปิด Tickets ผ่าน `/ticket open` โดยไม่เผยแพร่แผง เปิด Moderation, Chambers และ Invite Tracking ในเซิร์ฟเวอร์ทดสอบเท่านั้น ตรวจการลงทะเบียนจริง 12 คำสั่งส่วนกลางและ 29 คำสั่งเซิร์ฟเวอร์
- จำกัดจำนวนการเขียนคำสั่งพร้อมกันและลองใหม่เมื่อ Discord จำกัดคำขอระยะสั้น ปรับ Music Worker ให้ใช้ transaction pool แบบเดียวกับเว็บและเปลี่ยนการเชื่อมต่อก่อนดึงคิวเมื่อหยุดนาน
- ผ่าน lint, typecheck, build, unit 308, integration 178, Worker 71 และติดตั้ง Worker บน Mac แล้ว ทดสอบจริง `/case list`, `/invites`, `/ticket open`, Claim, Close และรีเฟรชคิวว่าง ยังต้องตรวจหลัง Mac พักจริงและทดสอบหลายบัญชี เจ้าของจัดลำดับยศเอง ดู HANDOFF

**13 ธันวาคม 2026 · Worker หลังเครื่องตื่น และ Dashboard**

- Music เปลี่ยนชุดการเชื่อมต่อเมื่อหลุด คำสั่งที่อาจถูกดึงไปแล้วและยอดสะสมจะไม่ถูกสั่งซ้ำ ส่วน Members ใช้ API เว็บ จึงแก้การอ่านข้อมูลก่อนทำงานที่ API และการต่อกลับของตัวส่งเหตุการณ์
- Live alerts → ส่งข้อความทดสอบจากบัตรแต่ละบัญชี ยืนยันห้องที่บันทึกไว้ ปิด mentions และเก็บผลทดสอบแยกจาก LIVE · Music → Live player → โหลดคิวล่าสุด → ปรับความดัง 0–100% · Activity log กรองตามประเภท ช่วงเวลา ผู้ทำ และย้อนไปหน้าก่อนหน้าได้ · Discord channels → จัดการห้อง → แก้สิทธิ์บทบาทเฉพาะห้อง
- ตรวจในเครื่องผ่าน lint, typecheck, build, unit 308, integration 177, Worker 69 รวมทดสอบตัดการเชื่อมต่อ PostgreSQL ระหว่าง query · ทดสอบ UI กับ Discord จำลองที่ 1440/390 px ครบ 5 หน้า · อัปเดต Docker บน Mac แล้วทั้งสอง Worker เชื่อม Gateway ได้
- Claude Sheet ตอนตรวจมี 52 ข้อ ผ่านจริง 1 ผ่านจำลอง 23 ยังไม่ทดสอบ 28 ไม่ผ่าน 0 · ยังต้องตรวจหลังพักเครื่องจริง ฟังเพลงและปรับระดับเสียง ส่งทดสอบ และเปลี่ยนสิทธิ์ในห้องทดสอบจริง ดูรายละเอียดใน HANDOFF

**12 ธันวาคม 2026 · งานตามเวลาทุกนาทีจากฐานข้อมูล (pg_cron)** (commit บน `main`)

- ปัญหา: GitHub Action `community-tick` ตั้งไว้ทุก 5 นาที แต่รันจริงห่างกัน 9–15 ชั่วโมง (7 ครั้งตั้งแต่ 8 ธ.ค.) งานตามเวลา (giveaway, `/remind`, ข้อความตั้งเวลา, ยศชั่วคราว, วันเกิด, auto delete, แจ้งเตือนไลฟ์) จึงทำงานเฉพาะตอน Member Worker บน Mac เปิดอยู่
- แก้: migration `supabase/migrations/20261212000100_prism_database_scheduler.sql` สร้างตาราง `prism_status.scheduler` (secret 64 ตัวสุ่มในฐานข้อมูล ไม่มีในไฟล์ใด, URL ปลายทาง, เวลาที่เรียกล่าสุด; RLS เปิด revoke anon/authenticated/service_role) และถ้ามี `pg_cron` + `pg_net` จะตั้ง job `prism-community-tick` เรียก `POST /api/webhooks/community-tick` ทุกนาที คำสั่งใน job อ่าน secret ตอนรัน จึงไม่มี secret ใน `cron.job`/`cron.job_run_details` · ฐานข้อมูลที่ไม่มี extension (เครื่อง local/เทสต์) ได้แค่ตาราง
- เว็บ: route รับ secret นี้ (เทียบแบบ timing-safe) และบันทึกเวลาที่เรียก (`lib/community/database-scheduler.ts`) · GitHub Action, Member Worker และ `CRON_SECRET` ยังใช้ได้ งานแต่ละอย่าง claim งานเองจึงไม่ซ้ำ
- แดชบอร์ด → ความพร้อม: "Timed jobs every minute (database scheduler)" เมื่อ pg_cron เรียกภายใน 3 นาที · ถ้าไม่มีทั้ง scheduler และ Worker เป็นสีเหลือง บอกให้ redeploy (ยังไม่มี migration) หรือเปิด Supabase → Integrations → Cron ดู job `prism-community-tick` (เดิมขึ้นสีเขียวเสมอแม้ไม่มีอะไรรัน) · Giveaways ใช้เงื่อนไขเดียวกัน
- ตรวจ: ทดลอง migration บน Supabase Production ใน transaction แล้ว rollback (job ถูกสร้าง, secret 64 ตัว, ตรวจหลัง rollback ไม่เหลือตาราง/extension) · migrate.ts กับ Postgres 17 ในเครื่อง (ไม่มี pg_cron) ผ่าน · lint, typecheck ผ่าน · unit 308/308 · integration 176/176 (เพิ่ม `tests/database-scheduler.integration.ts`: secret ผิด 1 ตัว/ตัวพิมพ์ใหญ่ถูกปฏิเสธ, ไม่บันทึกการเรียกที่ถูกปฏิเสธ, running/stale/missing) · build ผ่าน
- ตรวจบน Production หลัง deploy `57243fc` (Vercel READY): build ลง migration แล้ว · `cron.job` มี `prism-community-tick` · `cron.job_run_details` succeeded 3/3 · `net._http_response` ได้ 200 ทั้ง 3 ครั้ง · `prism_status.scheduler.last_called_at` อัปเดตแล้ว
- ไม่ได้ push: แก้คอมเมนต์ใน `.github/workflows/community-tick.yml` (บอกว่าเป็นตัวสำรอง) เพราะ token ไม่มีสิทธิ์ `workflow` ไม่กระทบการทำงาน
- วิธีตรวจซ้ำ: `select status, count(*) from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'prism-community-tick') group by 1` และ `select status_code, count(*) from net._http_response group by 1` (ต้องเป็น 200 ไม่ใช่ 401)
- ถัดไป: ถ้าย้ายโดเมน ให้แก้ `update prism_status.scheduler set target_url = 'https://<โดเมน>/api/webhooks/community-tick'` · เจ้าของยังทดสอบตามรายการใน Claude Sheet ได้ตามเดิม (ข้อ giveaway/เตือนความจำ/ข้อความตั้งเวลาไม่ต้องพึ่ง Mac แล้ว)

**12 ธันวาคม 2026 · ทดสอบทุกคำสั่งในระบบจำลอง แก้ข้อความภาษาอังกฤษ และเขียนผลลงรายการทดสอบ** (commit บน `main`)

- ระบบจำลอง (Postgres ในเครื่องแยกจาก Production + `fake-discord` + `next start` จากโค้ดล่าสุด): sweep 86 คำสั่ง ok 71 · อีก 15 (`/play` `/queue` `/skip` `/pause` `/resume` `/stop` `/shuffle` `/clear` `/volume` `/join` `/leave` `/tts *` `/focus start`) ต้องมี Music Worker ใน Discord จริง
- แก้ sweep: เดิมไม่ส่ง `/ticket` และ `/voice` เลย เพราะไม่ได้เลือกหมวด ticket และห้อง lobby (parser ปิดโมดูลไว้) · `fake-discord` ตอบ `GET /guilds/:id/voice-states/:user` เป็น 404 code 10065 เหมือน Discord (เดิม 404 ไม่มี code ทำให้ `/voice claim` ตอบว่าตรวจไม่ได้)
- แก้ข้อความที่ตอบภาษาอังกฤษทั้งที่ค่าเริ่มต้นเป็นไทย: `/remind *` และ `/profile *` (`reminderText()`, `profileText(..., locale)` ใน `lib/community/tools.ts`), `/temprole` (`thaiTimedRoleProblem()` ใน `lib/community/birthdays.ts`), `/setup` (`lib/discord/music-setup.ts`) · เทสต์ `tests/tools.test.ts`, `tests/music-setup.integration.ts`
- worker: test `catalog validates headers...` เทียบกับ `realpath` (macOS `/var` → `/private/var`) ตอนนี้ 64/64
- ตรวจ: web lint, typecheck ผ่าน · unit 307/307 · integration 175/175 (Postgres 17 ในเครื่อง) · build ผ่าน · worker 64/64 · ยังไม่ได้ deploy ตรวจบน Production
- ผลรายข้อเขียนใน Claude Sheet "Prism · รายการทดสอบใน Discord จริง": ผ่านจริง 1 (หน้าสถานะ), ผ่านในระบบจำลอง 25, ยังต้องทดสอบใน Discord จริง 26 (เพลง/TTS, เหตุการณ์จาก Gateway, งานตามเวลา, ข้อที่ต้องใช้บัญชีที่สอง)
- ถัดไป: เจ้าของทดสอบข้อ "ยังไม่ทดสอบ" ในเซิร์ฟเวอร์ทดสอบ แล้วเอเจนต์แก้ข้อที่ไม่ผ่าน

**12 ธันวาคม 2026 · ตรวจสถานะทุกฟีเจอร์และรายการทดสอบใน Discord จริง** (ไม่แก้โค้ด)

- Production (`/api/status`): เว็บ, interactions, ฐานข้อมูลขึ้น (เว็บตอบ ~1.3 วินาที = degraded) · Lavalink `up` YouTube/SoundCloud `ok` จากรายงานของ Worker · Member/Music Worker รันบน Mac เจ้าของ
- ยังไม่ทำงาน: งานตามเวลาพึ่ง Mac (GitHub Action ไม่สม่ำเสมอ) · Vercel ยังไม่มี `TIKTOK_LIVE_RELAY_SECRET`, `PRISM_PRIVACY_CONTACT_EMAIL`/`PRISM_SUPPORT_DISCORD_URL`, `PRISM_PROMPTPAY_ID`/`PRISM_OWNER_IDS`, `STATUS_HISTORY_URL` (ตรวจชื่อตัวแปรเท่านั้น) · Kick alerts ยังไม่ทำ · เซิร์ฟเวอร์เจ้าของเปิดแค่โมดูลเพลง
- รายการทดสอบ 52 ข้อ (คำสั่งจาก `scripts/local/list-commands.ts` + โมดูลจาก `lib/dashboard/readiness.ts`) อยู่ใน Claude Sheet ส่วนตัวของเจ้าของ "Prism · รายการทดสอบใน Discord จริง" มีแท็บเตรียมก่อนเริ่มและคอลัมน์ผล/ข้อความ error
- ถัดไป: เจ้าของทดสอบตามตาราง แล้วเอเจนต์อ่านข้อที่ "ไม่ผ่าน" มาแก้ ต่อด้วย scheduler สำรอง (ข้อ 2 ที่เสนอไว้)

**12 ธันวาคม 2026 · SoundCloud เล่นผ่านปลั๊กอิน Soundy** (commit บน `main`)

- สาเหตุ: SoundCloud เปลี่ยนสตรีมเป็น HLS AAC แต่ Lavaplayer 2.2.6 ใน Lavalink 4.2.2 ไม่รองรับ (`Did not detect any supported formats`, lavaplayer #189/#204 ยังเปิด) เจ้าของเลือกใช้ปลั๊กอิน Soundy 1.1.1 (`lpaiu-cs/soundy-plugin`, MIT) แบบล็อก SHA-256
- `apps/voice-worker/lavalink/plugins-folder.sh` (ทั้งสอง compose ใช้ร่วมกัน แทน `chmod` เดิม): เปิดสิทธิ์โฟลเดอร์ปลั๊กอิน ดาวน์โหลด Soundy จาก GitHub release ตรวจ SHA-256 ลบ jar รุ่นเก่า ถ้าดาวน์โหลดหรือ hash ไม่ผ่าน Lavalink ยังเริ่มได้แต่ SoundCloud ปิด · `application.yml`: `soundcloud: false` + `plugins.soundy.enabled: true`
- ตรวจ jar ก่อนใช้: hash ตรงกับที่ GitHub ประกาศ มีแค่คลาสของ Soundy ติดต่อเฉพาะโดเมน SoundCloud ไม่มีโค้ดรันคำสั่ง เขียนไฟล์ หรือโหลดคลาสเพิ่ม
- แดชบอร์ด: คำแนะนำแก้ SoundCloud ใน `lib/dashboard/readiness.ts` ชี้ไปที่ Soundy (เทสต์ใน `tests/readiness.test.ts`) · คู่มือ `apps/voice-worker/README.md` อธิบายการติดตั้งบน node ของตัวเองและการอัปเดตรุ่น
- ตรวจจริงบน Mac เจ้าของ (ทั้งสองตัว): `/v4/info` มีปลั๊กอิน `soundy 1.1.1` · `scsearch:lofi` 10 ผล · ลิงก์ SoundCloud โหลดได้ · YouTube และ Spotify ยังผ่าน · รันซ้ำขึ้น "already installed" · hash ผิดไม่ติดตั้ง · Music Worker ต่อ Lavalink ใหม่แล้ว
- เทสต์: web lint ผ่าน · typecheck ผ่าน (ต้อง `npm install` เพราะเครื่องยังไม่มี `qrcode`) · unit 306/306 · worker 63/64: ข้อที่ไม่ผ่านคือ `catalog validates headers...` เพราะ macOS ใช้ `/private/var` แทน `/var` ไม่เกี่ยวกับงานนี้
- ยังไม่ได้ทดสอบ: เล่นเสียง SoundCloud จริงในห้อง Discord (issue #203 เคยโหลดได้แต่เล่นไม่ได้ Soundy บอกว่าแก้แล้ว)
- ถัดไป: เจ้าของลอง `/play` ด้วยลิงก์ SoundCloud และ Spotify ในห้องเสียง แล้วดูแดชบอร์ด → ความพร้อม → Music ว่า SoundCloud ผ่าน

**12 ธันวาคม 2026 · Lavalink ขึ้น healthy บน Mac ของเจ้าของทั้งสอง compose** (commit `0d93be7` push แล้ว)

- ตัวหลัก (`apps/voice-worker/compose.yaml`): การแก้สิทธิ์โฟลเดอร์ปลั๊กอินจาก `11c9d12` ใช้ได้จริง Lavalink 4.2.2 healthy และ Music Worker เชื่อมต่อ websocket แล้ว
- ตัวทดสอบแยก (`apps/voice-worker/lavalink/compose.yaml`, container `prism-lavalink`): restart วนด้วย `Permission denied` เดียวกันเพราะยังไม่ได้แก้ เพิ่มขั้นตอน `lavalink-plugins-folder` แบบเดียวกันแล้ว ขึ้น healthy
- ตรวจด้วย `/v4/loadtracks`: YouTube search ผ่านทั้งสองตัว · ลิงก์ Spotify ผ่านทั้งสองตัว · SoundCloud search ไม่ผ่านทั้งสองตัว ("Did not detect any supported formats") · ยังไม่ได้ฟังเสียงจริงใน Discord
- Spotify ของตัวทดสอบแยก: `lavalink/compose.yaml` ส่ง `PLUGINS_LAVASRC_SOURCES_SPOTIFY=${SPOTIFY_ENABLED:-false}` แล้ว ตั้ง `SPOTIFY_ENABLED=true` และคีย์ทั้งสองใน `lavalink/.env` (git ไม่ติดตาม) ไม่มีคีย์ในไฟล์ compose
- ถัดไป: ลอง `/play` และ `/tts join` ใน Discord

**11 ธันวาคม 2026 · Lavalink ในรีโปเปิดไม่ขึ้น: โฟลเดอร์ปลั๊กอินเขียนไม่ได้**

- อาการ: `docker compose --profile lavalink up` ขึ้น `optional dependency "lavalink" failed to start` log ของ Lavalink: `./plugins/youtube-plugin-1.18.2.jar (Permission denied)` เพราะ volume `lavalink-plugins` ถูกสร้างเป็นของ root แต่ Lavalink รันเป็นผู้ใช้ธรรมดา
- แก้ใน `apps/voice-worker/compose.yaml`: เพิ่มขั้นตอนครั้งเดียว `lavalink-plugins-folder` (image เดียวกัน รันเป็น root) เปิดสิทธิ์โฟลเดอร์ก่อน และ `lavalink` รอขั้นนี้เสร็จก่อนเริ่ม
- ตรวจแล้ว: `docker compose --profile lavalink config` ผ่าน เจ้าของรันบน Mac แล้ว (14 ธ.ค., หลัง `down -v` ลบ volume เก่าที่สิทธิ์ผิด) Lavalink เปิดขึ้น PrismMusic ต่อได้ และ snapshot ใน Production: `lavalink: ready` ค้น YouTube และ SoundCloud `ok`
- ถัดไป: เมื่อ Lavalink ขึ้น ตรวจ snapshot ของ Worker ใน Production (lavalink ready, YouTube/SoundCloud) แล้วลอง `/tts join` และ `/play` ลิงก์ Spotify

**11 ธันวาคม 2026 · แก้ตามผลตรวจ: ซิงก์คำสั่ง, migration, หน้าสถานะ, ภาษาไทย**

- `globalCommandsMatch()` เทียบ `min_value` `max_value` `max_length` และ `contexts` ด้วยแล้ว เดิมแก้แค่ขีดจำกัดตัวเลือก (เช่น `/poll hours` สูงสุด 768 → 24) ตัวเทียบยังบอกว่าตรง Discord จึงใช้ค่าเก่าต่อ มี regression test ใน `tests/help.test.ts`
- `scripts/migrate.ts`: build Production หยุดพร้อมข้อความบอกวิธีแก้ ถ้าไม่มี `SUPABASE_DATABASE_URL` หาโฟลเดอร์ `supabase/migrations` ไม่เจอ หรือฐานข้อมูลไม่มีตาราง Prism (เดิมแค่เตือนแล้ว exit 0) ตรวจแล้ว: `VERCEL_ENV=production` โดยไม่มี URL ได้ exit 1
- หน้าสถานะ: ถ้าเว็บไม่มี `LAVALINK_URL` ของตัวเอง (Lavalink อยู่เครื่องเดียวกับ worker) แถว Lavalink ใช้รายงานล่าสุดจาก Music Worker แทน "ยังไม่ตั้งค่า" พร้อมบอกที่มา และบอกผลค้นหา YouTube/SoundCloud (SoundCloud ค้นไม่ผ่าน = degraded) ส่วนประวัติ 30 วันแยก "ยังไม่ได้ตั้งแหล่งประวัติ" ออกจาก "ไม่ตอบสนอง" (`lavalinkFromWorker()` ใน `lib/status/shards.ts`, เทสต์ `tests/status-lavalink.test.ts`)
- ภาษาไทย: แผง Gateway shards บนหน้าสถานะ และหน้าตั้งค่า/แผง/ประวัติทิกเก็ตแปลครบแล้ว คู่มือ `/docs` แปลเป็นไทยครบทุกหัวข้อแล้ว (รวมเมนู หมวด และป้ายต่าง ๆ) และแก้เนื้อหาที่ล้าสมัย เช่น หน้าสถานะฟีเจอร์ที่ยังบอกว่าข้อความต้อนรับ/ห้องเสียงชั่วคราว "ต้องเชื่อมบอทเพิ่ม"
- SoundCloud ค้นไม่ผ่านบน Lavalink ของเจ้าของ: เป็นแหล่งสำรอง (YouTube ใช้ได้) ต้องตรวจจากเครื่อง worker ด้วย `curl .../v4/loadtracks?identifier=scsearch:lofi`
- ตรวจแล้ว: `tsc`, `lint`, `npm test` 306/306

**11 ธันวาคม 2026 · ตรวจทุกคำสั่งพร้อมกันในเครื่อง (ฐานข้อมูลจริง + Discord จำลอง)**

- พบว่า integration test 38 ตัวที่ใช้ฐานข้อมูลถูก "ข้าม" มาตลอดเพราะไม่ได้ตั้ง `PRISM_TEST_DATABASE_URL` รอบนี้รันกับ Postgres 16 ในเครื่อง (fixture + migration ทุกไฟล์): 175/175 ผ่าน ไม่ข้ามเลย
- สคริปต์ใหม่ `scripts/local/sweep-commands.ts` เปิดทุกโมดูลในเซิร์ฟเวอร์จำลอง แล้วส่ง slash command ทุกตัวทุก subcommand (72 รายการ) ไปที่แอปจริง (`next start`) แบบลงลายเซ็นเหมือน Discord: คำสั่งฝั่งเว็บตอบถูกทั้งหมด คำสั่งเพลง/TTS/focus ตอบ "Music Worker ไม่ตอบกลับ" ตามคาดเพราะในเครื่องไม่มี worker
- แก้ `/setup` ให้รับ Administrator ด้วย (เดิมเช็คแค่ Manage Channels; Discord จริงส่งสิทธิ์ครบให้แอดมินอยู่แล้ว แต่กันไว้)
- ยังตรวจจากที่นี่ไม่ได้: ส่วนที่รันใน worker บนเครื่องเจ้าของ (เล่นเพลง, TTS, XP/เลเวลอัป, ต้อนรับ, ห้องเสียงชั่วคราว, log) ต้องทดสอบในเซิร์ฟเวอร์จริง

**11 ธันวาคม 2026 · คำสั่งพื้นฐาน 6 คำสั่ง, คำสั่งอัปเดตเอง, ลิงก์ Spotify เล่นได้โดยไม่ต้องใช้คีย์**

- ตรวจ Production: ฐานข้อมูลกลับมาปกติหลังเปลี่ยนเป็น transaction mode, worker ส่งสถานะ `lavalink: ready` และ YouTube search `ok` แต่ลิงก์ Spotify 3 ครั้งได้ "No playable track found" (Lavalink ไม่ได้เปิด Spotify) ส่วน `/setup` และ `/tts` ไม่ขึ้น เพราะคำสั่งของเซิร์ฟเวอร์ลงทะเบียนเฉพาะตอนกดบันทึกในแดชบอร์ด และเซิร์ฟเวอร์ที่ตั้งค่าไว้เปิดแค่โมดูลเพลง
- คำสั่งพื้นฐานใช้ได้ทุกเซิร์ฟเวอร์โดยไม่ต้องตั้งค่า: `/avatar` `/userinfo` `/serverinfo` `/poll` (โพลของ Discord) `/roll` `/choose` (`lib/discord/utility-commands.ts`, global commands, หน้า `/commands` หมวด "ทั่วไป", `/help`)
- คำสั่งอัปเดตเอง: หลังมีคนใช้ slash command ในเซิร์ฟเวอร์ บอทจะเช็คแล้วเพิ่มคำสั่ง global และคำสั่งของโมดูลที่เปิดอยู่ที่ยังขาด (ไม่เกินทุก 10 นาทีต่อเซิร์ฟเวอร์ ไม่ลบคำสั่ง) `/help` ก็ซิงก์คำสั่งครบทุกโมดูลแล้ว ไม่ใช่เฉพาะ workflow
- worker: ถ้า Lavalink เปิดลิงก์ Spotify หรือ Apple Music ไม่ได้ จะอ่านชื่อเพลงและศิลปินจากหน้าเว็บสาธารณะของลิงก์นั้น แล้วค้นใน YouTube ต่อด้วย SoundCloud (`pageSearchText()` ใน `src/lavalink.ts`)
- ตรวจแล้ว: web `tsc` ผ่าน, `npm test` 305/305, `test:integration` 137/137 · worker `npm test` 64/64 · ยังไม่ได้ทดสอบจริงใน Discord · worker ต้อง rebuild บนเครื่องเจ้าของ
- งานค้างของเจ้าของ: rebuild worker, เปิดโมดูลอื่นในแดชบอร์ดเพื่อให้คำสั่งขึ้น (เลเวล Shards โปรไฟล์ เตือนความจำ ห้องเสียงชั่วคราว ฯลฯ), ห้องเสียงชั่วคราวต้องเปิด Chambers และเลือกห้อง "Click here to create" เป็นห้องต้นทาง

**11 ธันวาคม 2026 · build ล้มเพราะ pool เต็ม + ย่อลิงก์เพลงอัตโนมัติ**

- deploy `7e36746` ล้มตอน migration ด้วย `EMAXCONNSESSION` เหมือนกัน (Production ยังเป็นเวอร์ชันเดิม) จึงให้ `scripts/migrate.ts` ใช้ `runtimeDatabaseUrl()` ด้วย lock เดียวที่ใช้คือ `pg_advisory_xact_lock` ซึ่งจบพร้อม transaction จึงใช้ transaction mode ได้
- ย่อลิงก์: `shortMusicLink()` (เว็บ `lib/music/commands.ts` และ worker `src/lavalink.ts`) ตัดชื่ออัลบั้มออกจากลิงก์ Apple Music (ชื่อไทยที่เข้ารหัส % ทำให้ลิงก์ยาวเกิน 200 ตัวอักษร และ LavaSrc ไม่รับ) และตัดพารามิเตอร์ติดตามของ Spotify/YouTube/SoundCloud ช่อง `/play` และกล่องขอเพลงรับได้ 1000 ตัวอักษร (คำสั่งที่ลงทะเบียนไว้จะอัปเดตเมื่อกดบันทึกหน้า Music อีกครั้ง) ห้องเพลงใน worker ย่อลิงก์ก่อนตัดที่ 200 ตัวอักษร
- ตรวจแล้ว: web `tsc` ผ่าน, `npm test` 298/298, `test:integration` 137/137 · worker `npm test` 63/63 ส่วน worker ต้อง rebuild บนเครื่องเจ้าของจึงจะได้การย่อลิงก์ในห้องเพลง

**11 ธันวาคม 2026 · สาเหตุจริงของ "ส่งคำสั่งเพลงไม่สำเร็จ": Supabase pooler เต็ม (session mode)**

- log ใหม่ขึ้น `Music settings read failed twice (XX000, XX000)` ส่วน log ของ Supavisor ขึ้น `(EMAXCONNSESSION) max clients reached in session mode - max clients are limited to pool_size: 15` แปลว่า `SUPABASE_DATABASE_URL` ใช้ pooler โหมด session (พอร์ต 5432) ซึ่งรับได้รวม 15 การเชื่อมต่อ แต่ Vercel แต่ละ instance เปิด pool ของตัวเองหลายชุด จึงเต็ม
- แก้: `runtimeDatabaseUrl()` ใน `lib/supabase/database-tls.ts` เปลี่ยนพอร์ต pooler 5432 เป็น 6543 (transaction mode) สำหรับการเชื่อมต่อทุกตัวของเว็บ (dashboard, notifications, embeds, status, leaderboard) ส่วน migration ยังใช้ URL เดิม โค้ดตั้ง `prepare: false` ไว้แล้ว และไม่มีส่วนไหนพึ่ง session (LISTEN, advisory lock, SET)
- ตรวจแล้ว: `tsc` ผ่าน, `npm test` 297/297, `test:integration` 137/137 ส่วนการตรวจบน Production รอหลัง deploy: เช็ค `/api/status` ว่า `supabase-db` ขึ้น up และลอง `/play`

**11 ธันวาคม 2026 · เพลงขึ้น "ส่งคำสั่งเพลงไม่สำเร็จ" (การเชื่อมฐานข้อมูลครั้งแรกล้ม)**

- อาการ: `/play` ตอบ "Prism could not send the music command" แถวล่าสุดใน `prism.music_commands` เป็นของเมื่อวาน `/api/status` บน Production ขึ้น `supabase-db: down (request)` ครั้งแรก แล้วเรียกซ้ำเป็น `up 24ms` แปลว่าฟังก์ชันที่เพิ่งตื่นเชื่อมฐานข้อมูลครั้งแรกล้ม แต่ครั้งถัดไปผ่าน ส่วนโค้ดเพลงไม่ลองซ้ำและกลืน error ไว้ จึงไม่มี log
- แก้: `lib/music/queue-server.ts` ลองอ่านการตั้งค่าและบันทึกคำสั่งซ้ำ 1 ครั้งก่อนตอบว่าล้ม และเขียน `console.error` พร้อมรหัส error ถ้าล้มทั้งสองครั้ง ขยายเวลารอเป็น 5 วินาที (`readMusicEnabled` และ insert)
- ตรวจแล้ว: `tsc` ผ่าน, `npm test` 296/296, `test:integration` 137/137 (เพิ่มเทสต์ลองซ้ำ) ยังไม่ได้ทดสอบ `/play` จริงหลัง deploy
- ถัดไป: หลัง Vercel deploy ให้ลอง `/play` อีกครั้ง ถ้ายังล้มให้ดู Vercel runtime log คำว่า `Music insert failed twice` หรือ `Music settings read failed twice`

**11 ธันวาคม 2026 · เปิด Spotify จาก `.env` (Lavalink ที่มากับรีโป)**
- `apps/voice-worker/compose.yaml` ส่ง `PLUGINS_LAVASRC_SOURCES_SPOTIFY=${SPOTIFY_ENABLED:-false}` ให้ Lavalink เจ้าของใส่ `SPOTIFY_ENABLED=true`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` ใน `.env` แล้ว `docker compose up -d --force-recreate lavalink` ไม่ต้องแก้ `lavalink/application.yml` ค่าเริ่มต้นยังปิด
- `.env.example` มีตัวอย่างบรรทัด Spotify แล้ว Lavalink ของเจ้าของเองบนเครื่องอื่นยังต้องตั้งที่ `application.yml` ของเครื่องนั้น
- ตรวจแล้ว: `docker compose --profile lavalink config` แสดงค่าที่ส่งถูกต้องทั้งเปิดและปิด ยังไม่ได้ลองเปิด Lavalink จริงกับคีย์ Spotify
- Worker ของเจ้าของยังรันโค้ด 9 ธันวาคม: ในเครื่องมี commit README ที่ไม่ได้ push (`eb39a6b`) ทำให้ `git pull` หยุด ขั้นถัดไปคือ `git branch backup-local && git reset --hard origin/main` แล้ว build ใหม่ (Production ตอนนี้: เชื่อม Discord, 4 เซิร์ฟเวอร์, ยังไม่มีข้อมูล `tts` ของโค้ดใหม่)

**11 ธันวาคม 2026 · ขัดเกลา UI แดชบอร์ด (better-ui)**
- เอฟเฟกต์ hover แบบ CSS ธรรมดาใน `app/fui.css` (23 กฎ) และ `app/globals.css` (5 กฎ) ย้ายเข้า `@media (hover:hover)` แล้ว บนมือถือแตะแล้วปุ่ม/ลิงก์ไม่ค้างสีเหมือนถูกเลือก กฎที่รวม `:hover` กับสถานะเลือก (เช่น `.on`, `aria-current`) แยกส่วนสถานะเลือกไว้นอก query
- เมนูค้นหาสมาชิก, หน้าต่างค้นหาคำสั่ง และหน้าต่างชำระเงิน Premium มี `overscroll-behavior: contain` เลื่อนจนสุดแล้วหน้าเว็บข้างหลังไม่เลื่อนตาม
- รูปเนื้อหาในตัวอย่างข้อความ (การ์ดเลเวล, พาร์ทเนอร์, ประกาศ, ต้อนรับ) และไอคอนเซิร์ฟเวอร์ในหน้า Premium มีเส้นขอบ 1px ขาวโปร่ง 10% เหมือนรูปโปรไฟล์ที่มีอยู่แล้ว
- เมนูค้นหาสมาชิกใช้มุมโค้ง 13px ให้รับกับรายการด้านใน (8px + ระยะ 4px + ขอบ 1px)
- ตรวจ: tsc, lint, unit 296 ผ่าน, build ผ่าน, เปิดทุกหน้าแดชบอร์ดในเครื่อง (ผลด้านล่างในรายงาน) ยังไม่ได้ทดสอบบนมือถือจริง

**11 ธันวาคม 2026 · ตรวจความพร้อมก่อนเปิดให้คนอื่นใช้**
- แดชบอร์ดในเครื่อง (Postgres จริงครบ 42 migration + Discord จำลอง): เปิดครบ 57 หน้า × จอคอม/มือถือ ไม่มี error หรือหน้าล้น กดบันทึกทุกฟอร์ม สำเร็จ 44 ครั้ง ที่ถูกปฏิเสธเป็นการกรอกไม่ครบหรือชนกันซึ่งถูกต้อง และ AI summary ที่ต้องใช้ AI Gateway บน Vercel
- แก้: สไตล์ FAQ หน้าแรก (`.fui summary`) รั่วไปทุก `<details>` ทำให้ลิงก์ "Can’t find the channel? Enter its ID instead" แสดงเป็นแนวตั้งแคบ ตอนนี้จำกัดไว้ที่ `details.qa`
- แก้: ข้อความ error บอกให้ "ดูช่องที่ไฮไลต์" แต่ไม่มีช่องไหนไฮไลต์ ทิกเก็ตและสเปกตรัมบอกตรง ๆ ว่าผิดตรงไหน (`ticketProblem`, `spectrumProblem`) หน้าอื่นเลิกพูดถึงการไฮไลต์
- แก้: ป้าย "(optional)" ซ้ำสองครั้งในช่องรูปและอีโมจิ
- Production: หน้าเว็บสาธารณะ 36 หน้า × จอคอม/มือถือ ผ่านหมด (ไม่มี error หรือหน้าล้น) endpoint คำสั่ง Discord ปฏิเสธคำขอที่ไม่มีลายเซ็น (401) Worker ส่งสถานะทุกไม่กี่วินาทีแต่ยังเป็นรุ่นเก่า ไม่มีการใช้คำสั่งเพลงใน 7 วัน
- ยังขาดก่อนเปิดให้คนอื่นใช้: ช่องทางติดต่อ (`PRISM_SUPPORT_DISCORD_URL` หรือ `PRISM_PRIVACY_CONTACT_EMAIL`) หน้า privacy ตอนนี้บอกว่ายังไม่มีช่องทางขอลบข้อมูล, อัปเดต Worker, ลองเพลง/TTS ใน Discord จริง, ตั้ง env PromptPay ถ้าจะรับเงิน
- ตรวจ: lint, typecheck, unit 289, build ผ่าน

**11 ธันวาคม 2026 · ทำ 9 ข้อจากรายงานต่อยอดบอท และทดสอบกับ Lavalink จริง**
- เพลง: ล็อก Lavalink เป็น 4.2.2 (Discord บังคับเข้ารหัสเสียง DAVE) Worker ทดสอบค้น YouTube/SoundCloud ทุก 30 นาทีและนับเพลงที่เล่นไม่ได้ แดชบอร์ด → ความพร้อม → Music แสดงผล คู่มือแก้ YouTube และ Apple Music ทำ Lavalink ล่มอยู่ใน `apps/voice-worker/README.md`
- สิทธิ์ intent: Worker ส่งจำนวนสมาชิกรวม ความพร้อมเตือนเมื่อถึง 8,000 คน คำตอบสำหรับยื่นขอสิทธิ์อยู่ใน `docs/discord-intents.md` และหน้า `/privacy` มีหัวข้อการอ่านข้อความ
- Premium จ่ายด้วย PromptPay: QR ยอดเฉพาะ (ใส่สตางค์สุ่ม) แนบสลิป เจ้าของตรวจที่ `/plans/review` อนุมัติแล้วต่ออายุและลบสลิป ต้องตั้ง `PRISM_PROMPTPAY_ID` และ `PRISM_OWNER_IDS` ใน Vercel ก่อน ไม่ตั้ง = ยังเป็นทดลองฟรีอย่างเดียว migration `20261210000600`
- Discord 2026: ลิงก์เชิญขอสิทธิ์ที่ฟีเจอร์ใช้ (Manage Messages, Move Members, View Audit Log, Manage Webhooks, Create Events, Send Polls, Set Voice Channel Status) ข้อความห้องหายบอกว่าอาจถูกซ่อนจาก Prism ตัวกัน 401/403/429 เกิน 2,000 ครั้งใน 10 นาที ตัวนับที่ถูกปฏิเสธรอ 1 ชั่วโมง
- การเติบโต: `/invite?ref=...` บันทึกที่มาของเซิร์ฟเวอร์ webhook top.gg (`TOPGG_WEBHOOK_SECRET`) ให้โบนัส `/shards daily` ×1.5 หน้า `/plans/review` แสดงจำนวนเซิร์ฟเวอร์เทียบ 100 และขั้นการยื่นยืนยันแอป migration `20261210000700`
- สถานะห้องเสียงโชว์ชื่อเพลงที่เล่น (สิทธิ์ไม่บังคับ) โปรไฟล์บอทต่อเซิร์ฟเวอร์มีอยู่แล้วที่หน้าโปรไฟล์บอท
- เสียง TTS ที่มีใบอนุญาต: ใส่ `GOOGLE_TTS_API_KEY` ใน `.env` ของ Worker แล้วใช้ Google Cloud Text-to-Speech ถ้าบรรทัดไหนไม่ได้จะกลับไปใช้เสียง Translate ความพร้อม → TTS & focus room เตือนเมื่อยังใช้เสียงไม่เป็นทางการ คู่มือ `/docs/tts` ข้อ 6
- ตรวจในเครื่อง: lint, typecheck, unit 288, integration 158 (Postgres ในเครื่อง), build, worker 62 ผ่านทั้งหมด
- ทดสอบกับ Lavalink 4.2.2 จริงในเครื่อง (plugin youtube 1.18.2, lavasrc 4.8.3 จาก GitHub releases): ตรวจรุ่นของ Worker ผ่าน รหัสผิดถูกปฏิเสธ คลิป TTS จากเซิร์ฟเวอร์ภายในของ Worker โหลดเป็นแทร็กได้ `ytsearch` ได้ 17 ผล SoundCloud และ Translate ทดสอบไม่ได้เพราะเครือข่ายเครื่องทดสอบบล็อก
- ยังไม่ได้ทดสอบกับ Discord จริง (ไม่มีโทเค็นบอทและไม่มีเครื่องเจ้าของต่ออยู่)
- ต่อไป: เจ้าของอัปเดต Worker (`git pull` แล้ว `docker compose up -d --build`), ใส่ env PromptPay/owner ใน Vercel, เชิญบอทใหม่หรือเพิ่มสิทธิ์ใหม่ ลง top.gg (ไม่บังคับ) แล้วลอง `/play`, `/tts join` และหน้า `/plans`

**11 ธันวาคม 2026 · คำสั่ง Discord สำหรับเคส ทิกเก็ต ห้องเสียง กิฟอะเวย์และคำเชิญ**
- ใช้ข้อมูลเดิมร่วมกับแดชบอร์ดและปุ่มเดิม เพิ่มการอ่าน/ยกเลิกเคส การจัดการผู้เข้าถึงและบันทึกทิกเก็ต และการรับ โอน ซ่อน หรือแสดง Chambers
- กิฟอะเวย์ใช้หมายเลขจากแดชบอร์ด ปิดและประกาศผลครั้งเดียว ส่วนคำเชิญใช้รายงาน 30 วันเดียวกับหน้า Invites อ่านตัวอย่างและสิทธิ์ได้จาก `/help` และหน้า `/commands`
- ตรวจ Node 24 ผ่าน lint, typecheck, build, unit 295 และ integration 174 พร้อมเปิดคู่มือสองภาษาและหน้าที่เกี่ยวข้องบนเดสก์ท็อปและมือถือในระบบจำลอง
- Production อัปเดตแล้ว ตรวจ Discord จริงใน backup ผ่าน `/help`, การอ่านเคสว่าง, ทิกเก็ตและ transcript ฝั่งทีมงาน, ซ่อนและแสดงห้องเสียง, ปิดกิฟอะเวย์ซ้ำ และยอดคำเชิญ ใช้ชุดจำลองสำหรับสถานการณ์ที่ต้องมีบัญชีที่สอง
- ผลประเมิน Ticket Panels และการตรวจสิทธิ์แยกตามบัญชีอยู่ใน [บันทึกส่งต่องาน](docs/HANDOFF.md#discord-workflows-2026-12-11)

**11 ธันวาคม 2026 · เขียนประกาศและเลือกตัวแปรจากชื่อที่อ่านรู้เรื่อง**
- ข้อความ → ประกาศ (ลิงก์ Embed editor เดิม) เริ่มจากเขียนและตกแต่ง ดูตัวอย่าง แล้วเลือกห้องก่อนบันทึกหรือส่ง ผลการบันทึกและส่งอยู่ใกล้ปุ่ม
- ตัวเลือกตัวแปรแสดงชื่อ ตัวอย่างค่า และช่องที่จะใส่ ใช้กับประกาศ ข้อความต้อนรับ/อำลา/DM/บูสต์ แจ้งเตือน Twitch, YouTube, TikTok และ RSS รวมถึงชื่อห้องชั่วคราว ชื่อเล่นตอนเข้า ข้อความเลเวลอัป วันเกิด และพาร์ทเนอร์
- ตรวจเบราว์เซอร์กับเซิร์ฟเวอร์จำลองครบ 61 มุมมองบนเดสก์ท็อปและมือถือ, lint, typecheck ผ่านใน build, unit 278 และ integration 156 ดู [รายละเอียดและขอบเขตการยืนยัน](docs/HANDOFF.md#dashboard-variables-2026-12-11)

**10 ธันวาคม 2026 · หน้า Premium และทดลองใช้ฟรี 30 วัน**
- หน้า `/plans` ออกแบบใหม่เป็นหน้า Premium (79 บาท/เดือน หรือ 790 บาท/ปี) มีลิงก์ Premium ใน navbar, ตารางเทียบแผน, FAQ และหน้าต่างสั่งซื้อ (สรุปคำสั่งซื้อ + เลือกเซิร์ฟเวอร์ + ช่องชำระเงินที่ระบุชัดว่ายังไม่เปิด)
- ใช้ได้จริงตอนนี้: ทดลองฟรี 30 วัน เซิร์ฟเวอร์ละ 1 ครั้ง (ต้องมี Manage Server) ผ่าน `POST /api/dashboard/premium` ระหว่าง Premium: แจ้งเตือนไลฟ์ 20 บัญชีต่อแพลตฟอร์ม (ฟรี 5, บังคับใน trigger ฐานข้อมูลด้วย), เป้าหมาย 10 (ฟรี 3), ยศชั่วคราว 1,000 (ฟรี 100) โควตาฟรีไม่ลดลง
- ยังไม่ทำ: รับชำระเงินจริง (ต้องมีผู้ให้บริการและคีย์จากเจ้าของ), เพลง 24/7, ธีมการ์ดพิเศษ, สถิติ 1 ปี (ติดป้าย "เร็ว ๆ นี้"), แท็บ Premium ในแดชบอร์ด
- Migration ใหม่: `supabase/migrations/20261210000500_prism_premium_trial.sql` (ลง Production อัตโนมัติตอน build)
- ตรวจแล้ว: lint, typecheck, unit 275/275, integration 155/155, build ผ่าน; ถ่ายภาพหน้าจอในเครื่องที่ 1440 และ 390 ไม่มีล้นแนวนอน ยังไม่ได้ลองกับบัญชี Discord จริง

**10 ธันวาคม 2026 · ตรวจอาการ "เว็บไม่เชื่อมกับบอท"**
- ผล: เว็บ, Interactions endpoint และฐานข้อมูลปกติ (`/api/status` เวลา 07:44 UTC) แต่รายงานจาก Gateway worker (`shards.mode`) เป็น `stale` รายงานล่าสุด 03:47:18 UTC (10:47 เวลาไทย) ปกติส่งทุก 30 วินาที แปลว่า Docker stack ของ Worker (`members`, `music`) หยุด หรือหลุดจาก Discord/อินเทอร์เน็ต ตั้งแต่เวลานั้น บอทจึงขึ้นออฟไลน์ และแดชบอร์ดแสดง Member Worker / Music Worker ไม่พร้อม
- ฝั่งเว็บไม่ใช่สาเหตุ: deploy ล่าสุดก่อน 03:47 คือ `8a6dac6` (9 ธ.ค. 19:52 UTC) ซึ่งรับรายงานได้ปกติหลายชั่วโมง deploy วันนี้เริ่มหลัง 03:49; ตัวแปร `PRISM_MEMBER_EVENTS_TOKEN`, `PRISM_SHARD_STATUS_TOKEN`, `DISCORD_BOT_TOKEN` บน Vercel ไม่ได้เปลี่ยนตั้งแต่ 7 ธ.ค.; endpoint ทั้ง 5 ตัวที่ Worker เรียก (`member-events`, `community-tick`, `status/shards`, `voice-xp`, `reaction-role-events`) ตอบ 401 กับโทเค็นผิดตามปกติ
- Worker โค้ดล่าสุดบน main: build และ test 56/56 ผ่าน; `docker compose config` ใช้ได้ทั้ง `.env` แบบเก่า (Lavalink ของตัวเอง) และแบบใหม่ (`COMPOSE_PROFILES=lavalink`) ต้องใช้ Docker Compose 2.20 ขึ้นไป (`depends_on.required`)
- พบเพิ่ม: GitHub Action `community-tick` ที่ตั้งไว้ทุก 5 นาที รันจริงแค่ 5 ครั้งใน 2 วัน (ห่างกัน 10–14 ชั่วโมง) ตอน Worker ปิด งานตั้งเวลา (giveaway, `/remind`, แจ้งเตือนไลฟ์, วันเกิด, ยศชั่วคราว) จึงแทบไม่ทำงาน และ readiness ที่เขียนว่า "ทุก 5 นาที" ไม่ตรงกับความจริง ยังไม่ได้แก้
- ถัดไป (เจ้าของ): บนเครื่องที่รัน Worker ใน `apps/voice-worker` ดู `docker compose ps` และ `docker compose logs --tail=100 members music`; ถ้า log บอกว่าโทเค็นไม่ถูกต้อง (เช่นกด Reset Token ใน Developer Portal) ให้ใส่โทเค็นใหม่ทั้งใน `.env` และ `DISCORD_BOT_TOKEN` บน Vercel แล้ว redeploy; จากนั้น `git pull` และ `docker compose up -d --build` แล้วเช็คว่า `/api/status` → `shards.mode` เป็น `live`
- ถัดไป (โค้ด): scheduler สำรองที่ตรงเวลากว่า GitHub schedule (เช่น cron ภายนอกเรียกด้วย `CRON_SECRET`) และแก้ข้อความ readiness ให้ตรง
- ตรวจ: ไม่ได้แก้โค้ด; ตรวจ Production ผ่าน `/api/status`, Vercel API (รายการ deploy และชื่อ env ไม่อ่านค่า), GitHub Actions; เปิด runtime log ของ Vercel จาก session นี้ไม่ได้ (stream ค้างผ่าน proxy) และเข้าเครื่องที่รัน Worker ไม่ได้

**10 ธันวาคม 2026 · ฟอร์มแบบเลือกจากรายการ**
- ฟอร์ม: คำถามแบบใหม่ "Dropdown" ให้สมาชิกเลือก 1 ข้อจากรายการในหน้าต่างฟอร์ม (2–25 ตัวเลือก ตัวเลือกละไม่เกิน 100 ตัวอักษร) ห้องตรวจเห็นข้อความของตัวเลือกที่เลือก ฟอร์มเดิมโหลดได้เหมือนเดิม
- โค้ด: `lib/community/forms.ts` (Discord string select ใน label ของ modal), `components/dashboard/forms-panel.tsx`; เทสต์ใน `tests/forms.integration.ts`
- Premium ผ่าน Discord: ตัดออกจากงานค้างตามที่เจ้าของสั่ง (ยังยืนยันเงื่อนไข Monetization ของ Discord ไม่ได้) เว็บไม่ได้ขายแผนเสียเงินอยู่แล้ว หน้า /plans มีแค่แผนฟรี จึงไม่ต้องแก้โค้ด
- ตรวจ: lint, typecheck, unit 275/275, integration 153/153, build ผ่าน; push ขึ้น main แล้ว ยังไม่ได้เปิดฟอร์มใน Discord จริง

**10 ธันวาคม 2026 · วันเกิดและยศชั่วคราว**
- แดชบอร์ด → ชุมชน → วันเกิดและยศชั่วคราว (`components/dashboard/birthdays-panel.tsx`, `app/api/dashboard/birthdays/route.ts`)
- วันเกิด: สมาชิกใช้ `/birthday set|remove|list` (เก็บแค่วันกับเดือน) Prism อวยพรหลังเที่ยงคืนเวลาไทยในห้องที่เลือก แท็กเฉพาะคนที่เกิดวันนั้น ให้ยศวันเกิด (ไม่บังคับ) แล้วเอาออกหลัง 24 ชั่วโมง คนเกิด 29 ก.พ. ฉลองวันที่ 28 ในปีที่ไม่ใช่ปีอธิกสุรทิน อวยพรปีละครั้งต่อคน
- ยศชั่วคราว: ทีมงานใช้ `/temprole add|remove|list` (Discord แสดงเฉพาะคนที่มี Manage Roles และต้องมียศสูงกว่ายศที่ให้) หรือให้จากแดชบอร์ด Prism เอายศออกเองเมื่อหมดเวลา ถ้าเอาออกไม่ได้จะลองใหม่ทุก 10 นาที 5 ครั้ง สูงสุด 100 ยศต่อเซิร์ฟเวอร์
- งานตั้งเวลา: `runBirthdays` และ `runTimedRoles` ใน `/api/webhooks/community-tick` (ทุกนาทีเมื่อ Worker ออนไลน์ หรือทุก 5 นาทีจาก GitHub Action)
- ฐานข้อมูล: `supabase/migrations/20261210000400_prism_birthdays_timed_roles.sql` รันเองตอน build บน Production
- รายงานความพร้อม: เพิ่มโมดูล Birthdays และ Timed roles (รวม 28 โมดูล); คำสั่งอยู่ใน /help และหน้าคำสั่ง
- ตรวจ: lint, typecheck, unit 275/275, integration 152/152, build ผ่าน; push ขึ้น main แล้ว ยังไม่ได้ลองใน Discord จริง และยังไม่ได้เปิดดูหน้าแดชบอร์ดด้วยตา
- ถัดไป: Premium ผ่าน Discord และ modal select

**10 ธันวาคม 2026 · แจ้งเตือน RSS**
- แจ้งเตือนไลฟ์ → แพลตฟอร์ม RSS: ใส่ลิงก์ฟีด https (ข่าว, บล็อก, Reddit `.rss`, Bluesky `/rss`) สูงสุด 5 ฟีดต่อเซิร์ฟเวอร์ Prism เช็คฟีดละทุก 10 นาที (ทีละ 3 ฟีดต่อรอบ) ประกาศเฉพาะโพสต์ใหม่ที่อายุไม่เกิน 3 ชั่วโมง และไม่ประกาศโพสต์เก่าตอนเพิ่มฟีดครั้งแรก ไม่ต้องใช้คีย์
- ความปลอดภัย: รับเฉพาะ https โฮสต์สาธารณะ (ไม่รับ IP, localhost, พอร์ต, รหัสผ่านในลิงก์) ตาม redirect ไม่เกิน 3 ครั้งและตรวจทุกครั้ง จำกัด 1 MB และ 5 วินาที
- ฐานข้อมูล: `supabase/migrations/20261210000300_prism_rss_alerts.sql` (เพิ่ม platform rss, คอลัมน์ `url` ใน external_deliveries, ตาราง `feed_sources`) รันเองตอน build บน Production
- โค้ด: `lib/notifications/rss-parse.ts`, `lib/notifications/rss.ts`, `platforms.ts`, `external-database.ts`, `drain.ts`, `notification-editor.tsx`; รายงานความพร้อมนับฟีด RSS ในโมดูล Live alerts
- Kick: ยังไม่ทำ เพราะเปิดเอกสาร API ทางการของ Kick จากเครือข่ายนี้ไม่ได้ ไม่เดา endpoint
- ตรวจ: lint, typecheck, unit 275/275, integration 148/148, build ผ่าน; push ขึ้น main แล้ว ยังไม่ได้ลองฟีดจริงใน Discord
- ถัดไป: ยศชั่วคราวและวันเกิด แล้ว Premium ผ่าน Discord และ modal select

**10 ธันวาคม 2026 · กันลิงก์หลอกลวง**
- กันลิงก์หลอกลวง (Protection → Anti-spam): กฎ Discord AutoMod แบบ keyword ชื่อ "Prism · Scam links" (regex 6 ตัว + keyword 8 ตัว + allow list โดเมนจริงของ Discord/Steam) บล็อกข้อความพร้อมข้อความแจ้งไทย/อังกฤษ เลือกห้องแจ้งเตือนและ timeout (0/10 นาที/1 ชม./1 วัน/7 วัน) ได้ มีช่องลองวางข้อความทดสอบ ทำงานฝั่ง Discord ไม่ต้องมี Member Worker; กฎ keyword อื่นของเซิร์ฟเวอร์ไม่ถูกแตะ; ต้องมี Manage Server
- โค้ด: `lib/safety/scam-patterns.ts`, `lib/discord/automod.ts`, `types/automod.ts`, `components/dashboard/automod-editor.tsx`; หน้า Overview นับกฎนี้ใน "AutoMod rules are off"
- ตรวจ: lint, typecheck, unit 272/272, integration 147/147, build ผ่าน; ยังไม่ได้สร้างกฎใน Discord จริง

**10 ธันวาคม 2026 · รายงานความพร้อมครอบคลุมโมดูลใหม่**
- รายงานความพร้อม (Setup & permissions) เพิ่ม 5 โมดูล: TTS & ห้องโฟกัส (Music Worker, Message Content Intent, Connect/Speak), ขอบคุณคนบูสต์, พาร์ทเนอร์, คำสั่งดูแลเซิร์ฟเวอร์ (/timeout /kick /ban /purge), แจ้งเตือนไลฟ์ (นับบัญชีที่เปิดต่อแพลตฟอร์ม แล้วบอกชื่อตัวแปร Vercel ที่ขาด) รวม 26 โมดูล
- ตรวจ: lint, typecheck, unit 270/270, integration 146/146, build ผ่าน

**10 ธันวาคม 2026 · แก้ล็อกอินมือถือหลุด**
- ล็อกอินมือถือหลุด: (1) เซสชันเดิมอยู่ได้แค่ 8 ชั่วโมง เปลี่ยนเป็นเท่าอายุโทเค็น Discord (สูงสุด 7 วัน) ออกจากระบบยังล้างทันที แก้หน้า privacy ให้ตรง (2) บนมือถือ/แท็บเล็ต (pointer: coarse หรือจอแคบกว่า 768px) ล็อกอินในแท็บเดิมแทน popup เพราะ popup บนมือถือเป็นแท็บใหม่ และแอป Discord อาจส่งกลับไปเบราว์เซอร์อื่นทำให้คุกกี้หาย ล็อกอินหลายเครื่องพร้อมกันได้อยู่แล้ว (แต่ละเครื่องมีคุกกี้และโทเค็นของตัวเอง ไม่มีการ revoke)
- ยืนยันบน Production: build `8830567` พิมพ์ "Database migrations: up to date." และ `prism.schema_files` มี 37 ไฟล์ (baseline)
- ตรวจ: lint, unit, security-routes integration 11/11 ผ่าน; ยังไม่ได้ลองล็อกอินบนมือถือจริง

**10 ธันวาคม 2026 · รันแล้วใช้ได้เลย: migration อัตโนมัติ, Lavalink ใน compose เดียว**
- ฐานข้อมูลอัปเดตเอง: `apps/web/scripts/migrate.ts` รันก่อน `next build` เฉพาะ Vercel production (หรือ `npm run db:migrate`) ใช้ `SUPABASE_DATABASE_URL` ที่มีอยู่แล้ว รันไฟล์ใหม่ใน `supabase/migrations` ทีละไฟล์ในทรานแซกชัน บันทึกใน `prism.schema_files` ไฟล์ไหนพัง build หยุดและเวอร์ชันเดิมยังออนไลน์ ไฟล์จนถึง `20261210000200_prism_boost_voice_panel.sql` ถือว่ารันแล้ว (baseline) ห้ามใช้ CONCURRENTLY
- Lavalink อยู่ใน `apps/voice-worker/compose.yaml` แล้ว (profile `lavalink`): `./setup.sh` ปล่อยว่างคำถาม Lavalink = สร้างรหัสให้และรันในเครื่องเดียวกัน คำสั่งเดียว `docker compose up -d --build` เปิดครบ
- ตรวจ: lint, typecheck, unit 269/269, migrate integration 2/2 (Postgres ในเครื่อง), build ผ่าน; `docker compose config` ผ่านทั้งแบบมีและไม่มี Lavalink แต่ไม่ได้เปิด container จริง (ไม่มี Docker daemon); ยังไม่เห็น log migration บน Vercel

**10 ธันวาคม 2026 · กติกาฟีเจอร์ใหม่ต้องเชื่อมแดชบอร์ด และรีเสิร์ชฟีเจอร์**
- เพิ่มหัวข้อใน AGENTS.md: ทุกฟีเจอร์บอทต้องมีหน้าแดชบอร์ด, อยู่ในรายงานความพร้อม (readiness), ใช้ได้หลัง deploy โดยไม่ต้องทำมือ และมีเทสต์
- พบว่ารายงานความพร้อมยังไม่ครอบคลุมโมดูลใหม่ (ยืนยันตัวตน, ต้อนรับ/บูสต์, giveaway, โพล, ข้อเสนอแนะ, อีเวนต์, สเปกตรัม/เป้าหมาย/โฟกัส, พาร์ทเนอร์, ปุ่มสุ่มห้อง, แจ้งเตือนไลฟ์, TTS, sticky, ตัวนับ, invites) และไม่เช็คว่า migration ครบ; Lavalink ยังแยก compose
- ถัดไป: รอผู้ใช้เลือกระหว่างงาน "รันแล้วใช้ได้เลย" (Lavalink ใน compose เดียว, Worker รัน migration เอง, readiness ครบ) กับฟีเจอร์ใหม่
- เปลี่ยนเฉพาะเอกสาร ไม่ได้รันเทสต์

**10 ธันวาคม 2026 · ธีมและรูปภาพเลเวลอัป**
- ปรับแต่งข้อความเลเวลอัปได้มากขึ้น: 3 แบบ (การ์ดตกแต่ง, รูปภาพ, ข้อความ), ธีมสำเร็จรูป 7 แบบ (ปริซึม, ออโรรา, ซากุระ, พระอาทิตย์ตก, ทะเล, ทองคำ, ขาวดำ), ข้อความสำเร็จรูป 5 แบบ กดแล้วแก้ต่อได้
- แบบรูปภาพ: Prism สร้างรูป 1100×380 ที่ `/api/cards/level` (ลิงก์เซ็นด้วย DASHBOARD_SESSION_SECRET) มีรูปโปรไฟล์, ชื่อ, เลเวลเก่า → ใหม่, หลอด XP, ชื่อเซิร์ฟ ใส่รูปพื้นหลังเองได้ (https, PNG/JPG, ไม่เกิน 4 MB, ไม่ตาม redirect, ไม่รับ IP หรือชื่อภายใน) โหลดไม่ได้ใช้ธีมแทน
- `LevelCard` เพิ่ม `theme` และ `background`; การ์ดที่บันทึกแบบเก่าได้ธีมปริซึมอัตโนมัติ ไม่ต้องรันฐานข้อมูล
- ตรวจ: lint, typecheck, unit 269/269, integration 144/144, build ผ่าน; เรนเดอร์รูปในเครื่องได้ (รูปโปรไฟล์และพื้นหลังโหลดไม่ได้เพราะเครือข่ายของ session นี้บล็อก Discord CDN) ยังไม่ได้ลองใน Discord จริงและยังไม่ได้เปิดดูหน้าแดชบอร์ดด้วยตา

**10 ธันวาคม 2026 · ข้อความเลเวลอัปแบบการ์ด, รัน migration บน Production**
- ข้อความเลเวลอัปแบบใหม่ (Light → Levels → ประกาศเลเวลอัป): การ์ด Components V2 มีรูปโปรไฟล์, หัวข้อ, ข้อความ, แถบสเปกตรัม 10 ช่องไปเลเวลถัดไป, ยศรางวัล (แสดงแต่ไม่แท็ก) และท้ายการ์ด "Light · ชื่อเซิร์ฟ" ตั้งหัวข้อ ข้อความ สี แบนเนอร์ และเปิดปิดรูปโปรไฟล์/แถบได้ หรือเลือกแบบข้อความธรรมดา
- `LevelSettings.card` (style card|text, title, message, color, image, showAvatar, showProgress) ตั้งค่าที่บันทึกไว้ก่อนหน้าได้การ์ดค่าเริ่มต้นอัตโนมัติ ไม่ต้องรันฐานข้อมูล
- Production: รัน migration `prism_spectrum_goals_focus` และ `prism_boost_voice_panel` แล้ว ตรวจแล้วว่าตารางและ check ครบ เห็น redeploy หลังใส่คีย์ Twitch/YouTube แล้ว
- ตรวจในเครื่อง: lint ผ่าน, unit 266/266, integration 144/144, build ผ่าน ยังไม่ได้ลองโพสต์ใน Discord จริง และยังไม่ได้เปิดดูหน้าแดชบอร์ดด้วยตา
- ค้าง: ลบ `NEON_PUBLIC_SITE_URL` ใน Vercel, Message Content Intent, Lavalink, อัปเดต Worker

**10 ธันวาคม 2026 · ประกาศแบบเว็บฮุค, เมนูสินค้า, ตัวนับพาร์ทเนอร์, ยืนยันตัวตนแบบใหม่**
- ประกาศ: เลือกโพสต์ด้วยชื่อและรูปที่ตั้งเอง (สร้างหรือใช้เว็บฮุค "Prism announcements" ของห้อง ต้องมี Manage Webhooks) และใส่รูปใหญ่ เช่น รูปสินค้า ทั้งสองค่าใช้ตอนส่งเท่านั้น ไม่เก็บในแบบร่าง ไม่มี nonce ฝั่งเว็บฮุค การกันส่งซ้ำใช้ claim เดิม
- ทิกเก็ต: รายการสินค้า (สูงสุด 25) ในหน้าทิกเก็ต แผงมีเมนู `prism:ticket:order` เลือกแล้วเปิดทิกเก็ตพร้อมข้อความคำสั่งซื้อ (ชื่อ ราคา รายละเอียด) ค่าที่บันทึกก่อนหน้าโหลดเป็นไม่มีสินค้า
- พาร์ทเนอร์: module `partners` + `/partner server [contact]` (Manage Server เป็นค่าเริ่มต้น + ยศทีมงาน) นับจาก audit_logs event `partner.added` ไม่ต้องรัน migration หน้าแดชบอร์ด การเติบโต → พาร์ทเนอร์ มีตัวอย่างและตารางยอดของทีมงาน สัปดาห์เริ่มวันจันทร์เวลาไทย
- ยืนยันตัวตน: ปุ่มใหม่เซ็นด้วย action `verify` ตอบด้วยข้อความสำเร็จที่ตั้งเอง และปุ่ม "ทำไมต้องยืนยัน?" (`prism:verify:why`) ตอบข้อความที่ตั้งไว้ module `verification` บันทึกตอนเผยแพร่แผง แผงเก่ายังใช้ได้
- ยังไม่ได้ทำ: ข้อความเลเวลอัปตามแบบ (รอรูปตัวอย่าง)
- ตรวจในเครื่อง: lint, typecheck, unit 262/262, integration 144/144 (local Postgres), build ผ่าน ยังไม่ได้ลองกับ Discord จริง

**10 ธันวาคม 2026 · หน้า Changelog**
- เอาปุ่ม Commit history และ Project README ออกจาก `/docs/changelog` หน้านี้เป็นรายการอัปเดตใหญ่แทน (แก้ใน `lib/docs.ts`) เพิ่มหัวข้อใหม่เมื่อมีอัปเดตใหญ่เท่านั้น
- ตรวจในเครื่อง: typecheck, unit 260/260 ผ่าน

**10 ธันวาคม 2026 · เอาตัวแก้ Embed ออก, หน้าต้อนรับใช้ง่ายขึ้น, แผงควบคุมห้อง Chambers**
- เมนู Customization → Embed editor ถูกเอาออก ตัวเขียนประกาศย้ายไปที่ ข้อความ → ประกาศ (view `embeds` เดิม ลิงก์เก่ายังเปิดได้) Bot profile ย้ายไปกลุ่ม Server
- หน้า ต้อนรับ/อำลา/DM/บูสต์ เป็นภาษาไทยตามภาษาที่เลือก แบ่งเป็น 3 ขั้น (ส่งไปที่ไหน, เขียนข้อความ, ตกแต่ง) ปุ่มตัวแปรมีชื่อไทย ตัวนับตัวอักษร ปุ่มบันทึกติดด้านล่าง ตัวอย่างติดด้านขวาบนจอกว้าง
- `ColorField` ใน form-kit: สีสำเร็จรูป 11 สี + ตัวเลือกสีเอง + ช่อง hex ใช้ในหน้าต้อนรับ ทิกเก็ต ปุ่มสุ่มห้องเสียง คำสั่งกำหนดเอง และตอบกลับอัตโนมัติ
- Chambers: ห้องที่สร้างใหม่มีแผงควบคุม (Components V2) ในแชทของห้องเสียง ปุ่ม ตั้งชื่อ, จำกัดคน, รับเป็นเจ้าของ, ล็อก/ปลดล็อก, ซ่อน/แสดง และเมนูเลือกคนเพื่อเตะ+บล็อก หรือโอนห้อง `lib/community/chamber-panel.ts`, `chamberPanelAction` ใน tools-runtime, `transferChamber` ใน tools-db ไม่ต้องรัน migration
- แก้บั๊ก: ปุ่มสุ่มห้องเสียง (`prism:vroom:`) ไม่ถูกส่งต่อใน handler ทำให้ตอบว่าไม่รองรับ
- ตรวจในเครื่อง: lint, typecheck, unit 260/260, integration 138/138 (local Postgres), build ผ่าน ยังไม่ได้ลองกับ Discord จริง

**10 ธันวาคม 2026 · บันทึกห้องเสียง, ชื่อเล่นตอนเข้า, /stats, ใครเชิญมา**
- Server logs เพิ่มหมวด voice (เข้า/ออก/ย้ายห้องเสียง) ค่าที่บันทึกไว้ก่อนหน้าโหลดได้และหมวดนี้เริ่มปิด worker ส่ง `voice-log` ผ่าน gate ของ log
- Auto roles เพิ่มชื่อเล่นตอนเข้า (template ต้องมี {name}, ตัดที่ 32 ตัวอักษร) ใช้ได้แม้ไม่เปิดให้ยศ
- `/stats` ข้อความและชั่วโมงในห้องเสียง 1/7/30 วันพร้อมอันดับ (นับข้อความที่ได้ XP)
- ข้อความต้อนรับมีตัวแปร {inviter} และ {invites} จาก Invites และแม่แบบ "ใครเชิญมา" embed ที่ไม่มีหัวข้อจะไม่ส่ง title ว่าง
- ตรวจในเครื่อง: lint, typecheck, unit 253/253, integration 137/137 ผ่าน worker build ผ่าน
- ถัดไป: ปรับหน้าแก้ข้อความให้ง่ายขึ้นและเลิกใช้หน้า Embed editor แยก (ตามที่ผู้ใช้ขอ), แผงปุ่มคุมห้องเสียงชั่วคราวใน Chambers, ตัวนับ partner, ปุ่ม "ทำไมต้องยืนยันตัวตน"

**10 ธันวาคม 2026 · ชุดร้านค้า: ทิกเก็ตตกแต่งได้, ขอบคุณคนบูสต์, ปุ่มสุ่มลงห้องเสียง, คำสั่งตอบพร้อมรูป**
- แผงทิกเก็ตเลือกสี รูปแบนเนอร์ รูปเล็ก และอีโมจิบนปุ่มได้ (ค่าที่บันทึกไว้ก่อนหน้ายังโหลดได้เหมือนเดิม)
- ข้อความขอบคุณคนบูสต์ (ชนิดใหม่ `boost` ของข้อความต้อนรับ) Member Worker ส่งเหตุการณ์เมื่อ `premiumSince` เริ่มมีค่า และ {count} เป็นจำนวนบูสต์
- แผงปุ่มสุ่มลงห้องเสียง (สุ่มห้อง, ห้องที่มีคน, ห้องว่าง, ออกห้อง) โพสต์จากแดชบอร์ด ปุ่มส่งคำสั่ง `voice-random` ให้ Music Worker ย้ายสมาชิก ต้องมีสิทธิ์ Move Members
- คำสั่งกำหนดเองใส่รูปได้ (เช่น QR จ่ายเงิน) ตอบเป็น embed
- คู่มือ `/docs/shop-kit` อธิบายว่าฟีเจอร์ร้านค้าแต่ละอย่างอยู่ตรงไหนในแดชบอร์ด
- Migration ใหม่ `20261210000200_prism_boost_voice_panel.sql` ต้องรันบน Production ต่อจาก `20261209000100` และ `20261210000100`
- ยังไม่ทำ: ระบบขายบูสต์อัตโนมัติแบบในรูป (ใช้บัญชีผู้ใช้บูสต์แทน ผิดข้อกำหนดของ Discord), เมนูเลือกสินค้าพร้อมเครดิต, ข้อความเลเวลอัปแบบรูป (ผู้ใช้ยังไม่ได้ส่งรูปตัวอย่าง)

**10 ธันวาคม 2026 · สเปกตรัม, เป้าหมายร่วมของเซิร์ฟเวอร์, ห้องโฟกัส**
- เพิ่ม `/spectrum` (สัดส่วนกิจกรรม 30 วัน 6 สีและสีผสม), ยศสีตามสไตล์ที่ให้วันละครั้ง, `/goal` และเป้าหมายร่วมสูงสุด 3 อันที่โพสต์หลอดความคืบหน้า แก้ข้อความเอง และให้ Shards/ยศเมื่อครบ ตั้งที่แดชบอร์ด → สเปกตรัมและเป้าหมาย
- เพิ่ม `/focus start|stop|stats` ใน Music Worker: จับเวลาโฟกัสสลับพัก พูดบอกด้วย TTS โพสต์ตัวนับถอยหลัง และนับนาทีโฟกัสให้คนในห้องเสียง
- ตัวนับกิจกรรมใหม่ `prism_community.activity_daily` (ข้อความ, นาทีในห้องเสียง, เพลง, โฟกัส) migration `20261210000100_prism_spectrum_goals_focus.sql` ต้องรันบน Production พร้อม `20261209000100` (ยังไม่ได้รัน การรันผ่านเครื่องมือถูกปฏิเสธ)
- ตรวจในเครื่อง: lint, typecheck, unit 245/245, integration 137/137 (Postgres ในเครื่อง), build ผ่าน; worker build และ test 55/55 ผ่าน ยังไม่ได้ลองกับ Discord และ Lavalink จริง
- ถัดไป: รัน 2 migration บน Production, deploy worker ใหม่, แล้วทำฟีเจอร์ตามรูปที่ผู้ใช้ส่งมา (ร้านค้า/ประกาศขายของ, ขอบคุณคนบูสต์, สุ่มลงห้องเสียง, คำสั่งแจ้งชำระเงิน, ปรับข้อความเลเวลอัป)

**10 ธันวาคม 2026 · ลดข้อความซ้ำในแดชบอร์ดและเทียบ Carl-bot Premium**
- หน้าตั้งค่าทั้งหมดเหลือช่องค้นหาเดียว คีย์ลัด Ctrl/⌘+K โฟกัสช่องนั้น หน้าอื่นเปิดตัวค้นหาแบบเดิมและยังค้นชื่อเรียกของฟีเจอร์ได้
- จัดหัวเรื่องกับปุ่มค้นหาให้อยู่บริเวณเดียวกัน ลดคำอธิบายซ้ำในหน้ารายโมดูลและป้ายพรีวิวที่ซ้ำ ปิดพื้นผิวเคลื่อนไหวในแดชบอร์ด และเอาป้ายสถานะบอทที่ไม่ผูกกับการตรวจ Worker ออก
- หน้าแผนแสดงโควตาแจ้งเตือนจากค่าที่ API ใช้จริง เปิดแดชบอร์ด 56 มุมมองที่ 1,440 และ 390 px ในเครื่อง ไม่มี API error หรือหน้าล้น ข้อเสนอ Premium เป็นข้อมูลประกอบการตัดสินใจ ดู [บันทึกและการตรวจ](docs/HANDOFF.md#dashboard-polish-2026-12-10)

**9 ธันวาคม 2026 · จัดแดชบอร์ดใหม่จากการเทียบ Blockd, Koya, Milin และ Stain**
- จัดเมนู Prism เป็น 10 หมวดที่ยุบขยายได้ คงลิงก์เดิมของทุกมุมมอง และใช้ระบบสิทธิ์เดิม แยก Live player สำหรับคิวจาก Music settings
- ตัวแก้ Embed นำเข้าและคัดลอก JSON ของข้อความและ Embed พื้นฐานได้ นำเข้าแล้วแก้หรือดูพรีวิวก่อนกดบันทึกหรือส่งได้
- ตรวจ lint, TypeScript, build, unit 235 และ integration 135 ผ่าน เปิด 56 มุมมองที่ 1,440 และ 390 px รวม 112 ครั้ง ทุกครั้งได้ HTTP 200 โดยไม่พบ API error หรือหน้าล้น ทดสอบนำเข้า คัดลอก บันทึกแบบร่าง และบันทึกเพลย์ลิสต์กับ Discord จำลอง ดู [ตารางเทียบฟังก์ชันและงานค้าง](docs/HANDOFF.md#dashboard-references-2026-12-09)

**9 ธันวาคม 2026 · Profile Bot เลือกฟอนต์ เอฟเฟกต์ และสีชื่อ**
- ย้าย Bot profile มาไว้ในเมนู Server โดยตรง ลิงก์เดิมยังเปิดได้ เลือกฟอนต์ เอฟเฟกต์ สีเดี่ยวหรือไล่สีจากตัวเลือกสีหรือ HEX ดูพรีวิวก่อนบันทึก และคืนค่าเริ่มต้นได้
- ส่งเฉพาะรูปแบบชื่อของ Prism ในเซิร์ฟเวอร์ที่เลือก ให้ Discord ยืนยันผลก่อนแสดงว่าบันทึกแล้ว ฟอร์มชื่อเล่น คำแนะนำตัว และรูปยังใช้การบันทึกเดิม
- ตรวจด้วย Node 24 และ Discord จำลองบนเดสก์ท็อปและมือถือ พร้อมทดสอบบันทึก รีโหลด คืนค่า และกรณี Discord ไม่ยืนยัน ดู [รายละเอียดและงานตรวจต่อ](docs/HANDOFF.md#bot-profile-style-2026-12-09)

**9 ธันวาคม 2026 · ปรับขั้นตอนในแดชบอร์ดจาก Blockd**
- เพิ่มหน้าตั้งค่าทั้งหมดให้ค้นหาและกรองตามหมวด เมนูแสดงตามสิทธิ์ของผู้ใช้ในเซิร์ฟเวอร์ เพิ่มทางเข้าตั้งค่ากฎ Auto Reaction จากเครื่องมือข้อความ
- แยก Tickets เป็น Settings, Panels, History และ Analytics เก็บลิงก์เดิม `?view=tickets` ไว้ที่ Settings ประวัติไม่แสดงผลของตัวกรองเดิมระหว่างโหลด และแจ้งเมื่ออ่านฐานข้อมูลไม่ได้
- ตรวจในเครื่องด้วย PostgreSQL และ Discord จำลอง เปิด 55 มุมมองที่ 1,440 และ 390 px รวม 110 ครั้ง ทุกครั้งได้ HTTP 200 โดยไม่พบ API error หรือหน้าล้น ตรวจบันทึก Ticket, เผยแพร่แผง, สลับสถานะประวัติ และบันทึกกฎ Auto Reaction ผ่านเบราว์เซอร์ทั้งสองขนาด
- `lint`, `typecheck`, build, unit 231 และ integration 134 ผ่าน งานค้างเทียบฟังก์ชันเฉพาะ Blockd อยู่ใน [บันทึกส่งต่องาน](docs/HANDOFF.md#blockd-workflows-2026-12-09)

**9 ธันวาคม 2026 · /help แบบรายการเดียว, การ์ด /play, ห้องเพลงพิมพ์ชื่อเพลงได้, /tts เสียงภาษาไทย** (commit บน `main` แล้ว push · migration ใหม่ **ยังไม่ได้รันบน Production**)
- `/help`: ถ้าคำสั่งรวมไม่เกิน 25 บรรทัด แสดงเป็นรายการเดียว ไม่มีเมนูหมวด (เกินจึงแยกหมวดเหมือนเดิม) · มีคำอธิบายไทยของ `/tts`
- `/play`: Worker ส่งข้อมูลเพลงเป็น JSON (`withCard`) เว็บวาดเป็นการ์ด: ปก ชื่อเพลง ศิลปิน ความยาว ลำดับคิว ผู้ขอ (`lib/music/card.ts`) ไม่มีโฆษณา
- ห้องเพลงจาก `/setup`: พิมพ์ชื่อเพลงหรือวางลิงก์ในห้องเพื่อเล่น (ลบข้อความ ตอบเป็นการ์ดที่หายไปใน 20 วินาที) · แผงใหม่สองภาษา บอกผู้ขอ ห้องเสียง คิวถัดไป 5 เพลง · ปุ่ม Loop (ปิด/เพลงนี้/ทั้งคิว) และปุ่ม "ขอเพลง" เปิดกล่องค้นหา · `/setup` ต้องมี Manage Messages ในห้องนั้นเพิ่ม
- `/tts join|voice|leave`: อ่านข้อความในห้องแชทที่พิมพ์คำสั่ง (และแชทของห้องเสียง) เฉพาะคนในห้องเสียงเดียวกัน ค่าเริ่มต้นเสียงไทย ใช้เสียง Google Translate ผ่าน HTTP source ของ Lavalink (`apps/voice-worker/src/tts.ts`) · เปิด TTS กับเพลงพร้อมกันไม่ได้ · ออกเองเมื่อห้องเสียงว่าง · คู่มือภาษาไทยที่ `/docs/tts`
- Worker เพลงขอ intent Message Content แล้ว: ต้องเปิด Message Content Intent ใน Developer Portal ไม่งั้น Worker เพลงเริ่มไม่ได้ (มีข้อความบอกสาเหตุ) · Lavalink ต้องตั้ง `sources.http: true`
- Migration `20261209000100_prism_music_loop_tts.sql` เพิ่มคำสั่ง `loop`, `tts-join`, `tts-leave`, `tts-voice` ใน check constraint ของ `prism.music_commands` · ลองรันบน Production ผ่าน Supabase แล้วถูกปฏิเสธสิทธิ์ ต้องให้เจ้าของรันเอง
- ตรวจ: web lint, typecheck ผ่าน · unit 238/238 · integration 136/136 (Postgres ในเครื่อง) · build ผ่าน · voice-worker build + test 53/53 · ยังไม่ได้ทดสอบกับ Discord และ Lavalink จริง
- ขั้นต่อไป: รัน migration บน Production → เปิด Message Content Intent → ตั้ง `http: true` บน Lavalink → deploy Worker ใหม่ → ลอง `/setup`, พิมพ์ชื่อเพลงในห้อง, `/tts join`

**9 ธันวาคม 2026 · เอาชื่อบอทเดิมออกจากทั้งรีโป** (commit บน `main` แล้ว push)
- โค้ด/สคริปต์: คอมเมนต์ใน `register-global-commands.mjs`, `apps/voice-worker/setup.sh` (ตอนนี้บอกว่าตั้ง `/help`, `/ping`, `/status`), `apps/voice-worker/README.md`
- เทสต์: ลบเทสต์คำสั่งเก่าใน `interactions.test.ts` และไฟล์ `schema-references.test.ts` (กันโค้ดกลับไปอ่าน view ชื่อเดิม ซึ่งถูกลบจากฐานข้อมูลแล้ว), แก้ข้อความใน `help.test.ts` และ `overview-health.test.ts`
- Migration: เปลี่ยนชื่อเป็น `20261205000100_prism_drop_legacy_views.sql` และเหลือแค่ `select 1` (รันบน Production ไปแล้ว ฐานข้อมูลใหม่ไม่เคยมี schema นั้น)
- เอกสาร: README, HANDOFF, DASHBOARD-ROADMAP, PRODUCTION-AUDIT เขียนเป็น "ชื่อเดิม" แทน
- ตรวจ: `git grep -i` หาชื่อเดิมไม่เจอแล้ว · lint, typecheck ผ่าน · unit 231/231 · integration 134/134 (Postgres ในเครื่อง) · build ผ่าน
- ยังเหลือนอกรีโป (รอเจ้าของตัดสินใจ): ตารางและฟังก์ชันชื่อเดิมใน Supabase Production (6 ตาราง, 4 ฟังก์ชัน, รวม 2 แถว ไม่มีอะไรพึ่งพา), ตัวแปร site URL ชื่อเดิมใน Vercel (ไม่มีโค้ดอ่าน), ประวัติ git และประวัติ migration ของ Supabase (แก้ไม่ได้ถ้าไม่เขียนประวัติใหม่)

**9 ธันวาคม 2026 · ภาพเปิดหน้าแรกเล่นครั้งเดียวต่อ session, แก้คำโฆษณาแจ้งเตือนไลฟ์** (push แล้ว `76e5cac` · Production READY · เข้าหน้าแรกซ้ำบน Production แสดง hero ทันที และการ์ดขึ้น "Live alerts")
- `components/fui/hero.tsx`: ภาพเปิด 3.8 วินาทีเคยเล่นทุกครั้งที่เข้าหน้าแรก ตอนนี้จำใน `sessionStorage` (`prism-boot-seen`) เมื่อเล่นจบหรือกด Skip ครั้งต่อไปใน session เดียวกันแสดง hero ที่เสร็จแล้วทันที · `fui.css` เพิ่ม `.fui.boot-seen` ปิด transition ชั่วคราวให้ไม่มีภาพจางเข้า แล้วเอา class ออกหลังวาดเสร็จ 2 เฟรม
- หน้าแรก การ์ด "TikTok LIVE alerts · Instant go-live posts" เปลี่ยนเป็น "Live alerts · Post to Discord when you go live on Twitch, YouTube or TikTok" ตรงกับ `lib/product.ts` และ docs (YouTube ตรวจเป็นรอบ, TikTok ต้องมี relay ที่อนุญาต จึงไม่ใช่ "ทันที")
- ข้อความเพลงบนเว็บ: เจ้าของให้คง Spotify ไว้ (จะเปิดใช้ ตอนนี้ `application.yml` ยังตั้ง `spotify: false`) และเอา Apple Music ออก แก้ที่หน้าแรกและ `lib/product.ts` แล้ว (commit บน `main` ในเครื่อง ยังไม่ push) · ฝั่งบอทยังอ้าง Apple Music ใน `lib/music/commands.ts` (คำอธิบาย `/music play`) และ `apps/voice-worker/src/music-copy.ts` และ Lavalink ยังเปิด `applemusic: true`
- ตรวจแล้ว: lint, typecheck ผ่าน · `npm test` 226/226 · build ผ่าน · เปิด localhost เข้าหน้าแรกครั้งแรกเล่นภาพเปิดจนจบ ครั้งที่สองแสดง hero ทันที · เปิด `/dashboard` ตอนล็อกอินบน Production ผ่าน Chrome ของเจ้าของ ไม่มีบัญชีหรือปุ่มเชิญซ้ำแล้ว
- ขั้นต่อไป: push การแก้ข้อความเพลง · เปิด Spotify บน Lavalink จริง

**9 ธันวาคม 2026 · เอาปุ่ม "Add to Discord" ออกจากหัว `/dashboard`** (push แล้ว `d85dc4b` · Production READY · เปิดดูตอนล็อกอินแล้วถูกต้อง)
- ปัญหา: ปุ่มเชิญที่หัวหน้าซ้ำกับทางเชิญอื่นในหน้าเดียวกัน คือการ์ดเซิร์ฟเวอร์ที่ยังไม่มี Prism ใน server picker (กดแล้วเชิญเข้าเซิร์ฟเวอร์นั้น) และลิงก์ "Missing a server? Invite Prism to Discord" ท้ายหน้า (เจ้าของแจ้ง)
- แก้: ลบปุ่ม `#invite-bot` ใน `dashboard/page.tsx` · ปุ่มเชิญในกล่องแจ้ง "เชิญไม่สำเร็จ" ยังอยู่ · ตอนยังไม่ล็อกอิน แถบบนยังมีปุ่ม Add to Discord
- ตรวจแล้ว: lint, typecheck ผ่าน · `npm test` 226/226 · ยังไม่ได้เปิดดูหน้าตอนล็อกอินจริง
- ขั้นต่อไป: เปิด `/dashboard` ตอนล็อกอินบน Production

**9 ธันวาคม 2026 · `/dashboard` แสดงบัญชีซ้ำสองที่** (push แล้ว `176614d` · Production READY)
- ปัญหา: ตอนล็อกอิน หัวหน้า `/dashboard` มีกล่องบัญชี (avatar, ชื่อ, SIGNED IN · DISCORD, Sign out) ซ้ำกับปุ่มบัญชีบนแถบบนที่มี Sign out อยู่แล้ว (เจ้าของแจ้งพร้อมภาพหน้าจอ)
- แก้: ลบกล่องบัญชีออก ช่องนั้นแสดงปุ่ม "Add to Discord" (เชิญ Prism) ทุกสถานะแทน · ลบ `FuiAccount` ใน `components/dashboard/dashboard-shell.tsx` และ `.fui .acct` ใน `fui.css` ที่ไม่มีที่ใช้แล้ว · Sign out ยังกดได้จากปุ่มบัญชีบนแถบบน
- ตรวจแล้ว: lint, typecheck ผ่าน · `npm test` 226/226 · build ผ่าน · ยังไม่ได้เปิดดูตอนล็อกอินจริง (ไม่มี session ในเบราว์เซอร์ที่ใช้ตรวจ)
- ขั้นต่อไป: เปิด `/dashboard` ตอนล็อกอินบน Production

**9 ธันวาคม 2026 · เพิ่มเมนูบนมือถือ (จอ ≤700px)** (push แล้ว `9274836` · Production ขึ้นภายใน ~1 นาที · เปิดเมนูที่ 375px บน Production แล้วแสดงครบ)
- ปัญหาเดิม: `fui.css` ซ่อนลิงก์ Features/Commands/Docs/Status, ปุ่ม Log in และปุ่มภาษาเมื่อจอ ≤700px แต่ `FuiNav` ไม่มีเมนูมาแทน คนใช้มือถือไปหน้าอื่นจากแถบบนไม่ได้ (พบตอนตรวจดีไซน์ด้วย skill audit-ai-design-slop)
- `components/fui/fui-shell.tsx`: เพิ่มปุ่มเมนู (☰/✕) ท้ายแถบบน เปิดแผงใต้แถบที่มี ช่องค้นหา, ลิงก์ 4 หน้า (หน้าปัจจุบันมีแถบสีฟ้า), Log in (เฉพาะตอนยังไม่ล็อกอิน) และปุ่มภาษา · ปิดเมื่อกดลิงก์, กด Esc (โฟกัสกลับปุ่มเมนู), แตะนอกแผง, เปลี่ยนหน้า หรือขยายจอเกิน 700px · `aria-expanded`/`aria-controls` ครบ
- `app/fui.css`: ปุ่มค้นหาย้ายเข้าไปในเมนูเมื่อจอ ≤700px (เดิมซ้อนโลโก้ที่ 375px) · โลโก้ 32px · ตอนล็อกอินปุ่ม Dashboard เป็นไอคอนอย่างเดียว · จอ ≤360px ลดโลโก้เหลือ 28px และเอาไอคอนออกจาก Add to Discord · จอคอมไม่เปลี่ยน
- ตรวจแล้ว: `npm run lint` ผ่าน · `npm run typecheck` ผ่าน · `npm test` 226/226 · `npm run build` ผ่าน · เปิด dev server: 320/360/375/700/1440px ไม่ล้นจอ ไม่ซ้อนกัน, เปิด/ปิดเมนู, Esc, กดลิงก์ Commands แล้วเปลี่ยนหน้าและเมนูปิด, ช่องค้นหาในเมนูเปิด palette · สภาพตอนล็อกอินตรวจโดยจำลอง DOM ปุ่ม Dashboard + avatar ที่ 320px (ไม่ได้ล็อกอินจริง)
- ยังไม่ได้ทำ: push, deploy, ตรวจบนมือถือจริง และตรวจตอนล็อกอินจริง
- ขั้นต่อไป: push แล้วเปิด Production บนมือถือ ลองเมนูทั้งตอนล็อกอินและไม่ล็อกอิน

**9 ธันวาคม 2026 · /help แบบ embed, แก้คำอธิบาย /help ชื่อเก่า, ตรวจทุกฟีเจอร์ในแดชบอร์ด** (commit บน `main` แล้ว push)
- `/help` ใหม่ (`lib/discord/help.ts`, `help-server.ts`): embed "คำสั่งยอดนิยม" แยกหมวด กดชื่อคำสั่งเพื่อใช้ได้ (command mention จาก id ที่ Discord ลงทะเบียนจริง) แสดงเฉพาะคำสั่งของโมดูลที่เปิดในเซิร์ฟเวอร์นั้น + คำสั่งที่แอดมินสร้างเอง · เมนูเลือกหมวดเปิดคำสั่งและคำสั่งย่อยทั้งหมด (แก้ข้อความเดิม ไม่ส่งใหม่) · ปุ่มลิงก์ แดชบอร์ด / คำสั่งทั้งหมด / ช่วยเหลือ (ถ้าตั้ง `PRISM_SUPPORT_DISCORD_URL`) · ไทย/อังกฤษตามภาษาของ Discord · อ่านรายการจาก Discord ไม่ได้ก็แสดงชื่อคำสั่งแทน · ไม่มีบอท config ยังตอบข้อความเดิม
- คำอธิบาย /help ที่ยังเป็นชื่อบอทเดิม: คำสั่ง global บน Discord ยังเป็นชุดเก่า (ไม่เคยรัน `register-global-commands.mjs`) → `/help` ตรวจคำสั่ง global ทุกครั้งที่อ่าน ถ้าไม่ตรงชุดของ Prism (`lib/discord/global-commands.ts`) จะ PUT ชุดใหม่ (ไม่เกินทุก 10 นาที) **มีผลหลังมีคนพิมพ์ /help ครั้งแรกหลัง deploy** แล้ว Discord อาจใช้เวลาสักพักกว่าคำอธิบายในรายการคำสั่งจะเปลี่ยน
- ตรวจฟีเจอร์ (ในเครื่อง, Postgres 16 + migration 34 ไฟล์ + fake Discord): unit 233/233 · integration 134/134 · worker 49/49 · เปิดครบ 51 view ที่ 1440/390 ไม่มี JS error (มีแค่รูป avatar ภายนอกโหลดไม่ได้เพราะ sandbox) · กรอกและกด Save ทุก view: บันทึกลง DB/Discord ได้ทุกตัว ที่ไม่ผ่าน 5 จุดเป็นการตรวจข้อมูลที่ถูกต้อง (ไม่เลือกบทบาท/ห้อง, ห้องซ้ำกับ counter, Reactions & roles ไม่ใส่ข้อความ: ลองด้วยลิงก์ข้อความจริงได้ 201) · คำสั่ง 46 ตัวที่ลงทะเบียนได้มีใน Commands guide และมี handler ครบ
- สถานะ Production (9 ธ.ค.): Gateway shard 0 เชื่อมต่อ 4 เซิร์ฟเวอร์ (Member Worker ทำงาน) · งานตามเวลาผ่าน GitHub Action ทุก 5 นาที · **ยังใช้ไม่ได้**: เพลง (Lavalink unconfigured), แจ้งเตือนไลฟ์ (ไม่มีคีย์ Twitch/YouTube/TikTok บน Vercel) · ยังไม่ได้ยืนยันบน Prod: AI summary (ต้องล็อกอิน), privileged intents (Message Content สำหรับ autoresponders/logs, Server Members) ใน Developer Portal
- ยังไม่ได้ทดสอบ `/help` ใหม่ใน Discord จริง (ไม่มี bot token ในเซสชันนี้)

**8 ธันวาคม 2026 · แก้ nav ตอนล็อกอินซ้อนกัน (ตรวจด้วย skill better-ui)** (commit บน `main` แล้ว push)
- สาเหตุ: คอลัมน์ขวาของ nav กว้างตายตัว `1fr` (~363px ที่ 1440) แต่ค้นหา + แดชบอร์ด + ชิปบัญชี + ภาษา ใช้ ~410px เมื่อชื่อยาว รอบก่อนทดสอบด้วยชื่อสั้น "rm" จึงไม่เห็น → คอลัมน์ขวาขยายตามเนื้อหา (`minmax(max-content,1fr)` เฉพาะจอ >700px) ปุ่มไม่หดทับกัน ชื่อตัดที่ 112px และซ่อนชื่อเหลือรูปเมื่อจอ ≤1200px
- ชื่อขึ้น "Discord" แทนชื่อจริง: cache ตัวตนอยู่ในหน่วยความจำแยกต่อ instance และดึงรายชื่อเซิร์ฟเวอร์ที่ Discord จำกัดความถี่ → เก็บชื่อและรูป Discord ไว้ใน session cookie (เข้ารหัสอยู่แล้ว) ตอนล็อกอิน/เชิญบอท `/api/auth/session` อ่านจาก cookie, session เก่าที่ยังไม่มีชื่อค่อยถาม Discord · ถ้าถามไม่ได้ขึ้น "บัญชี" กับไอคอนคน
- ไอคอนปุ่มแดชบอร์ดเป็นจุด: หน้าเก่ายังถือ sprite ชุดเก่าหลัง deploy (เปลี่ยนหน้าแบบ client) → icon ใน nav ใส่ path ตรง ไม่พึ่ง sprite
- ตาม better-ui: hover อยู่ใน `@media (hover:hover)`, รัศมีเมนู 16px = รายการ 9 + padding 6 + ขอบ 1, เส้นขอบรูป avatar `oklch(1 0 0 / .1)`, ปิด animation เมื่อ reduced motion, focus-visible ในเมนู
- ตรวจแล้ว (local): lint · typecheck · test 226/226 · test:integration 119/119 (เพิ่ม: callback เก็บ viewer, ตรวจ URL รูปต้องเป็น cdn.discordapp.com) · build · Playwright วัดกรอบทุกปุ่มใน nav ไม่ทับกันที่ 1440/1280/1100/800/390 TH+EN ทั้งชื่อยาวและไม่มีชื่อ
- หมายเหตุ: ผู้ใช้ที่ล็อกอินไว้ก่อนรอบนี้จะเห็นชื่อจริงเมื่อ Discord ตอบ หรือหลังล็อกอินใหม่

**8 ธันวาคม 2026 · รอบ D: ปรับตามคำขอเจ้าของ (nav ตอนล็อกอิน, แยกกลุ่มเซิร์ฟเวอร์, ข้อความแดชบอร์ด)** (commit บน `main` แล้ว push)
- เอาปุ่ม "เล่นหน้าโหลดอีกครั้ง" ออกจากหน้าแรก · เอาเส้นสีฟ้าด้านซ้ายของรายการที่เลือกออกทุกที่ (sidebar แดชบอร์ด, หมวดคำสั่ง, เมนูคู่มือ) เหลือแค่พื้นสีจาง
- Navbar ตอนล็อกอินแล้ว: ปุ่ม "แดชบอร์ด" + ชิปรูป/ชื่อ Discord มีเมนู (เซิร์ฟเวอร์ของฉัน, เพิ่ม Prism, ออกจากระบบ) แทน "เข้าสู่ระบบ / เพิ่มใน Discord" · `/api/auth/session` คืน `viewer {name, avatarUrl}` จาก cache ตัวตน 2 นาทีเดิม (`readDiscordIdentity`) ไม่ยิง Discord ทุกหน้า
- หน้าเลือกเซิร์ฟเวอร์แยกกลุ่มเหมือนเดิม: "พร้อมจัดการ" (มี Prism) · "เชิญ Prism ก่อน" · "ยังตรวจสอบไม่ได้" มีจำนวนและคำอธิบายแต่ละกลุ่ม · ข้อมูลตัวอย่างให้เซิร์ฟเวอร์สุดท้ายเป็น "ยังไม่มีบอท" เพื่อเห็นทั้งสองกลุ่ม
- หน้าแรก: เอาส่วนจากหน้าแรกแบบเดิมที่แบบใหม่ไม่มีกลับมาในดีไซน์ concept: "ลองดูแดชบอร์ด Prism" (ตัวเลข/กิจกรรมตัวอย่าง) และ "Prism ในชุมชนของคุณ" (ตัวอย่างข้อความ Discord + ลิงก์ชุมชน) · ส่วนที่ซ้ำ (6 เหตุผล, Sound Lab, FAQ, CTA) คงไว้ชุดเดียว
- แดชบอร์ด: sidebar, กลุ่ม, หัวหน้า, แท็บ, ช่องค้นหา เป็นภาษาไทยเมื่อเลือกไทย (`?view=` เดิม) · ทุกหน้ามีคำอธิบายใต้หัวข้อ · แท็บบนมือถือไม่บีบติดกันแล้ว
- ตรวจแล้ว (local): lint ผ่าน · typecheck ผ่าน · test 226/226 · build ผ่าน · ภาพหน้าเลือกเซิร์ฟเวอร์/เมนูบัญชี/แดชบอร์ด/หน้าแรก TH+EN ที่ 1440/390 (ใช้ข้อมูล preview + จำลองคำตอบ session) ไม่มี JS error ไม่ล้นแนวนอน
- ยังค้าง: เนื้อหาในแผงตั้งค่าของแดชบอร์ด (เช่น Server status, ฟอร์มแต่ละโมดูล) ยังเป็นภาษาอังกฤษ ต้องแปลรายคอมโพเนนต์ใน `components/dashboard/*` · ยังไม่ได้ตรวจกับบัญชี Discord จริงบน Production

**8 ธันวาคม 2026 · รอบ C: ทุกหน้าใช้ดีไซน์ concept** (commit บน `main` แล้ว push)
- Features (`components/product/feature-grid.tsx`: `.seg` + `.fgrid` + `.panel.feat`), Commands (`command-directory.tsx`/`command-card.tsx`: `.cgrid/.cats/.ctools/.cgh/.clist`, แถวคำสั่งเหมือน `.cmd` ของ concept กดแล้วกางรายละเอียดเดิม: syntax ตัวอย่าง สิทธิ์), Docs (`guide-page.tsx`/`docs-menu.tsx`/`guide-reference.tsx`: `.dgrid/.dnav/.art/.steps/.toc`), Status (`status-board.tsx`/`shard-board.tsx`: `.sum/.shards/.svc/.ticks/.legend` กับข้อมูลตรวจจริงจาก `/api/status`) เขียนใหม่ตาม markup ของ concept
- หน้าอื่น (FAQ, Plans, Terms, Privacy, Leaderboard, Cards, features/music|rooms|tickets, invite/setup, 404, error) ใส่กรอบ concept: breadcrumb อัตโนมัติ (`FuiAutoCrumb` ใน `components/fui/fui-shell.tsx`), หัวหน้าแบบ `.ph1` (เส้นไล่สีใต้หัว), คำท้ายหัวข้อไล่สี (`components/fui/accent-title.tsx` ตัดคำไทยด้วย `Intl.Segmenter`), ปุ่ม/ช่องกรอก/panel แบบ concept
- ลบ wrapper `.site-v2` และ `app/site.css` (ธีมเก่าที่ชนกับ concept) ย้ายตัวแปรสีไปไว้ที่ `.fui` ใน `app/fui.css`
- ตรวจแล้ว (local): lint ผ่าน · typecheck ผ่าน · test 226/226 · build ผ่าน · ภาพ Features/Commands/Docs/Status เทียบ concept ที่ 1440/390 ตรงกัน · หน้าอื่นทั้ง 10 หน้าไม่มี JS error ไม่ล้นแนวนอนที่ 1440/390 · style diff หน้าแรกและ /login ยังเป็นศูนย์
- ยังไม่ได้ตรวจ: Production หลัง deploy · แดชบอร์ดหลังล็อกอินจริง

**8 ธันวาคม 2026 · ตรวจละเอียดหน้าแรก/หน้า login เทียบ concept (เจ้าของบอกยังไม่เหมือน)** (commit บน `main` แล้ว push)
- วิธีตรวจ: สคริปต์ Playwright เทียบ computed style ทุก element ระหว่าง concept กับเว็บ (ขนาดตัว น้ำหนัก ระยะ ขอบ สี) ไม่ได้ดูด้วยตาอย่างเดียว · Production ภาษาอังกฤษตรงกับ concept แล้ว ต่างที่ภาษาไทย (cookie `prism-language=th`) และจุดเล็ก ๆ จาก CSS เดิม
- แก้: หัวข้อการ์ด (h3) ใน "6 เหตุผล" และ Sound Lab เป็นตัวบางเพราะ Tailwind preflight + `h1,h2,h3{line-height:1.18}` ใน globals.css → คืนค่า default ของเบราว์เซอร์เฉพาะใน markup ของ concept (ใน `@layer base` ไม่ทับ utility ของแดชบอร์ด) · ระยะห่างป้าย mono (`p.m`) · panel ของ Sound Lab มี padding 28px เกินจาก `.panel` เดิม · ภาษาไทย: หัวข้อ hero สระ/วรรณยุกต์ชนกันและตัดบรรทัดแปลก → line-height สำหรับภาษาไทยและแบ่ง 3 บรรทัดแบบ concept ("ดูแลชุมชน / Discord / จากที่เดียว")
- ตรวจแล้ว (local): style diff หน้าแรกและ /login เทียบ concept เหลือแค่ต่างกันเศษพิกเซลและปุ่มภาษา · ภาพภาษาไทย 1440/390 ไม่มีตัวอักษรถูกตัด · lint ผ่าน · typecheck ผ่าน · test 226/226 · build ผ่าน
- ยังค้าง: รอบ C (Features, Commands, Docs, Status และหน้าอื่น) ใช้ markup ของ concept

**8 ธันวาคม 2026 · ทำเว็บให้ตรงกับ concept แบบเป๊ะ (เจ้าของบอกว่ารอบก่อนไม่เหมือน, หน้าโหลดไม่ขึ้น, หน้า login ไม่ใช่)** (commit บน `main` แล้ว push)
- แนวทางใหม่: ใช้ CSS/HTML/JS ของ `docs/previews/prism-fui-concept.html` ตรง ๆ แทนการตีความใหม่ · `app/fui.css` = CSS ของ concept ที่ scope ใต้ `.fui` ด้วยสคริปต์ (ตัด LOGO FONT และ router `[data-view]` ออก) · `components/fui/symbols.ts` = SVG sprite ของ concept (โลโก้ ไอคอน)
- ทำแล้ว (รอบ A): `components/fui/fui-shell.tsx` (root `.fui` ที่ตั้ง `data-v`/`booting`, film grain, nav.top, ช่องค้นหา palette, footer.site) แทน Navigation/Footer เดิมใน `app/(web)/layout.tsx` · หน้าแรกเขียนใหม่ตาม concept: `components/fui/hero.tsx` (three.js 0.147 + UnrealBloom, HUD กรอบติดตาม, boot ที่เล่นทุกครั้งที่เปิดหน้าแรกพร้อมปุ่ม Skip/Replay), 6 เหตุผล, Sound Lab (`components/fui/sound-ring.tsx`), FAQ, CTA · หน้าใหม่ `/login` (`app/(web)/(site)/login/page.tsx`) ตาม concept ปุ่ม Continue with Discord ไป `/api/auth/discord?returnTo=` จริง (กรอง returnTo ให้เป็น path ในเว็บเท่านั้น) · ปุ่ม Log in ใน nav ไป `/login` · ลบ EntranceSplash/light-field/hero-field เดิม · เพิ่ม dependency `three@0.147.0`, `@types/three@0.147.0`
- ตรวจแล้ว (local): lint ผ่าน · typecheck ผ่าน · test 226/226 · build ผ่าน · Playwright (WebGL swiftshader) เทียบภาพกับ concept ที่ 1440/390: หน้าโหลด หน้าแรก และ /login ตรงกับ concept ไม่มี JS error ไม่ล้นแนวนอน
- รอบ B (แดชบอร์ด) ทำแล้ว: `/dashboard` ใช้ `.page/.crumb/.ph1/.acct/.sgrid/.panel.srv` ของ concept กับเซิร์ฟเวอร์จริง (`components/dashboard/server-picker.tsx`, ช่องค้นหาโผล่เมื่อมีเกิน 6 เซิร์ฟเวอร์) · ยังไม่ล็อกอินจะถูกส่งไป `/login?returnTo=` (ทั้ง `/dashboard` และ `/dashboard/[guildId]`) · workspace `[guildId]` ใช้ `.app/.side/.swwrap/.sg/.sft/.scrim/.bar2/.content/.ttl/.tabs` ของ concept, drawer มือถือเป็น `.fui.dopen` (`DrawerControls` ใน `components/fui/fui-shell.tsx`) แทน `MobileDashboardMenu` (ลบแล้ว) · `app/(server)/layout.tsx` ใส่ `FuiRoot` + `fui.css` (`data-v="server"`) · `GuildSection`/`DashboardNotice` เป็น `.panel .hd` ของ concept · CSS glue ท้าย `app/fui.css` ทำให้ `.button`, `.field`, checkbox (เป็นสวิตช์ `.tg`) และกล่องค้นหาเหมือน concept · `SignInGate` เดิมลบ เหลือ `components/fui/cymatics.ts` ให้หน้า login
- ตรวจแล้วรอบ B (local): lint ผ่าน · typecheck ผ่าน · test 226/226 · build ผ่าน · Playwright ด้วยข้อมูล preview ชั่วคราว (ถอดออกก่อน commit) ที่ 1440/390: sidebar, top bar, tabs, drawer มือถือ และหน้าเลือกเซิร์ฟเวอร์ตรงกับ concept ไม่มี JS error ไม่ล้นแนวนอน · env ปลอมแบบยังไม่ล็อกอิน: `/dashboard` และ `/dashboard/<id>` ส่งไป `/login?returnTo=…`
- ยังไม่ได้ตรวจ: ฟอร์มที่ต้องโหลดจาก API จริง (ในเครื่องไม่มี credential จึงขึ้นแค่ข้อความกำลังโหลด) ต้องดูบน Production หลังล็อกอิน
- ยังค้าง: รอบ C Features/Commands/Docs/Status และหน้าอื่นใช้ markup ของ concept (ตอนนี้หน้าเหล่านี้ยังเป็นเนื้อหาเดิมใต้ nav ใหม่ breadcrumb เดิมหายไป)

**8 ธันวาคม 2026 · นำดีไซน์ FUI ขึ้นเว็บจริง (รอบ 1–5: โลโก้ หน้าโหลด Navbar หน้าแรก Log in แดชบอร์ด ฟอร์ม หน้าอื่น)** (commit บน `main` แล้ว push · Vercel deploy จาก main)
- เจ้าของเลือกให้ port ดีไซน์จาก concept (`docs/previews/prism-fui-concept.html`) เข้า `apps/web` ทีละรอบ โดยคง Discord login, การบันทึกจริง และ TH/EN ไว้ ไม่ได้เอาไฟล์ mock ขึ้นแทน
- โลโก้: `components/shell/prism-mark.tsx` เพิ่ม `PrismLogotype` (Michroma + แสงแฟลร์ จาก `public/brand/prism-logotype.svg`) ใช้แทน "Prism." ใน Navbar, footer และหัว sidebar แดชบอร์ด · `PrismMark` ใช้ `public/brand/prism-fui-mark.svg`
- ไอคอน: `favicon.ico` (16/32/48), `prism-tab.png`, `icon.png`, `apple-touch-icon.png` ทำใหม่จากตัว P ของโลโก้บนพื้นเข้ม (ภาพ social card ที่อ่าน `apple-touch-icon.png` จะได้ไอคอนใหม่ด้วย)
- หน้าโหลด: `components/shell/entrance-splash.tsx` + `app/entrance-splash.css` เขียนใหม่เป็น particle light-form บน canvas 2D (ไม่ใช้ WebGL/three.js) มี HUD วงแหวน, boot log, logotype, แถบ progress, ปุ่ม Skip · ยังเล่นครั้งเดียวต่อ session (`sessionStorage 'prism-splash'`) ขั้นต่ำ 1.8 วินาที สูงสุด 5.6 วินาที และหยุดวาดหลังปิด · มือถือโลโก้เล็กลงและซ่อน boot log
- Navbar: ท้าย `app/site.css` ลิงก์เป็นตัว mono ตัวใหญ่ (เฉพาะ EN) มีเส้นไล่สี cyan→pink ใต้หน้าที่เลือก และเส้นแสงใต้ header
- ตรวจแล้ว (local): `npm run lint` ผ่าน · `npm run typecheck` ผ่าน · `npm test` 226/226 · `npm run build` ผ่าน · `next start` + Playwright ที่ 1440 และ 390: หน้าโหลดขึ้นแล้วปิดเอง, หน้าที่ 2 ไม่ขึ้นซ้ำ, ไม่มี JS error (มีแค่ 404 ของ Vercel Analytics ที่ไม่มีในเครื่อง)
- ยังไม่ได้ตรวจ: หัว sidebar แดชบอร์ดบน Production (ต้องล็อกอิน) · ผล deploy บน Vercel
- รอบ 1.1 (ตามที่เจ้าของขอ): โลโก้หนาขึ้นให้น้ำหนักใกล้หัวข้อ "Message tools" ในแดชบอร์ด (Plus Jakarta Sans 650) ด้วย stroke 6 หน่วยสีเดียวกับตัวอักษรบน path ของ Michroma (`paint-order="stroke"`) ทั้ง logotype, mark, ไอคอน และไฟล์ใน `docs/previews/brand/`
- รอบ 2 หน้าแรก: รูปคริสตัลใน hero เปลี่ยนเป็น `components/home/hero-field.tsx` (particle light-form + กรอบ tracking พิกัด, หยุดวาดเมื่อเลื่อนพ้นจอหรือแท็บถูกซ่อน) ใช้โค้ดวาดร่วมกับหน้าโหลดใน `components/shell/light-field.ts` · kicker ตัว mono, คำว่า "community." ไล่สี, การ์ด 6 เหตุผลมีมุมกรอบและเลข 01/06, FAQ ที่เปิดอยู่มีแถบไล่สี, เส้นแสงเหนือส่วนสุดท้าย (ท้าย `app/landing.css`)
- ตรวจรอบ 2 (local): lint ผ่าน · typecheck ผ่าน · test 226/226 · build ผ่าน · Playwright ที่ 1440/1024/390 ไม่มี JS error ไม่ล้นแนวนอน
- รอบ 3 Log in: เว็บจริงไม่มีหน้า Log in แยก (ปุ่ม Log in เปิด Discord popup) จึงทำสถานะ "ยังไม่เข้าสู่ระบบ" ของ `/dashboard` และ `/dashboard/[guildId]` เป็น `components/dashboard/sign-in-gate.tsx` (สนามอนุภาค Chladni ในวงเล็งพร้อม mark, ปุ่ม Sign in with Discord ลิงก์เดิมรวม `returnTo`) · การ์ดเลือกเซิร์ฟเวอร์มีมุมกรอบ เส้นไล่สีใต้หัวหน้า
- รอบ 4 โครงแดชบอร์ด: โครงเดิมตรงกับ concept อยู่แล้ว (sidebar: โลโก้ → ตัวเลือกเซิร์ฟเวอร์ → เมนู, มือถือ: ปุ่มเมนู + ตัวเลือกเซิร์ฟเวอร์ใน top bar) จึงเปลี่ยนเฉพาะสไตล์: สีโทน FUI ใน token `--d-*` ของ `dashboard.module.css`, หัวกลุ่มเมนูตัว mono, รายการที่เลือกมีแถบไล่สี cyan→pink, หัวหน้ามี eyebrow cyan และเส้นไล่สี, แท็บที่เลือกขีดเส้นไล่สี, panel ไล่สีเข้ม
- รอบ 5 ฟอร์ม: ช่องกรอก/select/checkbox/range ทุกฟอร์มในแดชบอร์ดใช้ `.field` และ accent สี cyan พร้อม focus ring เรืองแสง (ไม่ได้แตะ logic การบันทึก)
- หน้าอื่นของเว็บ (Features, Commands, Docs, Status, FAQ, Plans, Privacy): token ของ `.site-v2` ใน `app/site.css` เปลี่ยนเป็นโทนเดียวกัน eyebrow ตัว mono cyan เส้นไล่สีใต้หัวหน้า
- ตรวจรอบ 3–5 (local): lint ผ่าน · typecheck ผ่าน · test 226/226 · build ผ่าน · Playwright: สถานะยังไม่เข้าสู่ระบบ (ตั้ง env Discord ปลอมใน `next start`), รายชื่อเซิร์ฟเวอร์และ workspace ด้วยข้อมูลตัวอย่าง (แพตช์ชั่วคราวให้ `getDashboard` คืน `previewDashboard` ไม่ได้ commit) ที่ 1440/1024/390 และหน้า public 7 หน้าที่ 1440/390: ไม่มี JS error ไม่ล้นแนวนอน
- push แล้ว: `main` ที่ `1b323b3` (รอบ 1), `2ef0527` (รอบ 2), `77db0b0` (รอบ 3–5) · Vercel Production (`prism-bot`) READY ทั้งสามรอบ
- ตรวจบน Production (Playwright ไม่ล็อกอิน, 1440 และ 390): หน้าโหลดใหม่ขึ้น, หน้าแรกมี hero อนุภาค, `/brand/prism-logotype.svg` เป็นตัวหนา, `/dashboard` แสดงหน้าเข้าสู่ระบบแบบใหม่, `/features` ใช้สีใหม่ · ไม่มี JS error ไม่ล้นแนวนอน
- ยังไม่ได้ตรวจ: แดชบอร์ดที่ล็อกอินจริงบน Production (ฟอร์มเต็มแสดงเฉพาะโหมด live)
- ขั้นต่อไป: เจ้าของเปิด Production ตรวจหน้าแดชบอร์ดที่ล็อกอินแล้ว · ถ้าต้องการเปลี่ยนฟอนต์โลโก้ แก้ไฟล์ `public/brand/prism-logotype.svg`/`prism-fui-mark.svg` แล้วสร้างไอคอนใหม่

**8 ธันวาคม 2026 · แก้ทุกข้อจากผลตรวจแดชบอร์ด (หน้าโหลดไม่ขึ้นแบบสุ่ม, ข้อความผิด, แท็บมือถือ, Prism Club, งานเก็บรายละเอียด)** (commit บนเครื่องเท่านั้น ยังไม่ push ยังไม่ deploy ยังไม่ได้ตรวจบน Production)
- หน้าโหลดไม่ขึ้นแบบสุ่ม (502/503): bot อ่าน Discord ผ่าน `discordRead` ตัวเดียว (`lib/notifications/discord.ts` + `lib/discord/read-cache.ts`) ลองใหม่ 1 ครั้งเมื่อเจอ 429 ที่รอไม่เกิน 2 วินาที, 5xx หรือ timeout · cache 10 วินาทีเฉพาะบน Vercel และรวม request ที่ซ้ำกันเป็นครั้งเดียว · timeout 3 → 5 วินาที · 429/5xx ส่งเป็น `DiscordRequestError` แทนการคืน null (เดิม null ทำให้ขึ้น "Add Prism") · `button-roles.ts` และ `lib/safety/request.ts` เลิกใช้ reader ของตัวเองที่กลืน error · GET ของ 31 route map error ผ่าน `discordFailureResponse` (429 → `discord_rate_limited`, 5xx → 503 `discord_unavailable`)
- ฝั่ง browser: `lib/dashboard/retry-get.ts` ลอง GET ใหม่สูงสุด 3 ครั้งเมื่อได้ 429/502/503/504 หรือ network error (รอตาม Retry-After ไม่เกิน 5 วินาที) ใช้ใน `useDashboardData` และ panel ที่โหลดเอง 10 จุด · ใช้กับ GET เท่านั้น
- ข้อความ: "Add Prism to this server…" เป็น "Prism can’t see this server. Add Prism (or re-add it…)" ซึ่งตอนนี้จะขึ้นเฉพาะเมื่อ Discord ตอบ 403/404 จริง · Verification/Button roles/Reaction roles/Auto reacts เลิกตอบ 503 "Check that Prism is installed" · AutoMod บอกตรง ๆ ว่าขาด Manage Server
- มือถือ: แถบแท็บเป็น `components/dashboard/dashboard-tabs.tsx` เลื่อนแท็บที่เลือกเข้ามากลางจอ มีเงาจางด้านที่ยังมีแท็บซ่อน ซ่อน scrollbar เว้นระยะใต้เส้นแท็บ · Prism Club เป็นการ์ดเมื่อจอแคบกว่า `sm` · ปุ่ม Search dashboard อยู่ใต้หัวเรื่องทุกหน้าบนมือถือ
- เก็บรายละเอียด: รายการ Channels/Discord roles แสดงทีละ 50 พร้อมปุ่ม Show more (ค้นหายังครอบคลุมทุกแถว) · ลบชื่อ env (`PRISM_MEMBER_MESSAGE_CONTENT`, `PRISM_MUSIC_*`) ออกจากข้อความที่แอดมินเห็น · `/dashboard` แสดงท้าย ID เมื่อชื่อเซิร์ฟเวอร์ซ้ำ และค้นด้วย ID ได้ · ปุ่ม EN ซ้ำในแถวบัญชีของ `/dashboard` ถูกเอาออก · Shards ป้าย "Work pays at least / at most"
- ตรวจแล้ว (หลัง rebase ขึ้น `origin/main` ที่ `cb3f521`): `npm run lint` ผ่าน · `npm run typecheck` ผ่าน · `npm test` 226/226 (รวมเทสต์ใหม่ `tests/discord-retry.test.ts` 6/6) · `npm run test:integration` (ไม่มี DB) 119 ผ่าน 0 ไม่ผ่าน 15 ข้าม · ปรับ `automod.integration.ts` ให้ตรงข้อความใหม่ · `npm run build` ผ่าน · ตอน rebase มี conflict ใน `safety/route.ts` (import) และ `dashboard-shell.tsx` (รวม `compact` จาก main กับ `languageToggle` ของงานนี้)
- ยังไม่ได้ทำ: push (เจ้าของจะ push เอง) · ตรวจบน Production ด้วย Chrome ที่ล็อกอิน ทั้ง 3 เซิร์ฟเวอร์ โดยเฉพาะเปิดหลายหน้าติดกันให้ไม่เจอ 502 แล้ว และแท็บบนมือถือ
- push แล้ว: `main` ที่ `f76faf1` · Vercel Production (`prism-bot`) READY บน `f76faf1`
- ตรวจบน Production (Chrome ที่ล็อกอินแล้ว, S3, กดแท็บใน sidebar ทีละหน้าติดกันทั้ง 51 view): 51/51 โหลดครบ ไม่มีข้อความ error ไม่มีหน้าค้าง Loading · คำขอ `/api/` และ RSC 105 ครั้ง ไม่มีครั้งไหนได้ 4xx/5xx (รอบก่อนแก้เจอ 502/503 แบบสุ่ม) · ช้าสุดราว 3.3–3.6 วินาที (ticket-insights, server-logs, server-setup)
- แถบแท็บที่ความกว้าง 606 px (หน้าต่าง Chrome แคบสุดที่ย่อได้): หน้า Message tools (4 แท็บ) และ Protection (5 แท็บ) แท็บที่เลือกอยู่มองเห็น หน้าไม่ล้นแนวนอน แท็บยังพอดีแถวจึงไม่มีการเลื่อนหรือ fade ให้เห็น · ยังไม่ได้ตรวจที่ 390 px บนมือถือจริงหรือ device emulation
- ขั้นต่อไป: ตรวจแถบแท็บที่ 390 px ด้วย DevTools device mode หรือมือถือจริง

**8 ธันวาคม 2026 · ไล่ตรวจแดชบอร์ดที่ล็อกอินแล้ว ทุกหน้าและทุกแท็บ (Claude in Chrome บนเครื่องเจ้าของ)** (ตรวจอย่างเดียว ไม่แก้โค้ด · Production `6a03d9b`)
- ขอบเขต: 3 เซิร์ฟเวอร์ที่ติดตั้ง Prism × 51 view (`?view=`) ที่จอกว้าง 1280px และเซิร์ฟเวอร์ 1 ที่จอแคบ 390px (เจ้าของบอกว่าเช็กมือถือเซิร์ฟเดียวพอ) รวมหน้า `/dashboard` ช่องค้นหาเซิร์ฟเวอร์ ช่อง Search dashboard เมนูมือถือ และปุ่ม Try again **ไม่ได้กด** Save, Send, Publish, Delete, Ban, Kick, Timeout, Purge, Invite หรือปุ่มอื่นที่เปลี่ยนค่า
- ผลสรุป (รายละเอียดแยกเซิร์ฟเวอร์ > หน้า > แท็บใน [HANDOFF](docs/HANDOFF.md#dashboard-qa-2026-12-08)):
  - **หนัก**: หน้าโหลดไม่ขึ้นแบบสุ่ม API ตอบ 502/503 แล้วหน้าแสดง error แทนข้อมูล เจอทั้ง 3 เซิร์ฟเวอร์ รวม 30+ ครั้ง โหลดใหม่หรือกด Try again แล้วได้ 200
  - **กลาง**: ข้อความ error บอกให้ "Add Prism to this server" ทั้งที่ติดตั้งแล้ว · มือถือ: แถบแท็บถูกตัดโดยไม่มีอะไรบอกว่าเลื่อนได้ แท็บที่เลือกอยู่ก็ถูกตัด · มือถือ: ตาราง Prism Club คำหักกลางคำ
  - **เบา**: แท็บชิดข้อความใต้แท็บ, ตำแหน่งปุ่ม Search dashboard บนมือถือไม่เท่ากันทุกหน้า, รายการช่อง/role ยาวมาก (12,000px) ไม่แบ่งหน้า, ข้อความเตือนโชว์ชื่อตัวแปร env, ชื่อเซิร์ฟเวอร์ซ้ำแยกไม่ออก, ปุ่มภาษา EN ซ้ำสองที่
  - ไม่พบปุ่มที่กดแล้วไม่มีอะไรเกิดขึ้น ไม่มี JS error ใน console ไม่มีหน้าที่ล้นแนวนอน
- ข้อจำกัด: หน้าต่าง Chrome ย่อไม่ได้ จอแคบใช้วิธีบังคับ media query ให้เป็น 390px ในหน้าเว็บ ไม่ใช่มือถือจริง · ภาพหน้าจอเก็บเฉพาะส่วนบนของหน้า ส่วนล่างตรวจด้วยสคริปต์ (ล้นจอ, ข้อความถูกตัด, ปุ่มซ้อน) · ภาพ 212 ไฟล์อยู่ใน `.qa/2026-12-08/` บนเครื่องเจ้าของ ไม่ commit เพราะมีชื่อเซิร์ฟเวอร์ role และ ID ของ Discord
- ขั้นต่อไป: แก้ข้อ "หนัก" ก่อน (ดูสาเหตุที่น่าจะเป็นใน HANDOFF) แล้วค่อยแก้แถบแท็บบนมือถือ

**8 ธันวาคม 2026 · เพิ่ม Lavalink สำหรับทดสอบในเครื่อง** (branch `add-local-lavalink-compose` เปิดเป็น PR ยังไม่ merge)
- เพิ่ม `apps/voice-worker/lavalink/` (`compose.yaml`, `application.yml`, `.gitignore`) สำหรับให้ผู้ร่วมทดสอบรัน Lavalink 4 ในเครื่อง พร้อม youtube-plugin 1.18.2, LavaSrc 4.8.3, SoundCloud ฟังที่ `127.0.0.1:2333` เท่านั้น ไม่มี secret ในไฟล์ (รหัสผ่านและค่า Spotify อ่านจาก env) แยกจาก `compose.yaml` หลัก ไม่เปลี่ยนการตัดสินใจเรื่องไม่รัน Lavalink ใน stack หลัก
- เพิ่มหัวข้อ "Local Lavalink for testing" ใน `apps/voice-worker/README.md`
- ผลตรวจ: รัน config เดียวกันด้วย `docker run` (Docker ของเครื่องที่ทดสอบสร้าง bridge network ใหม่ไม่ได้ จึงไม่ได้ทดสอบ `docker compose up`): Lavalink 4.2.2 ตอบ `/v4/info` มี sourceManagers `soundcloud`, `applemusic`, `youtube` · `scsearch:` ล้มเหลว ("Did not detect any supported formats") บนเครื่องทดสอบ ยังไม่ทราบสาเหตุ · ยังไม่ได้ต่อกับ Music Worker หรือเล่นเสียงจริงใน Discord
- ขั้นต่อไป: ผู้ทดสอบรัน `docker compose up -d` ในโฟลเดอร์ `lavalink/` แล้วตรวจ `/play` กับ Music Worker จริง

**8 ธันวาคม 2026 · แก้ปัญหาแดชบอร์ด 8 ข้อ และให้งานตามเวลาทำงานโดยไม่ต้องมี Member Worker** (commit บน main แล้ว push · ผล deploy และ scheduled run ดูหัวข้อ "ตรวจหลัง push" ด้านล่าง)
- **งานตามเวลา**: เพิ่ม GitHub Action [`.github/workflows/community-tick.yml`](.github/workflows/community-tick.yml) เรียก `POST /api/webhooks/community-tick` ของ Production ทุก 5 นาที (และกดรันเองได้) ยืนยันตัวด้วย OIDC token ที่ GitHub เซ็นให้แต่ละรอบ **ไม่ต้องเก็บ secret ที่ไหน** เว็บตรวจลายเซ็น RS256 กับ JWKS ของ GitHub และตรวจ `aud=prism-community-tick`, `repository_id`, `job_workflow_ref` (ไฟล์นี้บน main), `ref=main`, event `schedule`/`workflow_dispatch` (`lib/community/scheduler-auth.ts`) · รับ `CRON_SECRET` (≥32 ตัวอักษร) สำหรับ scheduler อื่นได้ด้วย · เรียกจาก scheduler จะไม่เชื่อ header สถานะ gateway ของ Worker
  - ผล: giveaway จับรางวัล, scheduled messages/`/remind`, auto delete, shop status, counters, invite pruning และคิว live alerts ทำงานทุก ≤5 นาทีแม้ Worker ปิด (Worker เปิดอยู่ก็ยังเรียกทุกนาทีเหมือนเดิม) · Setup & permissions แสดง "Timed jobs every 5 minutes (scheduled GitHub Action)" แทนการเตือนว่า Worker ออฟไลน์ · YouTube นับว่ามี scheduler บน Production แล้ว · ข้อความในแดชบอร์ด/คู่มือเปลี่ยนจาก "ทุกนาที" เป็น "ภายในไม่กี่นาที"
- **(1)** ปุ่ม Sign out ท้ายแถบซ้ายเป็นไอคอน ชื่อบัญชีไม่ถูกบีบ **(2)** แผง Slowmode และแถวกฎ Auto delete จัดเป็น 2 คอลัมน์ที่ไม่บีบ **(3)** หน้า Commands บอกว่าทุกคำสั่งใช้ได้เมื่อเปิดโมดูล Beta = ยังไม่ได้ตรวจในเซิร์ฟเวอร์จริง เพิ่ม `/setup` ในรายการเพลง **(4)** Safety (Auto roles, Server logs, Raids, Protected roles, ลงโทษอัตโนมัติ) ตอบเหตุผลที่ชัด เช่น "Choose at least one role to give, or turn off Give roles when a member joins." (`safetyProblem`) **(5)** ช่อง member ID ทั้ง 8 จุด (Member actions, Warn, ตัวกรอง Cases สองช่อง, Shards ให้/หัก และตัวกรอง, Facet award, Anti-nuke trusted, Discord roles → Assign role, Activity log "Done by") เป็นตัวเลือกสมาชิก: พิมพ์ชื่อเพื่อค้น หรือวาง ID/mention ได้ แสดงชื่อ @username และรูป API ใหม่ `GET /api/dashboard/members` (ต้องมี Manage Server หรือ Prism Manager ของโมดูลนั้น, 60 ครั้ง/นาที, ส่งกลับแค่ id ชื่อ username avatar bot) **(6)** รายการบทบาท/ห้องที่ยาวเกิน 8 มีช่องค้นหาและเลื่อนได้ ยศที่ให้ได้ขึ้นก่อน **(7)** Music: Save เปิด/ปิดแล้วแผงคิวเปลี่ยนตามทันที **(8)** Live alerts → Twitch: ถ้ายังไม่ได้ต่อ Twitch บอกตรง ๆ ว่าเพิ่มบัญชีไม่ได้ ปุ่ม Save ปิดไว้ และบอกว่าต้องตั้งค่าอะไร
- ผลตรวจในเครื่อง: typecheck, lint ผ่าน · unit 220/220 · integration 134/134 (Postgres 16 ในเครื่อง) · build ผ่าน · YAML ของ workflow parse ได้ · เปิด 51 แท็บ × 1440/390px ตอบ 200 ไม่มี JS error ไม่ล้นจอ (มีแค่รูป avatar ใน greeting โหลดไม่ได้เพราะ sandbox) · กรอกฟอร์มกับ fake Discord: Safety ทุกแท็บ, Cases (warn ครั้งที่ 3 ลงโทษอัตโนมัติ), Member actions, Shards, Facets, Anti-nuke, Assign role, Scheduled, Auto delete, Music (Save ปิด/เปิดแล้วแผงคิวเปลี่ยนทันที) ผ่าน · test ใหม่: `scheduler-auth.test.ts` (token ปลอม/fork/branch อื่น/workflow อื่น/หมดอายุ/สลับ alg/แก้ claim), `members.test.ts`, `members.integration.ts`, CRON_SECRET ใน `community.integration.ts`
- ตรวจหลัง push: Vercel Production `dpl_4i7kYhppGUR7rCNwEzzBKgoUwoiU` ของ `1c831eb` READY · บน `prism-bot-community.vercel.app`: `/api/dashboard/members` ตอบ 401 เมื่อไม่ล็อกอิน (route ใหม่ขึ้นแล้ว), community-tick ตอบ 401 ทั้งไม่มี header และ JWT ปลอม, `/commands` แสดงข้อความใหม่ · Vercel `dpl_4yK6eA2XpSBYjB2Ri2RDML3tuMbP` ของ `e429a99` READY · workflow `Community tick` ลงทะเบียนแล้ว (active) · สั่งรันเอง (`workflow_dispatch`) run `48004282134` สำเร็จ: Production ยอมรับ OIDC token และตอบ 200 `{"ended":0,"sent":0,"deleted":0,"shops":0,"counters":0,"liveAlerts":0}` (ทุกงานทำงาน ไม่มีงานถึงเวลา) · รอบ schedule อัตโนมัติยังไม่เริ่มใน 27 นาทีแรกหลัง push (GitHub มักเลื่อนรอบแรกของ workflow ใหม่) ขั้นต่อไป: ดูว่ามี run event `schedule` ขึ้นในแท็บ Actions
- แก้เพิ่ม: community-tick ตอบผล `liveAlerts` ผิดช่อง (เป็นผลของ invite pruning มาตลอด ส่วนผลของคิว live alerts ถูกทิ้ง) งานทุกตัวยังทำงานเหมือนเดิม แก้แค่ JSON ที่ตอบกลับ
- ข้อควรรู้: GitHub อาจเลื่อนรอบ schedule ช้ากว่า 5 นาทีช่วงที่มีงานมาก และปิด schedule เองถ้ารีโปไม่มี commit 60 วัน (เปิดใหม่ได้ที่แท็บ Actions)
- **เจ้าของต้องทำเอง (บอทแก้ให้ไม่ได้)**: คีย์ Twitch (`TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `TWITCH_EVENTSUB_SECRET`), `YOUTUBE_DATA_API_KEY`, TikTok relay · Member Worker บนเครื่องที่เปิดตลอด สำหรับงานที่ต้องฟัง gateway (server logs, autoresponders, starboard, chambers, anti-nuke, auto role, levels จากข้อความ) · เปิด privileged intents ที่ต้องใช้ใน Developer Portal · ลงทะเบียน global commands (`register-global-commands.mjs`)

**8 ธันวาคม 2026 · ทดสอบแดชบอร์ดแบบล็อกอินในเครื่อง และไล่ตรวจทั้ง 51 แท็บ** (commit บน main และ push แล้ว · ไม่มีการเปลี่ยนโค้ดแอป)
- เพิ่ม `apps/web/tests/fixtures/prism-core.sql` สร้างตารางหลัก `prism.*` (ที่สร้างไว้นอกรีโป) จากคอลัมน์ที่โค้ดใช้ **ใช้กับ Postgres ในเครื่อง/CI เท่านั้น ห้าม apply บน Production** ตอนนี้ migration ทั้ง 34 ไฟล์ apply บน DB เปล่าได้ครบ
- เพิ่ม `apps/web/scripts/local/` (ดู README ในโฟลเดอร์): fake Discord API, preload ส่งคำขอ Discord ไปที่ fake, สร้าง session cookie, สคริปต์เปิดทุกแท็บ และสคริปต์กรอกฟอร์มแล้วกด Save/Publish ทุกแท็บ
- แก้ test ที่ตามโค้ดไม่ทัน: backup (ล้างบัญชี live alerts ก่อนเริ่ม จึงรันซ้ำบน DB เดิมได้) และ music (`/setup` ลงทะเบียนพร้อมคำสั่งเพลงตั้งแต่ `8585817`)
- ผลตรวจ: lint, typecheck ผ่าน · unit 214/214 · integration 133/133 (Postgres 16 ในเครื่อง รันซ้ำสองรอบบน DB เดิมผ่าน) · build ผ่าน
- ไล่เปิด 51 แท็บที่ 1440px และ 390px: ตอบ 200 ไม่มี JS error ไม่ล้นจอ · กรอกและกด Save/Publish ทุกแท็บกับ fake Discord: บันทึกได้แทบทุกแท็บ
- **พบปัญหา ยังไม่แก้**: (1) ชื่อบัญชีท้ายแถบซ้ายถูกบีบเหลือตัวเดียว (2) แผง Slowmode แคบ ข้อความช่วยเหลือขึ้นเป็นคอลัมน์ยาว (3) Guides → Commands ยังเขียนว่าคำสั่งอยู่ใน roadmap และติด Beta ทุกคำสั่ง (4) Auto roles/Server logs/Raids ตอบ "Check the highlighted settings" โดยไม่มีอะไรถูกไฮไลต์และไม่บอกเหตุผล (5) หลายหน้าต้องพิมพ์ Discord member ID เอง (6) รายการบทบาทใน Auto roles ถูกตัดที่ 5 รายการ (7) Music: เปิดแล้วกด Save แผงคิวยังบอกว่าปิดอยู่จนกว่าจะรีโหลด (8) Live alerts → Twitch บอกว่าบันทึกได้แม้ไม่มี credential แต่กด Save แล้วได้ "Live notifications are not configured"
- ขั้นต่อไป: แก้ข้อ 1–8 แล้ว push · งานตามเวลา (giveaway, scheduled messages, auto delete, counters, คิว live alerts) ยังต้องมี scheduler: เจ้าของตั้ง `CRON_SECRET` บน Vercel (หรือให้ Vercel token) แล้วจึงเพิ่ม GitHub Actions ที่เรียก tick ทุก 5 นาทีได้

**7 ธันวาคม 2026 · ยืนยัน Production หลังลบ /demo · ตรวจแดชบอร์ดที่ล็อกอินยังทำไม่ได้** (แก้เฉพาะ work log)
- Vercel `prism-bot` Production: `0a6af97` (ลบ /demo) READY และ `6a03d9b` (commit ล่าสุดของ main) READY, alias `prism-bot-community.vercel.app` ชี้ deploy นี้ (`dpl_D8NYUhoyS1eapFSDXC4ELapjNZbF`)
- `curl` ที่ `/demo`, `/th/demo`, `/en/demo` ได้ 301 ไป `https://prism-bot-community.vercel.app/`
- **ยังค้าง**: ไล่เปิดทุกเซิร์ฟเวอร์ ทุกหน้า และทุกแท็บใน `/dashboard` (1440px + มือถือ) ไม่ได้ทำ เพราะเซสชันนี้รันบน cloud ไม่มีเครื่องเจ้าของเชื่อมอยู่ จึงไม่มี Claude in Chrome ที่ล็อกอิน Discord ไว้ ไม่มีรายการปัญหาใหม่จากรอบนี้
- ขั้นต่อไป: เปิดเซสชันบนเครื่องเจ้าของ (Claude Desktop หรือ `claude remote-control` ในโฟลเดอร์ Prism) ที่มี Claude in Chrome แล้วตรวจแดชบอร์ดตามขอบเขตเดิม ห้ามกดปุ่มที่เปลี่ยนค่าจริง (Save, Send, Publish, Delete, Ban, Kick, Timeout, Purge)

**7 ธันวาคม 2026 · ลบหน้า /demo และเก็บกวาดโค้ดกับไฟล์ที่ไม่ใช้** ตามที่เจ้าของสั่ง (commit บน main และ push แล้ว · Vercel deploy จาก main)
- ลบหน้า `/demo` และไฟล์ที่ใช้เฉพาะหน้านั้น (แท็บ demo, มินิเกม/สุ่มการ์ด) `/demo` และ `/th|en/demo` redirect 301 ไปหน้าแรก เอาออกจาก sitemap, FAQ หน้าแรก, คู่มือ Room templates และหน้า Privacy
- ตัวเล่นเพลง ห้อง แถบแท็บ เพลงตัวอย่าง และ wallet ที่หน้าแรกยังใช้ ย้ายจาก `components/demo/` ไป `components/product/` (test เปลี่ยนชื่อเป็น `tests/wallet.test.ts`)
- ลบไฟล์ที่ไม่มีใคร import: `components/dashboard/quick-setup.tsx`, `components/features/feature-preview.tsx`, `components/home/preview-badge.tsx`, `lib/supabase/browser.ts`, `lib/supabase/server.ts` และถอดแพ็กเกจ `@supabase/supabase-js` (แอปต่อ Postgres ตรง) ลบ type ที่ไม่ใช้ 3 ตัว และ CSS class ที่ไม่มีใครอ้างใน `feature-detail`, `card-codex`, `dashboard` module (~330 บรรทัด)
- ผลตรวจ: typecheck, lint, unit 214/214, build ผ่าน · เปิด build ในเครื่องด้วย Chromium 1440/390px ที่หน้าแรก, /cards, /features/*, /docs/rooms, /privacy ไม่มี error ไม่ล้นจอ · integration ไม่ได้รัน (ไม่มี Postgres)
- ขั้นต่อไป: ตรวจว่า Production deploy สำเร็จและ `/demo` redirect แล้วตรวจแดชบอร์ดที่ล็อกอินแล้วผ่านเซสชันบนเครื่องเจ้าของ (Claude in Chrome)

**7 ธันวาคม 2026 · ตรวจหน้าเว็บ Production ด้วย Chromium (ยังไม่ได้ล็อกอิน)** (ตรวจอย่างเดียว ไม่แก้โค้ด)
- เพิ่ม `prism-bot-community.vercel.app` ใน allowlist ของ environment `prism` แล้วไล่เปิด 35 หน้าสาธารณะ (desktop 1440px และมือถือ 390px) ทุกหน้าตอบ 200 ไม่มี JS error และไม่ล้นแนวนอน `/invite` ส่งต่อไป Discord ซึ่ง sandbox ไม่อนุญาต
- พบ: `/dashboard` มีทั้ง breadcrumb "Home > Admin dashboard" และลิงก์ "← Prism home" ซ้ำกัน · Sound Lab บนหน้าแรกมีปุ่ม Play สองปุ่ม (บนวิดีโอและแถบควบคุม)
- **ยังไม่ได้ตรวจ**: หน้าเซิร์ฟเวอร์และทุกแท็บใน `/dashboard/[guildId]` เพราะต้องล็อกอิน Discord ขั้นต่อไป: ตรวจจากเซสชันที่รันบนเครื่องเจ้าของซึ่งใช้ Claude in Chrome ที่ล็อกอินไว้แล้ว
**8 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 3.9: ตัวเลือกเซิร์ฟเวอร์ใน sidebar + จอ iPad** (branch `claude/inspiring-newton-r1grlt`)
- เจ้าของส่งภาพจาก iPad: ย้ายปุ่มสลับเซิร์ฟเวอร์ไปไว้ใน sidebar ใต้โลโก้ เหนือกลุ่ม Server/Overview (จอกว้างกว่า 1000px) · จอแคบยังอยู่แถบบนข้างปุ่ม ☰ ตามเว็บจริงบนมือถือ
- คอลัมน์ขวาของ Music บนจอ iPad ข้อความ DJ role/Default volume ถูกบีบเหลือคำละบรรทัด: รวมเป็นการ์ด "Playback" ช่องเรียงบนลงล่าง, Default volume เป็นแถบเลื่อนแสดง % · แถวตั้งค่าแบบ `.row` ทุกหน้าใช้ container query ถ้าการ์ดแคบกว่า 560px ให้วางช่องใต้คำอธิบาย
- ตรวจ: หน้า Music ที่ 1180×820, 1024×768, 1440×900, 390×844 และครบ 51 แท็บที่ 1440/390 ไม่มี error ไม่มีการเลื่อนแนวนอน · อัปเดต artifact ส่วนตัวแล้ว
- ถัดไป: รอเจ้าของคอมเมนต์ / ภาพแดชบอร์ด blockd และเลือกฟอนต์โลโก้

**8 ธันวาคม 2026 · ดูเรฟ blockd.online (ยังไม่แก้ไฟล์)** (branch `claude/inspiring-newton-r1grlt`)
- เจ้าของส่งลิงก์แดชบอร์ด blockd.online มาเป็นเรฟ: เพิ่ม host `blockd.online` ใน environment `prism` แล้ว แต่หน้า `/dashboard/<id>` redirect ไป `/login` (ต้องล็อกอิน Discord) จึงเห็นแค่หน้าแรกและหน้า login สาธารณะ
- ถัดไป: รอเจ้าของส่งภาพหน้าจอแดชบอร์ด blockd ที่ล็อกอินแล้ว และบอกว่าชอบส่วนไหน

**8 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 3.8: ทุกหน้าตามโครงแดชบอร์ดเดิม + แก้กรอบบน hero** (branch `claude/inspiring-newton-r1grlt`)
- แก้บั๊ก: class `.in` ของช่องกรอกใหม่ (3.7) ไปชนกับ `.hcopy .in` และ `.form .in` ทำให้ข้อความ hero หน้าแรกและฟอร์ม Log in มีกรอบเหมือนช่องกรอก เปลี่ยนชื่อเป็น `.inp` แล้ว
- เจ้าของขอให้หน้าใหม่เหมือนหน้าเดิม (ส่งภาพ Live alerts) ซ้ำให้ลบ ไม่ซ้ำให้ใส่ และให้เช็คทุกหน้า:
  - Live alerts: เลือกแพลตฟอร์ม → delivery overview ต่อบัญชี (Edit) → Edit notification (Tracked accounts n/5 + Add account/Send test/Remove, ช่องบัญชีพร้อมคำแนะนำต่อแพลตฟอร์ม, ห้อง Discord, Message above the embed, Embed title/description, ตัวแปรกดแทรก, Embed accent, Enable live alerts, YouTube: Also announce new uploads, Save alert) + Discord message preview · ลบตาราง "Accounts 4 of 15" และ Message template เดิมเพราะซ้ำ
  - Overview: Server status (Bot gateway, Discord API, Member Worker + Members/Visible channels/Roles), Needs attention, Roles and permissions, Recent changes by admins, Live alert deliveries, AI summary + Create summary · คงกราฟ 14 วัน · ลบ Quick Setup (main ลบ `quick-setup.tsx` ไปแล้ว) และการ์ดตัวเลขที่ซ้ำ
  - Music: สวิตช์ Music, Live queue (Now playing, คิว, Add a song, Pause/Skip/Refresh/Clear queue), Saved playlists + New playlist · คง DJ role/Default volume
  - หน้ารายงานที่เดิมเป็นแม่แบบว่าง: Setup & permissions (Go-live readiness + Embed channel access), Analytics (Member growth), Ticket analytics (Reporting period, Daily totals, CSV), Invites (Inviter ranking + Link usage), Prism Club (ตารางเทียบ), Command guide, Feature library
- ตรวจ: Chromium + WebGL เปิดครบ 51 แท็บของแดชบอร์ดที่ 1440×900 และ 390×844 ไม่มี error ไม่มีการเลื่อนแนวนอน ไม่มีแท็บว่าง, สลับแพลตฟอร์ม Live alerts ได้, hero มือถือไม่มีกรอบแล้ว · อัปเดต artifact ส่วนตัวแล้ว
- ถัดไป: รอเจ้าของคอมเมนต์ และเลือกฟอนต์โลโก้ · ก่อนย้ายเข้า `apps/web` ต้อง merge `origin/main` (มี commit ใหม่ที่ branch นี้ยังไม่มี)

**8 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 3.7: ช่องตั้งค่าจริงจากแดชบอร์ดเดิม** (branch `claude/inspiring-newton-r1grlt`)
- เจ้าของขอให้เอาช่องกรอกของแดชบอร์ดเดิมมาใส่ ซ้ำกับของใหม่ให้ลบ ไม่ซ้ำและไม่รกให้ใส่: ดึงชื่อช่องจาก `apps/web/components/dashboard/*.tsx` (Toggle, NumberField, TextField, SelectField, ChannelPicker, Checklist และ `<label>`) มาเป็นแผนที่ `FIELDS` ในไฟล์ตัวอย่าง ครอบคลุม 43 แท็บ เช่น Raid protection, Anti-nuke, Server logs, Welcome/Goodbye/DM, Auto roles, Button roles, Reaction roles, Tickets, Levels, Events/Polls/Giveaways, Custom commands, Autoresponders, Shards, Profiles, Chambers, Shop status, Scheduled, Sticky, Auto delete & slowmode, Starboard, FAQ, Request composer, Staff + Backup
- ลบของซ้ำจากแม่แบบเดิม: ช่อง "Channel" และ "Who can manage this" (สิทธิ์อยู่ที่หน้า Staff & managers แล้ว) · สวิตช์เปิด/ปิดหลักของโมดูลย้ายขึ้นหัวการ์ด ไม่ซ้ำกับช่องในฟอร์ม · หน้า Music คงช่อง DJ role/Default volume ของ concept และเพิ่ม Add a song + Playlists จากของเดิม
- ช่องแบบใหม่: ตัวเลขพร้อมหน่วย, เลือกสี, วันเวลา, หลายตัวเลือกแบบปุ่ม pill, ปุ่มสั่งงาน (แสดง toast ว่าเป็นตัวอย่าง ไม่ส่งไป Discord) · แก้ค่าแล้วแถบ Save/Reset ขึ้น · มือถือเป็นคอลัมน์เดียว
- ไม่ได้ใส่: Analytics, Ticket analytics, Invites, Command guide, Feature library, Prism Club, Setup & permissions (เป็นหน้ารายงาน ไม่มีช่องกรอก)
- ตรวจ: Chromium + WebGL ทุกหน้าที่ 1440×900 และ 390×844 ไม่มี error ไม่มีการเลื่อนแนวนอน รวม 6 แท็บที่มีฟอร์มยาว · อัปเดต artifact ส่วนตัวแล้ว
- ถัดไป: รอเจ้าของคอมเมนต์ และเลือกฟอนต์โลโก้

**8 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 3.6: โครงแดชบอร์ดตามเว็บจริง** (branch `claude/inspiring-newton-r1grlt`)
- เจ้าของส่งภาพแดชบอร์ดเว็บจริงบนมือถือ ขอให้จัดโครงซ้าย/ขวาแบบนั้น (สีอิสระ): sidebar มีหัว (โลโก้ + ปุ่มปิดบนมือถือ), เมนูตามกลุ่ม, ท้ายเป็นผู้ใช้ + ภาษา + ออกจากระบบ · แถบบนฝั่งขวามีปุ่มเมนู (มือถือ) + ปุ่มสลับเซิร์ฟเวอร์ (ไอคอน ชื่อ "Switch server" ลูกศรขึ้นลง) · หัวหน้ามีชื่อกลุ่ม, หัวข้อใหญ่, คำอธิบาย, ปุ่ม "Search dashboard" แล้วตามด้วยแท็บ
- มือถือ (≤1000px): sidebar เป็น drawer เลื่อนจากซ้าย มีฉากมืดด้านหลัง ปิดด้วยปุ่ม X, แตะฉากหลัง, Esc หรือเลือกเมนู · เลิกใช้ dropdown เลือกหน้าแบบเดิม · การ์ดตัวเลขเป็น 2 คอลัมน์
- เพิ่มไอคอนเฉพาะให้เมนูที่เคยเป็นจุดธรรมดา (17 รายการ) · ย้ายกล่อง LOGO FONT ไม่ให้ทับ sidebar
- ตรวจ: Chromium + WebGL ทุกหน้าที่ 1440×900 และ 390×844 ไม่มี error ไม่มีการเลื่อนแนวนอน, เปิด/ปิด drawer และเลือกเมนูบนมือถือได้ · อัปเดต artifact ส่วนตัวแล้ว
- ถัดไป: รอเจ้าของคอมเมนต์ และเลือกฟอนต์โลโก้

**8 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 3.5: ตัวเลือกฟอนต์โลโก้** (branch `claude/inspiring-newton-r1grlt`)
- เจ้าของขอลองเปลี่ยนฟอนต์โลโก้: เพิ่มตัวเลือก "LOGO FONT" มุมซ้ายล่างของไฟล์ตัวอย่าง สลับได้ 10 แบบ (Michroma ค่าเริ่มต้น, Unbounded Light, Syne, Marcellus, Cormorant Unicase, Forum, Italiana, Fraunces Light, Playfair Display, Bodoni Moda) ทุกแบบเป็น SIL OFL จาก `@fontsource` และแปลงเป็น path แล้ว จำค่าที่เลือกไว้ใน localStorage
- ตัดออกเพราะแปลงเป็น path ไม่สำเร็จ (ตัวอักษรหาย): Cinzel, Gloock, Orbitron, Tenor Sans, Prata, Instrument Serif
- `docs/previews/brand/prism-logotype.svg` และ `prism-mark.svg` เป็นแบบ Michroma
- ตรวจ: Chromium + WebGL ทุกหน้าที่ 1440×900 และ 390×844 ไม่มี error ไม่มีการเลื่อนแนวนอน และสลับฟอนต์ได้จริง · อัปเดต artifact ส่วนตัวแล้ว
- แก้เพิ่ม: โลโก้บนหน้าโหลดในมือถือ (กว้างไม่เกิน 720px) ลดจาก 78vw เหลือ 58vw (สูงสุด 230px) ตามที่เจ้าของบอกว่าใหญ่ไป · ตรวจที่ 390×844 แล้ว
- ถัดไป: เจ้าของเลือกฟอนต์ แล้วลบตัวเลือกออก ใช้แบบเดียว

**8 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 3.4: โลโก้ตัวอักษร serif + ประกายดาว** (branch `claude/inspiring-newton-r1grlt`)
- เจ้าของไม่ชอบ "beam P" (3.2) และแบบดาวในวงแหวน + ตัวอักษรเส้นเรียบ (3.3) จึงเปลี่ยนตามเรฟใหม่ (IKIGAI, CELESTIAL, ECLYPS): คำว่า PRISM ตัว serif คอนทราสต์สูง (Bodoni Moda 400, SIL OFL, แปลงเป็น path แล้วไม่ต้องโหลดฟอนต์) ตัว I เป็นประกายดาว 4 แฉกสูงกว่าตัวอักษร มีเส้นแสงสเปกตรัมสั้นตัดกลางดาว สีมุก + แสงเรือง และประกายเล็กมุมขวาบน
- ใช้ที่ navbar, หัวฟอร์ม Log in, sidebar แดชบอร์ด, footer และหน้าโหลด · favicon เป็นตัว P + ประกาย · ไฟล์ `docs/previews/brand/prism-logotype.svg`, `prism-mark.svg` (ลบไฟล์ beam ของ 3.2 แล้ว)
- ตรวจ: Chromium + WebGL ทุกหน้าที่ 1440×900 และ 390×844 ไม่มี error ไม่มีการเลื่อนแนวนอน · อัปเดต artifact ส่วนตัวแล้ว
- ถัดไป: รอเจ้าของยืนยันโลโก้ แล้วค่อยย้ายเข้า `apps/web`

**8 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 3.2: โลโก้ใหม่** (branch `claude/inspiring-newton-r1grlt`)
- เจ้าของขอโลโก้ใหม่เพราะของเดิมไม่เข้ากับเว็บ: ออกแบบ "beam P" เป็นตัว P จากเส้นแสง ก้านสีขาว (แสงขาว) แตกเป็นแถบสเปกตรัม 3 สี (ฟ้า ม่วงคราม ชมพู) ปลายเปิด มีแสงเรือง ไม่มีรูปทรงปริซึม
- ใช้แทนภาพเดิมทุกจุดในไฟล์ตัวอย่าง (navbar, หัวฟอร์ม Log in, sidebar แดชบอร์ด, footer) + เพิ่มเหนือคำว่า PRISM บนหน้าโหลด + favicon · ไฟล์แยก `docs/previews/brand/prism-beam-mark.svg` (มีแสงเรือง) และ `prism-beam-mark-flat.svg`
- ยังไม่ได้แทน `apps/web/public/brand/prism-circular-mark.webp` ในเว็บจริง
- ตรวจ: Chromium + WebGL หน้าโหลดและ Log in ที่ 1440×900 และ 390×844 ไม่มี error ไม่มีการเลื่อนแนวนอน · อัปเดต artifact ส่วนตัวแล้ว
- ถัดไป: รอเจ้าของยืนยันโลโก้ แล้วค่อยย้ายเข้า `apps/web` (PrismMark, favicon, OG image)

**8 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 3.1: แก้ตำแหน่งโลโก้** (branch `claude/inspiring-newton-r1grlt`)
- เจ้าของบอกว่าโลโก้ภาพบนหน้าโหลดและกลางวงเรติเคิลหน้า Log in ดูไม่เข้ากัน: หน้าโหลดเปลี่ยนเป็นตัวอักษร "PRISM" ระยะห่างกว้าง + "COMMUNITY SYSTEM", หน้า Log in เปลี่ยนเป็นสนามอนุภาค cymatic (ลาย Chladni เปลี่ยนโหมดทุก ~4 วินาที, เคารพ reduced motion) โลโก้ภาพยังอยู่ที่ navbar และหัวฟอร์ม
- แก้เพิ่ม: ป้ายพิกัดบน HUD ไม่ทับกันแล้ว, ปุ่ม Skip บนมือถือย้ายไปกลางล่าง, ภาพหน้า Log in บนมือถือไม่โดน navbar บัง
- ลิงก์ Instagram ที่เจ้าของส่งมาเปิดจาก environment นี้ไม่ได้ (เครือข่ายไม่อนุญาต และต้องล็อกอิน) จึงยังไม่ได้ใช้เป็นเรฟ
- ตรวจ: Chromium + WebGL หน้าโหลดและ Log in ที่ 1440×900 และ 390×844 ไม่มี error ไม่มีการเลื่อนแนวนอน · อัปเดต artifact ส่วนตัวแล้ว
- ถัดไป: รอเจ้าของคอมเมนต์ แล้วค่อยย้ายเข้า `apps/web`

**8 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 3: หลายหน้า + Login + Dashboard** (branch `claude/inspiring-newton-r1grlt`)
- ตามที่เจ้าของสั่ง: ใช้โลโก้เดิม (`public/brand/prism-circular-mark.webp` ฝังในไฟล์) + ชื่อ "Prism." แบบเว็บจริง, Navbar เหมือนเว็บจริง (Features, Commands, Docs, Status, ค้นหา, Log in, Add to Discord, ภาษา) กดแล้วไปอีกหน้า (hash route ในไฟล์เดียว), "Six reasons" เหลือแค่ตัวเลข+ข้อความ ไม่มีรูป
- หน้าใหม่: Features (ตัวกรอง 6 หมวด ข้อความจากเว็บจริง), Commands (ค้นหา/กรองหมวดและสถานะ), Docs (Getting started), Status (การ์ดเช็กล่าสุด, shard, บริการ 5 ตัว), Log in (Discord OAuth จำลอง), เลือกเซิร์ฟเวอร์, แดชบอร์ดเซิร์ฟเวอร์ (sidebar 6 กลุ่ม 25 หน้าเหมือน `app/(server)/dashboard/[guildId]/page.tsx`, แท็บ, Overview/Music/Live alerts ออกแบบเฉพาะ, หน้าอื่นใช้แม่แบบตั้งค่า, แถบ Save เมื่อมีการแก้), ช่องค้นหาแบบ command palette
- ตรวจ: Chromium + WebGL ที่ 1440×900 และ 390×844 ทุกหน้า ไม่มี error ไม่มีการเลื่อนแนวนอน · เผยแพร่ artifact ส่วนตัว (ลิงก์เดิม)
- ถัดไป: รอเจ้าของคอมเมนต์ แล้วค่อยย้ายเข้า `apps/web`

**7 ธันวาคม 2026 · ตัวอย่าง FUI รอบ 2** (branch `claude/inspiring-newton-r1grlt`)
- เจ้าของบอกว่ารอบแรกไม่สวย จึงทำ `docs/previews/prism-fui-concept.html` ใหม่ทั้งไฟล์จากเฟรมของคลิปเรฟ (ผีเสื้อโฮโลแกรมที่มีกล่อง tracking พร้อมพิกัด, ดอกลิลลี่กับเส้นสแกน, แผง FUI ของ Behance และภาพปกของ Vimeo "FUI ECHO") โดยอนุญาต host `v1.pinimg.com`, `mir-s3-cdn-cf.behance.net`, `vimeo.com`, `player.vimeo.com`, `i.vimeocdn.com`, `f.vimeocdn.com`, `vod-adaptive-ak.vimeocdn.com` ใน environment `prism` แล้ว (ดึงวิดีโอ Vimeo ไม่ได้เพราะติดหน้าตรวจ JS ได้แค่ภาพปก)
- รอบนี้มีแสงอนุภาค WebGL (three.js 0.147 + bloom) สีฟ้าอมม่วงไปชมพูแบบเว็บปัจจุบัน หน้าโหลดจะรวมอนุภาคเป็นรูปทรงแสงแล้วกลายเป็น hero มีกล่อง tracking พร้อมพิกัดที่เกาะอนุภาคจริง, grain, scanline และโลโก้วงแหวน 6 สี ส่วนล่างมี glyph เคลื่อนไหว, วงสเปกตรัมเพลง, แดชบอร์ดตัวอย่าง, FAQ
- ตรวจ: Chromium + WebGL (swiftshader) ที่ 1440×900 และ 390×844 ไม่มี error ไม่มีการเลื่อนแนวนอน · เผยแพร่เป็น artifact ส่วนตัว
- ถัดไป: รอเจ้าของคอมเมนต์ แล้วค่อยย้ายเข้า `apps/web`

**7 ธันวาคม 2026 · ตัวอย่างดีไซน์เว็บใหม่แนว FUI (ยังไม่แตะโค้ดเว็บ)** (branch `claude/inspiring-newton-r1grlt`)
- ไฟล์ตัวอย่างหน้าเดียว [`docs/previews/prism-fui-concept.html`](docs/previews/prism-fui-concept.html): หน้าโหลดแบบ boot sequence (เรติเคิลหมุน ลำแสงขาวแยกเป็นสเปกตรัม 6 สี, log โหลดโมดูล, ปุ่มข้าม), โลโก้ใหม่ (วงแหวน + ลำแสงเข้า 1 เส้น ออก 4 สี ไม่มีรูปทรงปริซึม), hero เป็นแกนแสงแนวตั้ง + จานอนุภาค + callout A–D, ส่วนโมดูล 6 ข้อ, Sound Lab, ตัวอย่างแดชบอร์ด, FAQ ใช้ข้อความเดิมจากหน้าแรก
- ตรวจ: เปิดด้วย Chromium ที่ 1440×900 และ 390×844 ไม่มี error ใน console ไม่มีการเลื่อนแนวนอน
- ถัดไป: รอเจ้าของเลือกทิศทาง แล้วค่อยย้ายเข้า `apps/web` (`app/(web)/(site)/page.tsx`, `entrance-splash.css`, `landing.css`, ไฟล์โลโก้ใน `public/brand`)

**7 ธันวาคม 2026 · บอทเพลงเล่นได้ทุกเซิร์ฟเวอร์ที่บอทอยู่** (commit บน main ตามที่เจ้าของสั่ง)
- `PRISM_MUSIC_GUILD_IDS` ไม่บังคับแล้ว เว้นว่างไว้ Worker จะรับคำขอ `/music` ของทุกเซิร์ฟเวอร์ที่บอทอยู่ ณ ตอนนั้น (อ่านรายชื่อใหม่ทุกรอบที่เช็กคิว) เซิร์ฟเวอร์ที่เพิ่งเชิญบอทใช้งานได้ทันทีโดยไม่ต้องรีสตาร์ท ถ้าใส่ค่าไว้ จะจำกัดให้เล่นเฉพาะเซิร์ฟเวอร์ในรายการ และไม่จำกัดจำนวนที่ 25 แล้ว
- `startMusicQueue` รับ `guildIds` เป็นฟังก์ชัน; `setup.sh` ให้เว้นว่างได้; ข้อความในหน้า Dashboard → Music และ README ของ Worker อัปเดตตาม
- ทดสอบ: `npm test` ของ voice-worker ผ่าน 48/48

**6 ธันวาคม 2026 · ใช้ Lavalink ของตัวเอง (เช่นผ่าน Tailscale)** (commit บน main ในเครื่อง **ยังไม่ push**)

- เอา service `lavalink` และ `depends_on` ของ music ออกจาก `compose.yaml` ตามที่เจ้าของสั่ง Worker ต่อ node ของตัวเองผ่าน `LAVALINK_URL`/`LAVALINK_PASSWORD` (`setup.sh` ถามทั้งสองค่า ไม่สร้าง Lavalink เอง) และลบ `lavalink.yml` ที่ไม่ใช้แล้ว
- รหัส Lavalink ขั้นต่ำลดจาก 16 เป็น 8 ตัวอักษร เพื่อใช้กับ node ที่ตั้งไว้แล้ว เครื่องที่รัน Worker ต้องอยู่ใน tailnet เดียวกัน
- ผลตรวจ: worker 48/48 + typecheck · `docker compose config` ได้ members+music · ยังไม่ได้ต่อ node จริง (เครื่องนี้ไม่อยู่ใน tailnet)

**5 ธันวาคม 2026 · ใส่คำสั่งที่ยังเป็น "เร็ว ๆ นี้" ให้ใช้งานได้** ตามที่เจ้าของสั่ง (commit บน main ในเครื่อง **ยังไม่ push**)

- **Shards:** `/pay` (โอน ล็อกกระเป๋าทั้งสองฝั่งตามลำดับ กันโอนซ้ำด้วย idempotency key), `/leaderboard` (10 อันดับ), `/history` (10 รายการล่าสุด), `/slots` (สามตัวจ่าย ×4/×7/×10, สองตัวคืนเงิน), `/blackjack` (ปุ่ม Hit/Stand ไม่เก็บสถานะใน DB: สับไพ่จาก HMAC ของ id รอบ ปุ่มลงลายเซ็น หักเดิมพันตอนเริ่ม จ่ายครั้งเดียวด้วย key `bj:<รอบ>:end` · ทิ้งรอบกลางคันถือว่าเสียเดิมพัน)
- **เพลง:** `/volume percent:0–100`, `/join` (เข้าห้องแล้วออกเองถ้าว่าง 5 นาที), `/leave` (= stop) · **ต้องรัน migration `20261205000900_prism_music_join.sql` บน Production** ก่อนใช้ `/join` (เพิ่ม `join` ใน check constraint ของ `prism.music_commands`)
- **ดูแล:** `/purge amount:1–100 [member] [bots]` (ต้องมี Manage Messages ข้ามข้อความปักหมุดและเก่ากว่า 14 วัน) แทน `/clear` ในแผนเดิมเพราะชื่อชนกับ `/clear` ของเพลง
- **ทิกเก็ต:** `/ticket open|claim|close` ใช้ตรรกะเดียวกับปุ่ม (claim/close หา ticket จากห้องที่พิมพ์) ขึ้นเมื่อเปิด Tickets และ Save หน้า Tickets ตอนนี้ sync คำสั่งด้วย · แผงทิกเก็ตและ transcript ยังทำในแดชบอร์ด
- **Decorator:** ไม่ทำเป็นคำสั่ง ใช้แดชบอร์ด → Server setup (มีอยู่แล้ว) · ลบรายการ "เร็ว ๆ นี้" ที่ไม่มีจริงออกจากหน้าคำสั่ง ป้าย Room setup และ Support tickets เป็น Beta · `/help` แสดงคำสั่งครบ
- ผลตรวจ: lint, typecheck, build ผ่าน · unit 214/214 · integration 118 ผ่าน 15 ข้าม (ไม่มี Postgres ที่มี schema `prism` หลัก) · worker 48/48 · ยังไม่ได้ทดสอบใน Discord จริง

**5 ธันวาคม 2026 · คำสั่งสั้นแบบบอทดัง** ตามที่เจ้าของสั่ง (commit บน main ในเครื่อง **ยังไม่ push**)

- ดูหน้าคำสั่งของ Chompu (`/play`, `/skip`, `/queue` ฯลฯ ระดับบนสุด), Carl-bot (`/warn`, `/warns`, `/timeout`, `/giveaway`, `/reminder`) และ Koya (`/daily`, `/balance`, `/warns`, `/level`, `/tempvoice`) เปิดหน้า MEE6 แล้วแต่ดึงรายการคำสั่งไม่ได้ ส่วน Dyno เปิดไม่ได้ (proxy บล็อก docs.dyno.gg) เพิ่มโดเมนเหล่านี้ใน allowlist ของ environment `prism` แล้ว
- ชื่อใหม่ที่ Discord แสดง: `/play` `/queue` `/skip` `/pause` `/resume` `/stop` `/shuffle` `/clear` `/remove` (แทน `/music ...`), `/balance` `/daily` `/work` `/coinflip` `/dice` (แทน `/shards ...`), `/status` (แทน `/prism-status`), `/warns` (แทน `/warnings`), `/voice` (แทน `/chamber`) ส่วน `/rank`, `/levels`, `/cards`, `/profile`, `/remind`, `/warn`, `/timeout`, `/kick`, `/ban`, `/setup` และ `/help`, `/ping` ใช้ชื่อเดิม
- ทำผ่าน `lib/discord/short-commands.ts` ไฟล์เดียว: แปลงชื่อตอนลงทะเบียน (`desiredGuildCommands`) และแปลงกลับเป็นชื่อภายในตอนรับ interaction โค้ดจัดการคำสั่งไม่เปลี่ยน ชื่อเก่าที่ยังค้างใน Discord ยังทำงานจนกว่าจะถูกลบ
- ชื่อสั้นถูกกันไว้ไม่ให้ใช้เป็น custom command (ตรวจ Production แล้วไม่มี custom command ที่ชนกัน)
- **เซิร์ฟเวอร์เดิมเห็นชื่อใหม่เมื่อกด Save ในแดชบอร์ดหนึ่งครั้ง** (sync ลบชื่อเก่าและเพิ่มชื่อใหม่) global `/status` ต้องรัน `register-global-commands.mjs`
- ผลตรวจ: lint, typecheck, build ผ่าน · unit 206/206 · integration 117 ผ่าน 15 ข้าม (ไม่มี Postgres ที่มี schema `prism` หลัก) · worker 47/47 · ยังไม่ได้ทดสอบใน Discord จริง

**5 ธันวาคม 2026 · ใช้คำสั่ง / อย่างเดียว, เอาชื่อบอทเดิมออก และรัน Worker ทั้งหมดด้วยคำสั่งเดียว** ตามที่เจ้าของสั่ง (commit บน main ในเครื่อง **ยังไม่ push**)

- **คำสั่ง: ใช้ `/` อย่างเดียว** เลิก `!prism` ทั้งหมด เพลงใช้ `/music` (ผ่านเว็บ → ตาราง `prism.music_commands` → Music Worker)
  - Music Worker ไม่ขอ Message Content และ GuildMessages intent แล้ว, ต้องตั้ง `PRISM_MUSIC_DATABASE_URL` (ไม่ตั้งจะไม่เริ่ม), เลิกใช้ `PRISM_MUSIC_PREFIX`
  - แผงเพลง, `/help`, หน้า Commands, คู่มือ และ readiness ของ Music เปลี่ยนตาม (Music ไม่ต้องใช้ Message Content แล้ว)
- **ชื่อบอทเดิม**: ลบ คำสั่ง status เดิม, ปุ่ม status เดิม, fallback env ชื่อเก่า (Production ยังมี ตัวแปร site URL ชื่อเก่า แต่ค่าเดียวกับค่า default จึงลบทิ้งได้), คีย์ localStorage ชื่อเดิม, CSS token สีชื่อเดิม ที่ไม่มีใครใช้ และ rarity ชื่อเดิม → `prism_mythic` (ตรวจแล้ว `prism.cards` บน Production ว่าง ไม่มี constraint อ้างถึง)
  - เพิ่ม `apps/web/scripts/register-global-commands.mjs` ตั้ง global command เป็น `/help`, `/ping`, `/prism-status` (ลบ คำสั่ง status เดิม ที่อาจยังค้างใน Discord) **ยังไม่ได้รัน** ต้องใช้ bot token
- **รันครั้งเดียวได้ทุกฟีเจอร์**: `apps/voice-worker/compose.yaml` รวม `members` + `music` + `lavalink` ใช้ `.env` เดียว (ลบ `compose.members.yaml`) และ `setup.sh` ถาม token, server ID, connection string แล้วสร้าง `.env` (600) พร้อม secret ใหม่และบอกค่าที่ต้องใส่บน Vercel
  - แก้: YouTube alerts ถูกมองว่ายังไม่มี scheduler ถ้าไม่มี `CRON_SECRET` ทั้งที่ Member Worker เรียก community-tick ทุกนาที ตอนนี้นับ relay token เป็น scheduler ด้วย
- ผลตรวจ: lint, typecheck, build ผ่าน · unit 204/204 · integration 117 ผ่าน 15 ข้าม (รอบนี้ไม่มี Postgres ที่มี schema `prism` หลักในเครื่อง เพราะตารางหลักไม่อยู่ใน migration ของรีโป) · worker 47/47 · `docker compose config` ผ่าน · `setup.sh` ทดสอบด้วยค่าปลอม แล้ว `.env` ผ่านตัวตรวจ config ของทั้งสอง worker
- **ยังไม่ได้ทดสอบ**: Docker stack จริง, Discord จริง, SoundCloud (network ของ sandbox บล็อก)
- **ขั้นต่อไป (เจ้าของ)**: เครื่องที่เปิดตลอด → `./setup.sh` → ใส่ 3 ค่าบน Vercel แล้ว redeploy → เปิด intent สองตัว → `docker compose up -d --build` → รัน `register-global-commands.mjs` ครั้งเดียว

**5 ธันวาคม 2026 · Music Worker เปลี่ยน Lavalink client จาก Shoukaku เป็น Moodenglink** ตามที่เจ้าของสั่ง แยก commit

- `apps/voice-worker` ใช้ [moodenglink](https://github.com/Moodeng-LAB/moodenglink) 1.11.1 (pin เวอร์ชัน, MIT) แทน `shoukaku` 4.3.0 ส่วนอื่นของ worker ไม่เปลี่ยน: คิวของ Prism, คำสั่ง `!prism`, `/music`, แผงควบคุม และการตรวจ Lavalink 4.2.2+ (DAVE)
- ปิดคิว, autoplay, การย้าย node และ voice retry ของ client เพื่อให้ Prism เป็นคนตัดสินใจเหมือนเดิม
- `npm audit` ของ worker: 0 ช่องโหว่ (`ws` 8.23.1 อยู่นอกช่วงที่มี advisory)
- ผลตรวจ: worker build + test 47/47 · ทดสอบกับ **Lavalink 4.2.2 ตัวจริงในเครื่อง** ผ่าน 11/12: ตรวจเวอร์ชัน, เชื่อมต่อ, โหลดไฟล์ local, ปฏิเสธลิงก์, สร้าง player พร้อม user data, volume/pause, destroy, ต่อใหม่หลัง Lavalink restart, ปิดแล้วไม่ต่อซ้ำ · **ข้อที่ไม่ผ่าน: ค้น SoundCloud** เพราะ sandbox นี้ resolve `soundcloud.com` ไม่ได้ · **ยังไม่ได้ทดสอบเสียงจริงในห้อง Discord** (ต้องมี bot token และโฮสต์ worker)

**5 ธันวาคม 2026 · Backup รวม Live alerts (ข้อ 4 จาก gap matrix)** แยก commit เหมือนข้อ 2

- ไฟล์ backup มีรายการ `liveAlerts`: บัญชี Twitch / YouTube / TikTok พร้อมห้องที่ส่ง, ข้อความแจ้งเตือน และการแจ้งคลิปใหม่ของ YouTube ไม่มี token, subscription หรือสถานะเปิด/ปิด
- **กู้คืนเป็นสถานะพักเสมอ** เพราะ Twitch ต้องสมัคร subscription ก่อนเปิดได้ (ตาราง `twitch_rules` บังคับไว้) ผู้ใช้เปิดเองทีละบัญชีในหน้า Live alerts ซึ่งตรวจสิทธิ์ห้องและสมัคร subscription ตามขั้นตอนเดิม
- ไม่แทนบัญชีที่เซิร์ฟเวอร์มีอยู่แล้ว, เคารพเพดาน 5 บัญชีต่อแพลตฟอร์ม, กู้ซ้ำไฟล์เดิมได้โดยไม่เพิ่มซ้ำ และทำใน transaction เดียวกับการตั้งค่าอื่น
- ข้ามทั้งรายการถ้าห้องใดไม่มีในเซิร์ฟเวอร์นี้ (เหมือนโมดูลอื่น) ไม่มี migration ไม่มีการเรียก Twitch/YouTube ระหว่างกู้คืน
- UI: เปลี่ยนเฉพาะข้อความอธิบายในแผง Backup & restore เดิม
- ผลตรวจ: lint, typecheck, build ผ่าน · unit 204/204 · integration 132/132 (Postgres ในเครื่อง, Discord API mock) · worker 45/45 · **ยังไม่ได้ทดสอบกับกิลด์จริงหรือบน Production ที่ล็อกอิน**

**5 ธันวาคม 2026 · Rays ตอบเป็น embed (ข้อ 2 จาก gap matrix)** ทำทีละข้อตาม [Feature matrix](docs/FEATURE-MATRIX-2026-12-05.md) แยก commit

- ในขั้น "Then" ของแต่ละ autoresponder เพิ่มช่อง Reply style (ข้อความธรรมดา / Embed) และเมื่อเลือก Embed จะมีหัวข้อ (ไม่บังคับ) กับสี ไม่เปลี่ยน layout เดิม
- ตอนตอบใน Discord ยังคงไม่ ping ใคร, reply ข้อความต้นทาง และใช้ nonce เดิมกันส่งซ้ำ
- กฎที่บันทึกไว้ก่อนหน้าโหลดได้และตอบเป็นข้อความธรรมดาเหมือนเดิม ไม่มี migration ไม่ต้อง deploy worker ใหม่ (worker ไม่ได้รับฟิลด์เหล่านี้)
- ผลตรวจ: lint, typecheck, build ผ่าน · unit 204/204 · integration 130/130 (Postgres ในเครื่อง, Discord API mock) · worker 45/45 · **ยังไม่ได้ทดสอบในกิลด์จริง** (ต้องมี Member Worker)

**5 ธันวาคม 2026 · Complete feature gap audit (รอบ 1)** ตรวจ 51 เมนูตามโค้ดและ Production แล้วสรุปใน [Feature matrix](docs/FEATURE-MATRIX-2026-12-05.md)

- **ข้อสรุปหลัก**: ระบบที่ใช้ Vercel + Interactions อย่างเดียวพร้อมทดสอบจริง ส่วนเมนูที่ต้องพึ่ง Member Worker, scheduler, Music Worker หรือ key ภายนอกยังใช้บน Production ไม่ได้ (ประมาณ 22 เมนู)
- **Rays · Autoresponders** (ไม่เปลี่ยน layout ใช้ Toggle/Checklist เดิม):
  - เพิ่ม Ends with, เปิด/ปิดรายกฎ, ห้องที่ยกเว้น, บทบาทที่ต้องมี และบทบาทที่ยกเว้น
  - ตรวจทั้งใน worker (ก่อนเลือกกฎ) และฝั่ง server
  - กฎเก่าโหลดได้ตามเดิม ไม่มี migration
  - ต้อง deploy Member Worker รุ่นนี้ก่อนใช้ Ends with
  - ยังไม่ทำ regex (กัน ReDoS ไม่ได้ใน Node) · embed reply ทำแล้วในรอบถัดมา (ด้านบน)
- **Competitor research**: เซสชันนี้เข้าเอกสารของ Carl-bot/Dyno/MEE6/Xenon ไม่ได้ (network บล็อก) จึงยังไม่ได้เทียบจากเอกสารทางการ

ผลตรวจ: lint, typecheck, build ผ่าน · unit 203/203 · integration 129/129 (Postgres ในเครื่อง) · worker 45/45 + build · ยังไม่ได้ทดสอบในกิลด์จริง

**5 ธันวาคม 2026 · Reconcile migration, Production DB และ AI community summary** (ตาม Updated Audit Findings)

- **Migration history**: เทียบ `supabase/migrations` กับประวัติบน Production (ชื่อเวอร์ชันบน Prod เป็นเวลาที่ apply จริง ไม่ตรงชื่อไฟล์) พบ 5 ไฟล์ที่ไม่เคย apply: `20261205000200` (greetings `last_delivery` ซึ่งโค้ดใช้อยู่แล้ว), `0500` (index FK), `0600`, `0700`, `0800`
  - ตรวจ schema จริงก่อน: ตาราง/คอลัมน์ที่อ้างถึงมีครบ ตารางที่ถูกแก้ว่างทั้งหมด ไม่มีแถวขัด check ใหม่
  - **apply บน Production แล้วทั้ง 5 ไฟล์** ตรวจหลัง apply: ตารางใหม่เปิด RLS ไม่มี policy, anon/authenticated อ่านไม่ได้, คอลัมน์และ index ครบ
  - Supabase advisor: ไม่เหลือ FK ไม่มี index ของ Prism · "RLS no policy" เป็นการออกแบบ (เข้าผ่าน server เท่านั้น) · คำเตือนที่เหลืออยู่ใน `public`/`hk_*`/`yod_*` ซึ่งห้ามแตะ
- **AI community summary** (หน้า Overview): ปุ่ม "สร้างสรุป" สรุป 7 วันล่าสุดเทียบ 7 วันก่อนหน้า (สมาชิกเข้า/ออก, ทิกเก็ต, ข้อเสนอแนะ, ฟอร์ม, ประเภท event ใน audit log)
  - ส่งเฉพาะตัวเลขรวม ไม่ส่งชื่อ ไอดี หรือข้อความสมาชิก ไม่เรียก AI เมื่อไม่มีกิจกรรม
  - Manage Server เท่านั้น, 1 ครั้งต่อเซิร์ฟเวอร์ทุก 5 นาที (นับจาก audit `ai.summary_generated`), rate limit 3 ครั้ง/นาที
  - ใช้ Vercel AI Gateway รุ่น `anthropic/claude-haiku-5.5` ผ่าน OIDC ของ Vercel (ไม่มี key ใหม่) ตั้ง `AI_GATEWAY_API_KEY` ได้ถ้าจะใช้นอก Vercel · ไม่มีตารางใหม่
- **Workers, env และ scheduler**: env บน Vercel Production มีแค่ Discord, Supabase และ session ยังไม่มี `PRISM_MEMBER_EVENTS_TOKEN`, `PRISM_SHARD_STATUS_TOKEN`, `CRON_SECRET`, Twitch, `YOUTUBE_DATA_API_KEY`, TikTok relay
  - งานตามเวลา (giveaway, scheduled messages, auto delete, คิว live alerts, YouTube) ทำงานเมื่อ Member Worker เรียก `/api/webhooks/community-tick` ทุกนาที **ยังไม่มี Worker บน Production จึงยังไม่มีงานตามเวลาทำงาน**
  - Worker ต้องรันบนเครื่องที่เปิดตลอด (Docker Compose ใน `apps/voice-worker`) ไม่ได้รันบน Vercel ไม่ได้เพิ่ม Vercel Cron เพราะไม่ทราบแผน (Hobby รันได้วันละครั้ง)

ผลตรวจ: lint, typecheck, build ผ่าน · unit 201/201 · integration 129/129 (Postgres ในเครื่อง, AI ถูก mock) · Production DB ตรวจด้วย SQL หลัง apply · **ยังไม่ได้ทดสอบ AI summary และฟีเจอร์ใหม่ในกิลด์จริง** (ต้อง login Discord)

**5 ธันวาคม 2026 · Backup รวมข้อความต้อนรับ** Backup & restore เก็บ Welcome, Goodbye และ Welcome DM ด้วย (ตาราง `prism_greetings.rules` เดิม ไม่มี migration) restore ใน transaction เดียวกับการตั้งค่า ห้องที่ไม่มีในเซิร์ฟเวอร์ทำให้ข้ามทั้งชุด แผงฟอร์มจากเซิร์ฟเวอร์อื่นถูกล้าง ให้เผยแพร่ใหม่ (ก่อนหน้านี้ทำให้ทั้งโมดูล Forms ถูกข้าม) Live alerts และ AutoMod ยังไม่รวม เพราะต้องสมัคร subscription ของแต่ละแพลตฟอร์มใหม่ และ AutoMod อยู่ใน Discord · ตรวจ: lint, typecheck, build · unit 198/198 · integration 127/127 (Postgres ในเครื่อง) · ยังไม่ได้ทดสอบในกิลด์จริง

**5 ธันวาคม 2026 · YouTube uploads, คุมเพลงจากแดชบอร์ด, Playlist, Automation builder, Control center**

- **YouTube uploads**: กฎแจ้งเตือน YouTube มีช่อง "แจ้งคลิปใหม่ด้วย" ประกาศวิดีโอที่ไม่ใช่ไลฟ์ซึ่งเผยแพร่ภายใน 2 ชม. ใช้ quota เดิม (playlistItems + videos) ส่งครั้งเดียวต่อคลิป
- **คุมคิวเพลงจากแดชบอร์ด** (หน้า Music): ดูเพลงที่เล่นและคิว 10 เพลงแรก กด Pause/Resume/Skip/Stop/Shuffle/Loop เพิ่มเพลง และลบเพลงในคิว
  - คำสั่งผ่านตาราง `prism.music_commands` เดิม (origin = dashboard) ให้ Music Worker ทำ ต้องมี Manage Server และบอทต้องอยู่ในห้องเสียงอยู่แล้ว (แดชบอร์ดไม่สั่งบอทเข้าห้อง)
- **Saved playlists**: เก็บได้ 20 รายการต่อเซิร์ฟเวอร์ รายการละ 25 เพลง กด Play เพื่อใส่ทั้งชุดลงคิว
- **Visual automation builder**: Autoresponders แสดงเป็นขั้น When / Only if / Then เลื่อนลำดับขึ้นลงได้ และมี "Test a message" จำลองว่ากฎข้อไหนจะตอบ (กฎแรกที่ตรงชนะ เหมือน Worker)
- **Control center**: ไม่สร้างหน้าใหม่ซ้ำกับ Overview ที่มีอยู่ เพิ่ม Forms เข้า Readiness report (ห้องตรวจ บทบาทอนุมัติต่ำกว่า Prism และแผงที่เผยแพร่แล้ว)
- Migration ใหม่ (apply บน Production แล้ว ดูรายการบนสุด):
  - `20261205000600_prism_card_trades_and_forms.sql`
  - `20261205000700_prism_youtube_uploads.sql` ก่อน apply กฎ YouTube เดิมทำงานต่อ แต่เปิด uploads แล้วบันทึกไม่ได้ (แจ้งเหตุผล)
  - `20261205000800_prism_music_dashboard.sql` ก่อน apply แผงคุมเพลงและ playlist แจ้งว่าต้อง apply migration
  - ต้อง deploy Music Worker ใหม่ด้วย จึงจะรับคำสั่งจากแดชบอร์ด

ผลตรวจในเครื่อง: lint, typecheck, build ผ่าน · unit 198/198 · integration 126/126 (Postgres 16 ในเครื่อง) · worker tsc/build ผ่าน, test 44/44 · Discord API ถูก mock ในเทสต์ ยังไม่ได้ทดสอบในกิลด์จริง

AI summary ทำแล้วในรายการบนสุด [รายละเอียด](docs/HANDOFF.md#round4-2026-12-05)

**5 ธันวาคม 2026 · ปุ่มภาษาใน Dashboard** เพิ่ม EN/TH แบบไม่มีกรอบข้าง Sign out ทั้งหน้าเลือกเซิร์ฟเวอร์ แถบด้านข้าง และเมนูมือถือ ใช้ค่าภาษาร่วมกับ Navbar ตรวจ TypeScript, Production Build, ESLint, unit 194 รายการ และ Chromium ที่ 320, 390 และ 1440 px ด้วยบัญชีทดสอบในเครื่อง งานถัดไปคือตรวจหน้าจริงหลัง Vercel ปล่อยจาก `main` ด้วยบัญชี Discord ที่จัดการเซิร์ฟเวอร์ได้ [บันทึกงาน](docs/HANDOFF.md#dashboard-language)

**5 ธันวาคม 2026 · Card trading และ Forms builder** (ตารางใหม่ตามที่เจ้าของอนุมัติ)

- **`/cards trade`**: เสนอการ์ด 1 ใบให้สมาชิก ขอการ์ดกลับ 1 ใบ และ/หรือขอ Shards ได้ (ไม่ขออะไรเลย = ให้ฟรี)
  - ข้อเสนอโพสต์ในห้องพร้อมปุ่ม ยอมรับ / ปฏิเสธ ผู้รับเท่านั้นที่กดยอมรับได้ ผู้เสนอกดยกเลิกได้ หมดอายุใน 24 ชม. เปิดค้างได้คนละ 5 รายการ
  - กดยอมรับแล้วย้ายการ์ดและ Shards ใน transaction เดียว ล็อกแถวก่อน กดซ้ำหรือกดพร้อมกันจะเกิดผลครั้งเดียว
  - ถ้าโพสต์ข้อเสนอไม่ได้ (บอทไม่มีสิทธิ์ในห้อง) ข้อเสนอถูกยกเลิกทันทีและบอกเหตุผล
- **Forms builder**: อยู่ในหน้า Suggestions → Forms ทำได้สูงสุด 10 ฟอร์ม ฟอร์มละ 1–5 คำถาม
  - ปุ่มบนแผงเปิด Modal ของ Discord คำตอบเก็บในฐานข้อมูลและโพสต์ไปห้องตรวจพร้อมปุ่ม Approve / Deny
  - ผู้ตรวจต้องมี Manage Messages ในห้องตรวจ ถ้าฟอร์มให้บทบาทตอนอนุมัติ ผู้ตรวจต้องมี Manage Roles และอยู่สูงกว่าบทบาทนั้น เช็กก่อนบันทึก ไม่ล้มเงียบ
  - ให้บทบาทพร้อม `X-Audit-Log-Reason` และส่ง DM แจ้งผลถ้าสมาชิกเปิดรับ
  - ส่งซ้ำจาก interaction เดิมเก็บครั้งเดียว และรอตรวจได้ครั้งละ 1 คำตอบต่อฟอร์ม
- Migration ใหม่ `20261205000600_prism_card_trades_and_forms.sql` (เปิด RLS และ revoke จาก anon/authenticated) **owner ต้อง apply ก่อน** จนกว่าจะ apply ทั้งสองฟีเจอร์ตอบว่าบันทึกไม่สำเร็จ และแผง Forms แสดงคำเตือน
- ต้องเปิด/บันทึกโมดูล Shards ใหม่หนึ่งครั้งเพื่อให้ `/cards trade` ลงทะเบียนในเซิร์ฟเวอร์

ผลตรวจในเครื่อง: lint, typecheck, build ผ่าน · unit 195/195 · integration 121/121 (กับ Postgres 16 ในเครื่อง) · worker 43/43 · ยังไม่ได้ทดสอบในกิลด์จริง

ยังไม่ทำ: Visual automation builder, Control center, YouTube uploads, คุมคิวเพลงจากแดชบอร์ด, playlist และ AI summary (ต้องเลือก provider และ key) [รายละเอียด](docs/HANDOFF.md#trades-forms-2026-12-05)

**5 ธันวาคม 2026 · งานค้างจาก audit รอบ 2: Role menu, Backup & restore, Ticket reopen/rating/SLA**

- **Role menu แบบ dropdown**: แผง Button roles มีตัวเลือก "Panel style" แบบ Dropdown menu ใส่ได้สูงสุด 25 บทบาท และเลือกได้ว่าให้เลือกหลายบทบาทหรือบทบาทเดียว
  - custom_id ลงลายเซ็นครอบรายการบทบาททั้งหมด
  - เปลี่ยนเฉพาะบทบาทที่อยู่ในเมนู และใช้กฎความปลอดภัยเดียวกับ button roles
  - เปลี่ยนทีละรายการพร้อม `X-Audit-Log-Reason`
- **Backup & restore**: อยู่ใน Staff & managers (Manage Server เท่านั้น)
  - ดาวน์โหลด JSON ของการตั้งค่าใน `settings_json` ไฟล์ไม่มี token และไม่มีข้อมูลสมาชิก
  - ตอน restore ทุกโมดูลผ่านตัวตรวจเดิม และโมดูลที่อ้างบทบาทหรือห้องที่ไม่มีในเซิร์ฟเวอร์นี้จะถูกข้ามทั้งโมดูล
  - sync slash commands ใหม่หลัง restore
  - ยังไม่รวม Welcome, Live alerts และ AutoMod
- **Tickets**:
  - ปุ่ม Reopen สำหรับทีมดูแล (เคารพกฎทิกเก็ตเปิดได้คนละ 1 ใบ) และ transcript อัปเดตเมื่อปิดซ้ำ
  - ส่ง DM ให้คะแนน 1–5 ดาวหลังปิด ลงลายเซ็นต่อเจ้าของ และนับคะแนนแรกเท่านั้น เก็บเป็น audit event ไม่มีตารางใหม่
  - Ticket analytics เพิ่มเวลาถึงการรับเรื่องครั้งแรก (median), จำนวนที่ไม่มีคนรับเกิน 24 ชม. และคะแนนเฉลี่ย

ผลตรวจในเครื่อง:
- lint, typecheck และ build ผ่าน
- unit 194/194 และ integration 115/115 (กับ Postgres 16 ในเครื่อง)
- worker 43/43

ยังไม่ได้ทดสอบในกิลด์จริงและยังไม่มีภาพหน้าจอ เพราะแดชบอร์ดอยู่หลัง login ยังไม่ทำ: Forms builder, Card trading (ต้องมีตารางใหม่ รออนุมัติ), AI summary (ต้องเลือก provider และ key), Visual automation builder, Control center, YouTube uploads, คุมคิวเพลงจากแดชบอร์ด และ playlist [รายละเอียด](docs/HANDOFF.md#audit-followups-2026-12-05)

**5 ธันวาคม 2026 · Full audit + /warn, ลงโทษอัตโนมัติ, ทดสอบแจ้งเตือนไลฟ์** รายงานพร้อมหลักฐานอยู่ที่ [docs/AUDIT-2026-12-05.md](docs/AUDIT-2026-12-05.md)

พบปัญหาหลักว่า Function รันที่ iad1 แต่ Supabase อยู่โซล ทำให้ `/api/status` วัด DB ได้ 1437ms จึงเพิ่ม `apps/web/vercel.json` ให้รันที่ `icn1`

ฟีเจอร์ที่เพิ่ม:
- `/warn` และ `/warnings` ใช้ logic warn ชุดเดียวกับแดชบอร์ดใน `lib/safety/warn-server.ts`
- Cases → **Automatic punishment** (timeout/kick/ban เมื่อคำเตือนครบจำนวนภายใน N วัน) เก็บใน `settings_json` เดิม ไม่มีตารางใหม่ ทำงานด้วยสิทธิ์ของผู้เตือน และบันทึกเป็นเคส
- ปุ่ม **Send test** ใน Live alerts ส่งข้อความที่บันทึกไว้ 1 ครั้ง ติดป้าย `[TEST]`
- Command Guide เพิ่ม `/profile`, `/chamber` และ `/remind` ที่ลงทะเบียนอยู่แล้วแต่ยังไม่อยู่ใน Guide
- Migration ใหม่ `20261205000500_prism_foreign_key_indexes.sql`

ผลตรวจในเครื่อง: lint, typecheck, build, unit 193/193, integration 103/103 (กับ Postgres 16 ในเครื่อง), worker 43/43

**งานค้างที่ owner ต้องทำ:**
- apply migration `20261205000200_prism_greetings_last_delivery.sql`, `20261205000500_prism_foreign_key_indexes.sql` และ `20261205000600_prism_card_trades_and_forms.sql`
- ตั้ง `PRISM_MEMBER_EVENTS_TOKEN`, `PRISM_SHARD_STATUS_TOKEN`, `CRON_SECRET` และคีย์ Twitch/YouTube/TikTok
- ตั้งค่า Lavalink
- เปิด Moderation slash commands ใหม่อีกครั้ง เพื่อให้ `/warn` และ `/warnings` ลงทะเบียนในเซิร์ฟเวอร์

ยังไม่ได้ทดสอบในกิลด์จริง [รายละเอียด](docs/HANDOFF.md#full-audit-2026-12-05)

**5 ธันวาคม 2026 · แผงเพลง Discord และปุ่มภาษา** อนุมัติให้ปล่อยบน `main` แล้ว แผงเพลงหลัง `/setup` ใช้ Discord Components V2 ครอบปุ่มควบคุมและปรับเสียงในกรอบเดียว ปุ่ม EN/TH ใช้สไตล์เดียวกับปุ่มค้นหาและเมนู ลง migration คิวเพลงทั้งสองชุดบน Supabase Production แล้ว งานที่เหลือคือเปิด Music Worker และ Lavalink บนโฮสต์ถาวร พร้อมลงทะเบียน `/setup` และทดสอบกับ Discord จริง [บันทึกงาน](docs/HANDOFF.md#prism-music-design-preview)

**5 ธันวาคม 2026 · บอท Discord ส่วน G: ฟีเจอร์ที่เคยเป็น Planned** (commit ตรงบน main, ทำครบ 6 ระบบในรอบเดียวตามที่เจ้าของสั่ง แต่ตรวจทีละระบบ) (1) **Auto role** เดิมครบเรื่องสิทธิ์/ลำดับยศ/reason/กันซ้ำ แก้ช่องโหว่: เดิมใส่ยศให้สมาชิกที่ยังไม่ผ่าน Membership Screening (Discord จะข้ามกติกาให้) ตอนนี้รอจนผ่าน Member Worker ส่ง autorole ใหม่เมื่อ pending เปลี่ยนเป็นผ่าน และสมาชิกเสี่ยงที่ถูก hold ยังถูก hold (2) **Levels** เพิ่ม `/levels` (10 อันดับแรก เป็น mention ที่ไม่ ping + อันดับของคุณ) `/rank` และ `/levels` ตอบไทย/อังกฤษ หน้า Commands เปลี่ยนจาก Planned เป็น Beta (3) **Tickets** ปุ่มเปิด/รับเรื่อง/ปิดและ transcript มีอยู่แล้ว เพิ่มข้อความตอบภาษาไทย คำสั่ง `/ticket ...` ยังเป็น Planned เพราะใช้ปุ่มแทน ไม่สร้างซ้ำ (4) **Chambers** มีครบแล้ว เพิ่มข้อความ `/chamber` และ `/shards` ภาษาไทย (5) **Economy/Cards** เพิ่ม `/cards draw pack:holo|prism` (100/300 Shards อัตราเดียวกับหน้า Cards) และ `/cards inventory` เก็บลง `prism.user_cards` เดิม จ่ายและเก็บการ์ดใน transaction เดียว interaction id เป็น idempotency key ไม่มี migration ใหม่ หน้า Commands แสดง `/shards *` และ `/cards *` เป็น Beta (6) **จัดห้องจากเทมเพลต** ตรวจแล้วครบตามโจทย์ ไม่ได้แก้ ผลตรวจ local: เว็บ lint, typecheck, unit 188, integration 95 (+1 ข้าม), build ผ่าน · voice-worker typecheck, test 36, build ผ่าน · **ยังไม่ได้ทดสอบ live** ต้องมี Member Worker และกิลด์ทดสอบ

**5 ธันวาคม 2026 · บอท Discord ส่วน F: Music** (commit ตรงบน main) ต่อยอด `apps/voice-worker/src/index.ts` เดิม (ไม่ได้เขียนบอทใหม่) เพิ่ม `/music` (play, queue, skip, pause, resume, stop, shuffle, clear, remove) คู่กับ `!prism` เดิม และปุ่มควบคุมคิว (หยุดชั่วคราว, เล่นต่อ, ข้าม, หยุด, คิว) ใต้คำตอบตอนมีเพลงเล่น `/music queue` บอกเพลงที่เล่นอยู่ สถานะหยุดชั่วคราว และคิวถัดไป เพราะ Discord ส่ง interaction ไปที่เว็บ เว็บจึงบันทึกคำขอลงตารางใหม่ `prism.music_commands` (migration `20261205000300_prism_music_commands.sql` เปิด RLS และ revoke ทุก role ไม่มี interaction token) แล้ว Worker ดึงทุก 1.5 วินาที (`for update skip locked`, เฉพาะเซิร์ฟเวอร์ใน `PRISM_MUSIC_GUILD_IDS`) รันด้วยกติกาเดียวกับ `!prism` (ตรวจห้องเสียง, สิทธิ์ Connect/Speak ของบอท, คนขอเพลงหรือ Manage Server) แล้วเขียนคำตอบกลับ เว็บรอสูงสุด 15 วินาที ถ้าไม่มี Worker รับจะตอบว่า Music Worker ออฟไลน์หรือยังไม่ได้ตั้ง ข้อความไทยเป็นหลัก อังกฤษตามภาษา Discord ของสมาชิก `/music` ถูกเพิ่ม/ลบเมื่อบันทึกแดชบอร์ด → Music ป้ายสถานะ Music ในแดชบอร์ดไม่ได้เปลี่ยน ผลตรวจ local: เว็บ lint, typecheck, unit 181, integration 93 (+1 ข้าม), build ผ่าน · voice-worker typecheck, test 36, build ผ่าน · **ยังไม่ได้ทดสอบ live** เจ้าของต้อง (1) รัน migration ใหม่ (2) ตั้ง `PRISM_MUSIC_DATABASE_URL` ที่ Worker (3) มี Lavalink host จริงแล้วลองเล่นในเซิร์ฟเวอร์ทดสอบ

**5 ธันวาคม 2026 · บอท Discord ส่วน E: Live alerts** (commit ตรงบน main) ตรวจแล้วว่ามีคิว `prism_notifications` ครบ: หลายบัญชีต่อเซิร์ฟเวอร์ (สูงสุด 5 ต่อแพลตฟอร์ม), กันส่งซ้ำด้วย primary key ของ stream + nonce + `enforce_nonce`, ลองใหม่เมื่อโดน 429 ตาม Retry-After, ผลส่งล่าสุดต่อบัญชี, ขึ้น Needs attention เมื่อยังไม่ตั้ง credential, YouTube จำกัด quota 80 ครั้งต่อวันและเช็กแต่ละช่องทุก 30 นาที Twitch และ TikTok ส่งทันทีจาก webhook view `social_alerts` เดิม ถูกลบไปแล้ว ส่วน `prism.social_alerts` เป็นตารางเก่าที่ตัวส่งไม่ได้ใช้ ช่องว่างที่เจอ: (1) การลองส่งซ้ำและการเช็ก YouTube ทั้งหมดรอ scheduler เรียก `/api/notifications/drain` แต่ไม่มีใครเรียก (Production ไม่มี `CRON_SECRET`) แปลว่า YouTube ไม่เคยแจ้งเตือนและที่โดน 429 ไม่ถูกส่งซ้ำ แก้: ให้ Member Worker ที่เรียก community-tick ทุกนาทีอยู่แล้วรันงานเดียวกัน (`lib/notifications/drain.ts`) route cron เดิมยังใช้ได้ (2) Discord ตอบ 5xx หรือเน็ตหลุดแล้วแจ้งเตือนหายทันที แก้: ลองใหม่อีก 2 ครั้ง (รอประมาณ 20 และ 40 วินาที ตามรอบ tick) ด้วย nonce เดิม Discord จึงไม่โพสต์ซ้ำ ไม่มี migration ใหม่ ผลตรวจ local: lint, typecheck, unit 177, integration 89 (+1 ข้าม), build ผ่าน · ยังไม่ได้ทดสอบ live ต้องรัน Member Worker พร้อม `PRISM_MEMBER_EVENTS_TOKEN` และตั้ง `YOUTUBE_DATA_API_KEY` สำหรับ YouTube

**5 ธันวาคม 2026 · บอท Discord ส่วน D: Roles & Channels** (commit ตรงบน main) ตรวจแล้วว่าของเดิมครบเกือบหมด: Button roles เซ็นปุ่มด้วย HMAC, ให้เฉพาะยศที่ไม่มีสิทธิ์พิเศษ ไม่ใช่ยศที่ใช้ล็อกห้อง และต่ำกว่ายศบอท ตอบแบบเห็นคนเดียว (`lib/discord/button-roles.ts`) ตัวแก้ยศและห้องเช็กสิทธิ์และลำดับยศ เปลี่ยนชื่อห้องมี cooldown 10 นาที (`lib/dashboard/discord-resources.ts`) Embed editor เช็กสิทธิ์ส่งข้อความและฝัง embed ก่อนส่ง และกันส่งซ้ำ (`lib/embeds/http.ts`) รอบนี้เติม: (1) สร้างหรือเปลี่ยนชื่อห้องและยศแล้วอ่านชื่อที่ Discord บันทึกจริงกลับมา ถ้าต่างจากที่พิมพ์ (เช่น Discord เปลี่ยนเป็นตัวเล็กและแทนช่องว่างด้วยขีด) หน้าเว็บบอกชื่อจริง (2) ปุ่มรับยศใส่เหตุผลลง Discord Audit Log ไม่ได้ทำ: แก้ข้อความ embed ที่ส่งไปแล้ว (ตอนนี้แก้และส่ง embed ที่บันทึกไว้ได้ แต่ข้อความที่โพสต์แล้วต้องแก้ใน Discord) ไม่มี migration ใหม่ ผลตรวจ local: lint, typecheck, unit 177, integration 87 (+1 ข้าม), build ผ่าน · ยังไม่ได้ทดสอบกับ Discord จริง

**5 ธันวาคม 2026 · บอท Discord ส่วน C: Moderation** (commit ตรงบน main) ตรวจแล้วว่า AutoMod ซิงก์กับ Discord AutoMod จริงอยู่แล้ว (`lib/discord/automod.ts`) และ Kick/Ban/Timeout จากแดชบอร์ดมีครบพร้อมเช็กสิทธิ์ ลำดับยศ Protected roles และบันทึกเคส (`lib/dashboard/discord-resources.ts`) รอบนี้เติม: (1) คำสั่ง `/timeout` `/kick` `/ban` ใน Discord ใช้ตัวตรวจเดียวกับแดชบอร์ด (ทั้งผู้สั่งและ Prism ต้องมีสิทธิ์และยศสูงกว่าเป้าหมาย ห้ามทำกับเจ้าของ บอท ตัวเอง และ Protected roles) ใส่เหตุผลลง Discord Audit Log เป็น "Prism /kick by Discord user …" บันทึกเคส `source: command` ตอบแบบเห็นคนเดียว (ไทยเป็นหลัก อังกฤษเมื่อ Discord เป็นภาษาอังกฤษ) ลงทะเบียนต่อเซิร์ฟเวอร์เมื่อเปิดสวิตช์ใหม่ใน Cases → Moderation slash commands (เปลี่ยนได้เฉพาะ Manage Server) Discord ซ่อนคำสั่งจากคนที่ไม่มีสิทธิ์ผ่าน `default_member_permissions` ตั้งชื่อ custom command เป็น timeout/kick/ban ไม่ได้แล้ว (ตรวจฐานจริงแล้วไม่มีเซิร์ฟเวอร์ใดใช้ชื่อนี้) หน้า Commands เปลี่ยน 3 คำสั่งนี้จาก Coming soon เป็น Beta ส่วน `/warn` ยังเป็น Planned (2) Activity log บันทึกการแก้ยศ ห้อง และ AutoMod จากแดชบอร์ด (เก็บแค่ ID ชื่อ และค่าที่ตั้ง) ไม่มี migration ใหม่ ผลตรวจ local: lint, typecheck, unit 177, integration 86 (+1 ข้าม), build ผ่าน · ยังไม่ได้ทดสอบกับ Discord จริง [รายละเอียด](docs/HANDOFF.md#5-ธันวาคม-2026--บอท-discord-ส่วน-c-moderation)

**5 ธันวาคม 2026 · บอท Discord ส่วน B: Welcome / Goodbye / DM** (commit ตรงบน main) ตรวจแล้วว่าของเดิมครบเกือบหมด: Member Worker ส่ง join/leave ไป `/api/webhooks/member-events` ที่ส่งข้อความตาม `prism_greetings.rules` รองรับตัวแปร `{member}` `{username}` `{server}` `{count}`, แบบ text/embed, การ์ดสมาชิก, กันส่งซ้ำด้วย `enforce_nonce`, DM ปิดแล้วข้ามโดยไม่ retry และบันทึก `prism_greetings.member_activity` (เก็บแค่ประเภท จำนวนสมาชิก และ hash ของ event ไม่มี user id ลบเองหลัง 45 วัน) รอบนี้เติมช่องว่างจริง 2 อย่าง: (1) บันทึกผลส่งล่าสุดของแต่ละข้อความ (ส่งแล้ว / DM ปิด / บอทไม่มีสิทธิ์ในห้อง / ห้องถูกลบ / rate limit / error) จาก HTTP status และ error code ของ Discord แล้วแสดงใน Greeting editor ไม่เก็บข้อมูลสมาชิก (2) ปุ่ม "Copy from a saved embed" คัดลอกหัวข้อ ข้อความ และสีจาก Embed editor มาใส่ข้อความต้อนรับ (คัดลอก ไม่ผูกกัน ลบ embed ทีหลังไม่กระทบ) migration ใหม่ `20261205000200_prism_greetings_last_delivery.sql` เพิ่มคอลัมน์ `last_delivery` **ยังไม่ได้รันบน Production** (ระบบสิทธิ์บล็อกการรัน) โค้ดทำงานได้แม้ยังไม่มีคอลัมน์ แค่ยังไม่แสดงผลส่งล่าสุด ผลตรวจ local: web lint, typecheck, unit 171, integration 85 (+1 ข้าม), build ผ่าน · voice-worker typecheck, test 31, build ผ่าน · ยังไม่ได้ทดสอบกับ Discord จริง [รายละเอียด](docs/HANDOFF.md#5-ธันวาคม-2026--บอท-discord-ส่วน-b-welcome--goodbye--dm)

**5 ธันวาคม 2026 · แดชบอร์ด: ทำตามการตัดสินใจหลังงาน C** (commit ตรงบน main) เอาช่อง DJ role ออกจากแดชบอร์ด, ตัวอย่างบนหน้าแรก, Feature library, หน้า features/FAQ และเงื่อนไขคำสั่งเพลง (ค่า `djRoleId` เดิมใน `settings_json` ไม่ถูกอ่านและ API ไม่รับค่านี้แล้ว) ซ่อนตัวเลข Cards collected ใน Overview จนกว่า card packs จะทำ เพิ่ม migration ใหม่ `20261205000100_prism_drop_legacy_views.sql` ลบ view ชื่อเดิม 9 ตัว, domain snowflake เดิม และ schema ชื่อเดิม (ไม่มีโค้ดหรือออบเจ็กต์ในฐานพึ่งพาแล้ว) รันบน Production แล้วตามที่เจ้าของสั่ง (ตรวจแบบ live: schema ชื่อเดิม ไม่มีแล้ว, EXPLAIN คำสั่ง Overview ผ่าน) ไม่แตะสคีมา `yod_*` ของโปรเจกต์อื่น ผลตรวจ local: lint, typecheck, unit 168, integration 85 (+1 ข้าม), build ผ่าน

**5 ธันวาคม 2026 · แดชบอร์ด งาน C: ตรวจแผงกับหลังบ้านจริง** (commit ตรงบน main) ทุกแผงมี API route และทุกตาราง `prism_*` ที่โค้ดใช้มี migration ในรีโป (ตรวจกับฐานข้อมูลจริงแบบอ่าน metadata เท่านั้น) view ชื่อเดิม ในฐานข้อมูลเป็น view ที่ดึงตรงจาก `prism.*` และไม่มี migration ในรีโป จึงเปลี่ยน Overview, overview-insights และ leaderboard ให้อ่าน `prism.*` ตรง (ผลลัพธ์เท่าเดิม ตรวจด้วย EXPLAIN บนฐานจริง) แก้: บันทึก Settings → Music ล้มเหลวด้วย "ยังไม่มีข้อมูลของเซิร์ฟเวอร์นี้" ถ้ายังไม่มีแถวใน `prism.guilds` (เปลี่ยนเป็น upsert), กราฟ Games นับ `game_start` ที่ไม่มีใครเขียน (เกมบันทึกเป็น `coinflip`/`dice`), Open tickets นับสถานะ `closing` ที่ไม่มีจริง (ใช้ `open`/`claimed`), ช่อง DJ role บอกว่าบังคับใช้ได้แต่ Music Worker ไม่อ่านค่านี้ (ปิดช่องในโหมด live พร้อมป้าย "ยังไม่พร้อมใช้งาน" และฟอร์ม live ไม่เขียนทับค่า) และคำอธิบาย Music ใน Feature library ป้าย Planned 7 รายการตรวจแล้วว่ายังไม่มีโค้ดจริง ผลตรวจ local: lint, typecheck, unit 168, integration 85 (+1 ข้าม), build ผ่าน ต้องให้เจ้าของตัดสินใจ: DJ role, view ชื่อเดิม, ตัวเลข Owned cards และ RLS ของตารางโปรเจกต์อื่นในฐานเดียวกัน [รายละเอียด](docs/HANDOFF.md#5-ธันวาคม-2026--แดชบอร์ด-งาน-c-ตรวจแผงกับหลังบ้าน)

**5 ธันวาคม 2026 · แดชบอร์ด งาน B: ฟอร์มมีตัวอย่างและคำอธิบาย + หน้าโหลดแสดงครั้งเดียว** (commit ตรงบน main) ขยาย `components/dashboard/form-kit.tsx`: `TextField` รับ `example`, `NumberField` แสดงช่วงค่าที่อนุญาตทุกช่อง, hint ผูกด้วย `aria-describedby`, เพิ่ม `IdField` (วิธีคัดลอก Discord ID), `ChannelPicker` (dropdown หลัก ช่องกรอก ID ซ่อนใน “Enter its ID instead”), `EmptyState` (บอกเหตุผลและขั้นถัดไป), `SampleBadge` และ `failureText` (ข้อความตาม HTTP status) เติมตัวอย่าง/คำอธิบายให้ช่องกรอกเองทั่วแดชบอร์ด หน้า Live alerts ใช้ dropdown ห้องเป็นหลัก อธิบายรูปแบบ ID YouTube (UC…)/Twitch/TikTok และความหมายของตัวแปร หน้า Bot profile อธิบายว่า Discord ไม่ส่ง bio เดิมกลับมา มีการ์ดพรีวิว (ป้าย Preview) รูปที่เลือกก่อนอัปโหลด ขนาดแนะนำ และปุ่มที่บอกชัดว่าบันทึกอะไร พรีวิวในการ์ดต้อนรับ Embed และ Button roles มีป้าย Sample ข้อความหลังบันทึกบอกผลชัดขึ้น safety-editor เลิกใช้ฟิลด์ซ้ำของตัวเองมาใช้ form-kit แก้ตัวอย่างข้อความต้อนรับที่ใช้ตัวแปรไม่มีจริง หน้าโหลด (EntranceSplash) แสดงครั้งเดียวต่อแท็บด้วย sessionStorage ผลตรวจ local: lint, typecheck, unit 167, integration 85 (+1 ข้าม), build ผ่าน ภาพหน้าจอ 1440/390px จากหน้าทดสอบชั่วคราว (ไม่ได้ commit) ไม่ล้น และหน้าโหลดไม่ขึ้นรอบสอง ยังไม่ได้เปิดแผงจริงที่ล็อกอินกับ Discord ข้อสังเกต: `localize()` คืนภาษาอังกฤษเสมอ ข้อความไทยในโค้ดจึงยังไม่แสดง ขั้นถัดไป: รอสั่งงาน C

**5 ธันวาคม 2026 · แดชบอร์ด งาน A: แก้ "Couldn't load server data / We couldn't verify your Discord permissions"** (commit ตรงบน main) สาเหตุ: `readDiscordIdentity` เรียก Discord `/users/@me` และ `/users/@me/guilds` ใหม่ทุกหน้าและทุก API route จึงโดน 429 หรือ timeout เมื่อสลับแท็บถี่ และทุกกรณีถูกรวมเป็นข้อความเดียว แก้: cache ผลตามผู้ใช้ (`lib/dashboard/identity-cache.ts` คีย์เป็น SHA-256 ของ token ไม่เก็บ token ดิบ, สด 2 นาที, สูงสุด 500 รายการ), รวมคำขอที่ซ้อนกัน, ใช้ข้อมูลเก่าไม่เกิน 15 นาทีเมื่อ Discord ตอบ 429/5xx/timeout (401 ไม่ใช้ของเก่า), อ่าน `Retry-After` ใส่ใน `DiscordRequestError`, แยกข้อความ (จำกัดความถี่ / Discord ล่ม / ฐานข้อมูล / เซสชันหมดอายุไปหน้า login ตามเดิม), ปุ่ม Try again ปิดระหว่างโหลดและนับถอยหลังเมื่อรู้เวลารอ, API route 8 ตัวตอบ 429 พร้อม `Retry-After` หรือ 503 แทนข้อความรวม ข้อแลกเปลี่ยน: ถ้าสิทธิ์ใน Discord เปลี่ยน แดชบอร์ดเห็นช้าสุด 2 นาที (cache แยกตาม instance ของ Vercel) ผลตรวจ local: lint, typecheck, unit 167, integration 85 (+1 ข้าม), build ผ่าน ยังไม่ได้เปิดหน้าจริงกับ Discord ขั้นถัดไป: รอสั่งงาน B [รายละเอียด](docs/HANDOFF.md#5-ธันวาคม-2026--แดชบอร์ด-งาน-a-cache-สิทธิ์-discord)

**5 ธันวาคม 2026 · ลบ Rust worker ออกจากรีโป** (commit ตรงบน main ตามที่เจ้าของสั่งให้เลิกใช้ Rust) ลบ `apps/discord-bot` ทั้งโฟลเดอร์ ตัด `PRISM_RUST_MEMBER_GUILD_IDS` ออกจาก Member Worker (`src/config.ts`, `src/member-events.ts`), `compose.members.yaml`, `.env.example` และคู่มือ Worker ตอนนี้ Node Member Worker ส่งเหตุการณ์เข้า–ออกของทุกกิลด์เอง คำสั่ง `@Prism ping` ของ Rust หายไป (ใช้ `!prism ping` ของ Music Worker แทนได้) ผลตรวจ local: worker typecheck, build, test 31 ผ่าน ไม่ได้แตะเว็บ สิ่งที่เจ้าของต้องทำ: หยุดโปรเซส Rust บนโฮสต์ (ถ้ารันอยู่) และลบ `PRISM_RUST_MEMBER_GUILD_IDS` ออกจาก env ของ Member Worker แล้ว deploy Worker รุ่นนี้ ถ้าหยุด Rust แต่ยังรัน Member Worker รุ่นเก่าที่มีรายชื่อนี้อยู่ กิลด์ในรายชื่อจะไม่มีข้อความต้อนรับ/ลา

**5 ธันวาคม 2026 · บอท Discord ส่วน A: ฐานรากของ Worker** (commit ตรงบน main ยังไม่ได้ deploy Worker) ตรวจแล้วว่าฝั่งบอทของเกือบทุกฟีเจอร์ในแดชบอร์ดมีอยู่แล้วผ่าน Member Worker + เว็บ + HTTP Interactions และรีโปยังมี Rust worker (`apps/discord-bot`) รอบนี้เพิ่มเฉพาะช่องว่างจริง: ตัวตรวจ env ของ Member Worker (`src/config.ts`), logger ที่ลบค่าลับ (`src/log.ts`) และ Music Worker รายงานสถานะ Lavalink ให้หน้า Setup & permissions มีโมดูล Music (โมดูลที่ 20) ไม่มี migration ใหม่ ไม่เปลี่ยนป้ายฟีเจอร์ ผลตรวจ local: worker typecheck/build/test 31 ผ่าน, web lint/typecheck/unit 160/integration 82 (+1 ข้าม)/build ผ่าน, Docker จำลองขั้นตอน build ผ่าน (ไม่มี daemon) ยังไม่ทดสอบ live ขั้นถัดไป: เจ้าของตั้ง `PRISM_SHARD_STATUS_ORIGIN`/`PRISM_SHARD_STATUS_TOKEN` บน Music Worker และตัดสินใจเรื่อง Rust แล้วสั่งส่วน B [รายละเอียด](docs/HANDOFF.md#5-ธันวาคม-2026--บอท-discord-ส่วน-a-ฐานรากของ-worker)

**4 ธันวาคม 2026 · รวมฟีเจอร์แดชบอร์ดในหน้า Features** เพิ่มครบ 51 โมดูล โดยใช้แค็ตตาล็อกเดียวกับ Feature Library จัด 6 หมวด พร้อมสถานะและลิงก์ไปหน้าสาธารณะที่เกี่ยวข้อง เอาปุ่ม Explore the dashboard preview ออก ตรวจ Build, TypeScript, ESLint, unit 157 และ integration 82 ผ่าน (ข้าม 1 รายการที่ใช้ฐานข้อมูลทดสอบ) ตรวจ HTML บน Production รุ่น dc06ce8 แล้ว พบครบ 59 รายการใน 6 หมวด และไม่มีปุ่มพรีวิว [HANDOFF](docs/HANDOFF.md#public-dashboard-catalog)

**4 ธันวาคม 2026 · เอาบรรทัดใต้หัวข้อฟีเจอร์เด่นออก** (commit ตรงบน main) ตามคำขอ ลบประโยค "In Thai and English, and set up entirely from the web..." และ CSS ที่ใช้กับบรรทัดนั้น การตรวจ: lint, typecheck, unit 157, build ผ่าน

**4 ธันวาคม 2026 · เปลี่ยนฟีเจอร์เด่นข้อ 6** (commit ตรงบน main) ตามคำขอ เปลี่ยนจากกันเรดและแอนตี้นุกเป็นคำสั่งและตอบกลับอัตโนมัติ (Custom commands / Autoresponders ใน `lib/community/settings.ts`, เบต้า) การตรวจ: lint, typecheck, unit 157, build ผ่าน

**4 ธันวาคม 2026 · เปลี่ยนชุดฟีเจอร์เด่นบนหน้าแรก** (commit ตรงบน main) ตามคำขอให้เน้นฟีเจอร์ที่ดึงคนเข้ามาใช้: บอทเพลง, แจ้งเตือนไลฟ์ TikTok, การ์ดสะสมและกาชา (พร้อมใช้งาน), เลเวลและรางวัลยศ, กิฟอะเวย์ โพล และอีเวนต์, กันเรดและแอนตี้นุก (นอกนั้นเบต้า) ย้ายเรื่องภาษาไทย/อังกฤษและตั้งค่าบนเว็บไปเป็นบรรทัดใต้หัวข้อ ตรวจกับโค้ดแล้วว่ามีจริง (`lib/community/settings.ts` level rewards และ antiNuke, `lib/safety/settings.ts` raidProtection) การตรวจ: lint, typecheck, unit 157, build ผ่าน ภาพหน้าจอ 1440 และ 390px ไม่ล้น

**4 ธันวาคม 2026 · หน้าแรกแสดงฟีเจอร์เด่น 6 ข้อ** (commit ตรงบน main) หัวข้อเปลี่ยนเป็น "6 เหตุผลที่ควรใช้ Prism" แสดง 6 ข้อสั้น ๆ ข้อละหนึ่งบรรทัด จัด 3 คอลัมน์ (แท็บเล็ต 2 มือถือ 1): ไทยเต็มรูปแบบ, แจ้งเตือนไลฟ์ TikTok (เบต้า), การ์ดสะสมและกาชา (พร้อมใช้งาน), เพลงในห้องเสียง (เบต้า), การ์ดต้อนรับสมาชิก (เบต้า), ตั้งค่าบนเว็บ (เบต้า) การตรวจ: lint, typecheck, unit 157, build ผ่าน ภาพหน้าจอ 1440 และ 390px ไม่ล้น

**4 ธันวาคม 2026 · จัดเลย์เอาต์หน้าแรกให้โล่งขึ้น และเพิ่มหัวข้อ "ทำไมต้อง Prism"** (commit ตรงบน main ตาม AGENTS.md, Vercel deploy Production อัตโนมัติ) หน้าแรกเอา FeatureGrid 6 ช่องด้านบนออก แทนด้วยหัวข้อ "สิ่งที่บอทตัวอื่นยังไม่มี" 4 ข้อแบบมีเลขกำกับ ไม่มีกรอบการ์ด: ไทยเต็มรูปแบบ, แจ้งเตือนไลฟ์ TikTok (เบต้า), การ์ดสะสมที่เปิดอัตราสุ่ม (พร้อมใช้งาน), ตั้งค่าทุกอย่างบนเว็บ (เบต้า) พร้อมลิงก์ไปหน้าฟีเจอร์ทั้งหมด ระยะห่างระหว่าง section เพิ่มจาก clamp(56px, 8vw, 104px) เป็น clamp(96px, 13vw, 184px) hero และ CTA ท้ายหน้าก็เว้นมากขึ้น FAQ หน้าแรกเหลือ 4 ข้อ (ข้อที่เหลืออยู่ในหน้า FAQ) หัวหน้าเพจอื่น ๆ (`.page-head` ใน `app/site.css`) เว้นบน-ล่างมากขึ้น เว็บอ้างอิง superlogical.com/rex เปิดไม่ได้จาก session (DNS ถูกบล็อก) จึงจัดตามหลักเว้นที่ว่างกว้าง หัวข้อใหญ่ ข้อความสั้น การตรวจ: lint, typecheck, unit 157, build ผ่าน ภาพหน้าจอ Chromium 1440 และ 390px ไม่ล้นแนวนอน ยังไม่ได้เปิดบน Production จริง

**4 ธันวาคม 2026 · Sound Lab แบบ YouTube ขึ้น Production** (push เข้า main เป็น `932067f`) Vercel รายงานบน GitHub ว่า deploy สำเร็จ ([deployment](https://vercel.com/blurdecs-projects/prism-bot/GvMvpUsDH77YGpeUvAZbSMKtwkBH)) ยังไม่ได้เปิดหน้าเว็บจริงเพราะเครือข่าย session บล็อก `*.vercel.app` ขั้นถัดไป: เปิด https://prism-bot-community.vercel.app/ บนคอมและ iPhone ลองเล่น หยุด เลื่อนเวลา และเปลี่ยนเพลงใน Sound Lab

**4 ธันวาคม 2026 · Sound Lab บนหน้าแรกเล่น MV จาก YouTube จริง** (ทำบน branch `claude/sound-lab-youtube-1796382466` แล้ว merge เข้า main ตาม AGENTS.md และตามที่ผู้ใช้สั่ง Vercel deploy Production อัตโนมัติจาก main) `components/home/home-music-player.tsx` เปลี่ยนจากไฟล์เสียงตัวอย่าง 3 เพลง (ลบ `public/audio/*.wav` แล้ว) เป็น MV ทางการ 5 เพลง: BTS Butter, BLACKPINK How You Like That, aespa Supernova, NewJeans Super Shy และ IVE LOVE DIVE ตรวจผ่าน YouTube oEmbed แล้วว่าทุกรหัสวิดีโอมีจริงและเปิดให้ฝังได้ ปกใช้รูป thumbnail ของ YouTube (`i.ytimg.com`) ตัวเล่นใช้ YouTube IFrame Player API ผ่าน `youtube-nocookie.com` โหลดสคริปต์เมื่อกดเล่นครั้งแรกเท่านั้น ก่อนกดแสดงเป็นรูปปกพร้อมปุ่ม Play วิดีโอแสดงในกรอบ 16:9 ตลอด (ตามเงื่อนไขของ YouTube ที่ห้ามซ่อนตัวเล่น) ควบคุมด้วยปุ่มของ Prism เอง (เล่น/หยุด ก่อนหน้า/ถัดไป แถบเลื่อนเวลา จบเพลงแล้วเล่นเพลงถัดไปเอง) คิวด้านขวามีรูปปก ชื่อเพลง ศิลปิน และแท่งอีควอไลเซอร์เมื่อกำลังเล่น พื้นหลังเป็นปกเพลงปัจจุบันเบลอจาง ๆ CSS อยู่ใน `app/product.css` (บล็อก `.sound-*`) การตรวจ: lint, typecheck, unit 157, build ผ่าน Chromium ที่ 1440 และ 390px เห็นปกและคิวครบ กดเล่นแล้วสร้างตัวเล่น YouTube ได้และปุ่ม Next เปลี่ยน MV ถูก (ทดสอบชั่วคราวด้วย host `www.youtube.com` เพราะ container บล็อก `youtube-nocookie.com` และสตรีมวิดีโอ จึงยังไม่ได้ยินเสียงจริง) รอบขัดเกลาตามสกิล better-ui/emil-design-eng: ปกค้างไว้จนตัวเล่นพร้อม (`onReady`) โดยปุ่ม Play จางเป็นจังหวะระหว่างโหลดแทนกรอบดำว่าง กันการสร้างตัวเล่นซ้ำเมื่อกดเพลงอื่นระหว่างโหลด (เพลงที่เลือกล่าสุดจะเล่นเมื่อพร้อม) พื้นหลังเบลอเฟดเข้า 400ms เมื่อเปลี่ยนเพลง hover บนปกเปลี่ยนจากซูมรูป 600ms เป็นหรี่รูป 200ms และขยายปุ่มเล็กน้อย มุมแถวคิว 12px = มุมรูป 4px + padding 8px ไอคอนก่อนหน้า/ถัดไปเส้น 2px จริงให้เข้ากับตัวอักษรหนา หัวคิวเปลี่ยนจาก Up next เป็น Queue เพราะรวมเพลงที่กำลังเล่น ข้อสังเกต: MV จอกว้าง (Butter) มีแถบดำในรูปปกและระหว่างเล่นเหมือนกัน ถ้าตัวเล่นโหลดไม่ขึ้นเลย (ไม่มี onReady/onError) ปุ่มจะค้างที่สถานะโหลด ขั้นถัดไป: เปิดหน้าแรกบน Production ด้วยเบราว์เซอร์จริงและ iPhone ตรวจว่าเล่นมีเสียง หยุด เลื่อนเวลา และเปลี่ยนเพลงได้

**4 ธันวาคม 2026 · เปลี่ยนภาพแชร์เป็นแบนเนอร์ Prism** ใช้แบนเนอร์ที่แนบมา ขนาด 1200 × 630 พิกเซล ที่ `apps/web/public/og-image.png` และตั้งชื่อกับคำอธิบายของการ์ดหน้าแรกเป็น Prism และ Elevate your Discord community. ตรวจ Build, TypeScript, ESLint, unit และ integration ผ่าน (ข้าม 1 รายการที่ต้องใช้ฐานข้อมูลทดสอบ) Vercel Production รุ่น ba9aa97 พร้อมใช้งาน ตรวจ metadata ด้วย user agent ของ Discord, X และ Facebook แล้ว และไฟล์ PNG ที่เสิร์ฟตรงกับไฟล์ในรีโป [HANDOFF](docs/HANDOFF.md#prism-og-banner)

**4 ธันวาคม 2026 · การ์ดแชร์ Prism และ Sticky Messages** ปรับภาพและข้อความตัวอย่างเมื่อแชร์เว็บไซต์ใน Discord เพิ่มวันหมดอายุให้ Sticky Messages ผ่านแดชบอร์ด ตรวจ Build, TypeScript, ESLint, unit 157 และ integration 82 ผ่าน (ข้าม 1 ตามสภาพแวดล้อม) ทดสอบวันหมดอายุกับ PostgreSQL จำลองและตรวจ migration บน Supabase แล้ว Vercel Production รุ่น 04a99a7 พร้อมใช้งานและเสิร์ฟภาพใหม่แล้ว Member Worker relay ยังตอบ 503 งานต่อไปคือเชื่อม Worker แล้วทดสอบการแชร์และการโพสต์ซ้ำใน Discord จริง แล้วทยอยเติมฟีเจอร์ Carl-bot ที่ยังขาด [HANDOFF](docs/HANDOFF.md#social-preview-and-sticky-expiry)

**4 ธันวาคม 2026 · สิทธิ์ของ Rays Custom Commands** เพิ่มการจำกัดห้องและยศแยกตามคำสั่ง ตรวจสิทธิ์เมื่อ Discord ส่งคำสั่งและก่อนแจกยศ คำสั่งเดิมที่ไม่มีรายการจำกัดเปิดให้ใช้ตามเดิม ตรวจ build, TypeScript, lint, unit 156 และ integration 82 ผ่าน มี 1 รายการข้ามตามเงื่อนไขสภาพแวดล้อม Vercel Production รุ่น 83e4e4a พร้อมใช้งาน ตรวจ URL เข้า Dashboard แล้วรักษาหมวดคำสั่งหลังล็อกอิน และ API ตอบ 401 เมื่อไม่มีเซสชัน งานถัดไปคือทดสอบกับ Discord จริงและเทียบความสามารถที่ยังขาดตามตาราง [HANDOFF](docs/HANDOFF.md#rays-command-access)

**4 ธันวาคม 2026 · ตรวจ Carl-bot Dashboard** เปิดตรวจใน Chrome ที่ล็อกอินแล้วครบ 25 เมนูใน 8 หมวด รวมหน้าที่แสดงเงื่อนไข Premium พบรายละเอียดสำหรับเทียบ Prism เช่น สิทธิ์รายคำสั่ง การคืนยศเมื่อกลับเข้าเซิร์ฟเวอร์ Voice XP, Autofeeds และ Starboard รอบนี้บันทึกผลสำรวจส่วนควบคุมที่เห็น งานถัดไปคือเทียบตารางกับ Prism ก่อนกำหนดขอบเขตการพัฒนารายเมนู [ตารางตรวจ](docs/HANDOFF.md#carl-bot-dashboard-review)

**4 ธันวาคม 2026 · หน้าเลือกเซิร์ฟเวอร์** แยกกลุ่ม Choose a server, Add Prism และ Status unverified พร้อมค้นหาชื่อเซิร์ฟเวอร์และนับจำนวนในแต่ละกลุ่ม เซิร์ฟเวอร์ที่ยืนยันว่าไม่มีบอทมีลิงก์เชิญตรง งานถัดไปคือยืนยันกับบัญชี Discord จริงหลังขึ้น Production [รายละเอียด](docs/HANDOFF.md#installed-server-picker)

**4 ธันวาคม 2026 · เหตุการณ์สมาชิกเข้า–ออกผ่าน Rust** เพิ่มการส่งเหตุการณ์เข้า–ออกไปยัง API เดิม เพื่อใช้ Welcome, Welcome DM, Goodbye, Auto Roles, สถิติสมาชิก, Invite Tracking และบันทึกสมาชิกจาก Dashboard เดิม กำหนดเซิร์ฟเวอร์เดียวกันบน Rust และ Node เพื่อให้มีผู้ส่งเหตุการณ์เพียงฝั่งเดียว ขั้นถัดไปตั้งค่า relay บนโฮสต์ทดสอบแล้วตรวจใน Discord จริง [คู่มือรันเหตุการณ์สมาชิก](apps/discord-bot/README.md#enable-member-events-for-test-servers)

**4 ธันวาคม 2026 · เริ่มบอท Discord ด้วย Rust** เพิ่มโปรเซส Gateway ใน `apps/discord-bot` ให้ตอบ `@Prism ping` ในเซิร์ฟเวอร์ที่กำหนด ขั้นถัดไปรันบนโฮสต์ทดสอบด้วย token ของบอทและยืนยันการตอบใน Discord จริง [คู่มือรันบอท Rust](apps/discord-bot/README.md)

**4 ธันวาคม 2026 · เก็บโค้ดหัวข้อ Dashboard และ Demo** ลบพารามิเตอร์ไอคอนที่ `GuildSection` ไม่ใช้และลบ import ที่ไม่เหลือจุดใช้งาน ไอคอนเมนูและแท็บใช้ข้อมูลเดิม TypeScript, ESLint, Production Build, unit และ integration ผ่าน ข้าม 1 integration ที่ต้องใช้ฐานข้อมูลทดสอบแยก การทดสอบในกิลด์จริงยังต้องใช้บัญชี Discord ที่มีสิทธิ์

**4 ธันวาคม 2026 · Invites และ Activity Log บน main** รวมรายงานยอดลิงก์และประวัติการเข้าไว้ในหน้า Invites ลิงก์เดิมเปิดแท็บยอดลิงก์ได้ เพิ่มตัวกรอง Audit ตามประเภท ช่วงวัน และ Discord ID ของผู้ดำเนินการใน Activity Log พร้อมแบ่งหน้าจากข้อมูลเดิม ตั้งกติกาใน AGENTS ให้ทำงานบน `main` เท่านั้น [บันทึกส่งต่องาน](docs/HANDOFF.md#invites-and-activity)

**4 ธันวาคม 2026 · Dashboard backlog และเมนูซ้ำ** เพิ่ม Auto Reacts, Discord Counters, Honeypot alerts, Suggestions และ Panel templates รวมปุ่มตั้งค่า Slowmode และ XP ไว้เฉพาะหน้าที่ดูแลโดยตรง รวมการ์ด Feature Library ที่ปลายทางเดียวกัน และให้ลิงก์ Room templates เดิมพาไป Server setup ลงห้า migration แล้ว ตรวจ RLS และสิทธิ์ Data API งานค้างคือทดสอบ Discord จริงและเชื่อม Member Worker สำหรับระบบที่ทำงานอัตโนมัติ [บันทึกส่งต่องาน](docs/HANDOFF.md#backlog-and-duplicates)

**4 ธันวาคม 2026 · รีดีไซน์แดชบอร์ดและทั้งเว็บขึ้น Production** ([PR #27](https://github.com/blurdec/Prism/pull/27) squash-merge เข้า main เป็น `310414e`) Vercel Preview ของ `a0e803d` build ผ่านก่อน merge และ Vercel รายงานบน GitHub ว่า deploy `310414e` เสร็จแล้ว ([deployment](https://vercel.com/blurdecs-projects/prism-bot/8HwonPuDcmYti5yFrNRfCBZtZkzA)) ยังไม่ได้เปิดดูหน้าเว็บจริง เพราะเครือข่ายของ session นี้บล็อก `*.vercel.app` ขั้นถัดไป: เปิด https://prism-bot-community.vercel.app/ ยืนยันว่าหน้าแรกเหมือนเดิม แล้วเปิด /commands, /faq, /status, /features/music และ /dashboard บนเดสก์ท็อปและโทรศัพท์ ล็อกอินแล้วไล่ดูหน้าฟอร์มในแดชบอร์ด (Welcome, Tickets, Server setup) ว่ากล่องข้างในเข้ากับ token ใหม่

**4 ธันวาคม 2026 · รีดีไซน์ทั้งเว็บ (ยกเว้นหน้าแรก) ให้ใช้ระบบเดียวกับแดชบอร์ด** (branch `claude/dashboard-polish-1796371288` รวมสองรอบแดชบอร์ดด้านล่าง ผู้ใช้สั่ง commit, merge, push และ deploy จึงเปิด PR แล้ว squash-merge เข้า main ให้ Vercel deploy Production อัตโนมัติ ผลการ deploy บันทึกในรายการถัดไป) (1) **โครงสร้าง** ย้ายทุกหน้าใต้ `app/(web)/(site)/` ยกเว้น `page.tsx` (หน้าแรก) เข้า route group ใหม่ `(pages)/` ซึ่งมี `layout.tsx` ครอบด้วย `<div className="site-v2">` URL เดิมไม่เปลี่ยน หน้า 404 และหน้า error ใส่ `site-v2` เองใน `<main>` (2) **`app/site.css`** (import ใน `(web)/layout.tsx`) ประกาศ token โทนกลางชุดเดียวกับแดชบอร์ดบน `body:has(.site-v2)` จึงมีผลกับ header, footer และ command dialog ด้วย แต่หน้าแรกยังใช้ `globals.css` เดิมทั้งหมด `.panel` เป็นพื้น `#111216` ring ขาว 8% + border โปร่งใส มุม 12px, `.button` มุม 8px สีทึบ ปุ่มหลักสีขาวตัวอักษรเข้ม ไม่มีไล่สีหรือเงาเรือง hover อยู่ใต้ `@media (hover: hover)` กด `scale(.97)`, `.eyebrow` ไม่เป็น mono ตัวพิมพ์ใหญ่แล้ว, `.field` คงเส้นขอบจริง 14% (เพื่อ contrast 3:1), เมนูบนและเมนูมือถือใช้พื้นจางแทนพื้นม่วง และมี pattern หัวหน้าเพจ `.page-head` (eyebrow, h1 600 น้ำหนัก, คำอธิบาย, เส้นคั่นล่าง) กับ `.text-link` (3) **หน้า** Commands, FAQ, Status, Demo, Privacy, Terms, Invite setup, Leaderboard และ 404 ใช้ `.page-head` แทนหัวข้อเดิมที่มีไล่สีรัศมี คำว่า Discord สีคราม หรือกล่องไล่สี Leaderboard ตัดภาพถ้วยรางวัลตกแต่งและกริดจางออก ไอคอนในกรอบสี่เหลี่ยม (Status, Leaderboard, FAQ, 404) เปลี่ยนเป็นไอคอนเล็กสีเทาข้างหัวข้อ FAQ คำถามเป็นรายการเส้นคั่นแทนการ์ดซ้อน รายการคำสั่งและตัวกรองใช้สีกลาง หมวดที่เลือกใช้พื้นจาง (4) **CSS module** `feature-detail.module.css` สามหน้าใช้สีเน้นเดียวกัน hero เป็นหัวหน้าเพจแบบไม่มีกล่อง (เดิมเป็นกล่องใหญ่ที่ครึ่งขวาว่าง) ความสามารถเป็นคอลัมน์เส้นคั่นบน, `card-codex.module.css` หัวข้อและ hero ไม่มีไล่สี/กริดจาง ส่วนอาร์ตการ์ดและสีความหายากคงเดิมเพราะเป็นเนื้อหา, `leaderboard.module.css` ตัวเลขใช้ tabular-nums แทน mono อันดับหนึ่งใช้พื้นจางแทนไล่สี งานค้าง: ส่วนประกอบเดโมที่หน้าแรกใช้ร่วม (`components/demo/music-player.tsx`, `decorator.tsx`, `tab-bar.tsx`, `transcript-demo.tsx`) และ `globals.css` ไม่ได้แก้ เพื่อไม่ให้หน้าแรกเปลี่ยน จึงยังมีสีครามบางจุดในแท็บ `/demo` การตรวจ: `npm run lint`, `npm run typecheck`, `npm test` (ผ่าน 142) และ `npm run build` ผ่าน ดูใน Chromium บน `next dev` ที่ 1440px (Commands, FAQ, Status, Features music/tickets, Cards, Leaderboard, Plans, Docs, Privacy, Demo, Dashboard chooser, 404 และหน้าแรกเพื่อยืนยันว่าไม่เปลี่ยน) และ 390px (Commands, FAQ, Status, Features music)

**4 ธันวาคม 2026 · รีดีไซน์แดชบอร์ดรอบใหญ่ (un-slop) ตามสกิล better-ui และ emil-design-eng** (branch `claude/dashboard-polish-1796371288` ต่อจากรอบขัดเกลา merge เข้า main พร้อมรอบรีดีไซน์ทั้งเว็บด้านบน) (1) **โทเคนสีของแดชบอร์ด** ใช้โทนกลางชุดเดียว มีสีเน้น `#a5b4fc` สีเดียว และสีสถานะ ความลึกใช้ ring ขาว 8% แบบ dark mode พร้อม border โปร่งใส (ยังเห็นขอบในโหมด forced-colors) แทนกรอบสีม่วงและเงาเรือง ปุ่ม `.button` และ `.panel` ในแดชบอร์ดเปลี่ยนจากทรงแคปซูลไล่สีเป็นมุมโค้ง 8px สีทึบ (มีผลเฉพาะใน `.workspace` และหน้าเลือกเซิร์ฟเวอร์ หน้าเว็บหลักไม่เปลี่ยน) (2) **หัวหน้าเพจใหม่** มีชื่อกลุ่ม ชื่อหน้า และคำอธิบาย `GuildSection` มี prop ใหม่ `primary` (ใช้กับทุกหน้าใน `page.tsx`) ทำให้ไม่แสดงชื่อหน้าซ้ำในกล่องอีก การ์ดรองไม่มีไอคอนในกรอบสี่เหลี่ยมแล้ว (3) **Overview** Server status เป็นตารางตัวเลขเส้นคั่น 1px พร้อมจุดสถานะ, Needs attention และ Setup checklist (เดิมชื่อ Quick Setup) เป็นรายการแบบมีเส้นคั่นแทนการ์ดซ้อนการ์ด, **ตัดส่วน Quick actions ออก** เพราะลิงก์ซ้ำกับ Needs attention และเมนู, กราฟกิจกรรมไม่มีเงาเรือง ไม่มีไล่สี และไม่มีกรอบซ้อน (4) **เมนูด้านข้าง** ไอคอนและตัวอักษรสีเทา หน้าที่เลือกอยู่ใช้พื้นจาง + ไอคอนสีเน้น และปุ่มสลับเซิร์ฟเวอร์ใช้ไอคอน `ChevronsUpDown` (5) **หน้าเลือกเซิร์ฟเวอร์** หัวหน้าไม่มีกล่องไล่สี การ์ดเป็นแถวกะทัดรัดที่มีลูกศรขยับตอน hover (6) Member insights, Permission audit และ DashboardNotice ไม่มีกล่องซ้อนกันแล้ว การตรวจ: `npm run lint`, `npm run typecheck`, `npm test` (ผ่าน 142) และ `npm run build` ผ่าน ดูภาพจาก `next dev` ที่ใช้ข้อมูลตัวอย่างชั่วคราว (แพตช์ไม่ได้ commit) ทั้ง desktop 1440px และมือถือ 390px หน้าที่ต้องล็อกอินจริง (แผงฟอร์มต่าง ๆ) ยังไม่ได้ดูในเบราว์เซอร์ ขั้นถัดไป: เปิด Vercel Preview แล้วไล่ดูหน้าฟอร์ม (Welcome, Tickets, Server setup) ว่ากล่องข้างในเข้ากับ token ใหม่ แล้วเปิด PR เข้า main

**4 ธันวาคม 2026 · ขัดเกลาแดชบอร์ดตามสกิล better-ui และ emil-design-eng** (branch `claude/dashboard-polish-1796371288` แตกจาก main `acbd4b7` push ขึ้น GitHub แล้ว ยังไม่ได้เปิด PR และยังไม่ได้ตรวจ Vercel Preview) (1) **hover** ของ `.serverSwitch`, `.mobileMenuButton`, `.sectionLink` และ `.serverCard` ย้ายเข้า `@media (hover: hover)` เพื่อไม่ให้ค้างบนจอสัมผัส และตั้ง `-webkit-tap-highlight-color: transparent` (2) **สถานะกด** `scale(.97)` บนปุ่มสลับเซิร์ฟเวอร์ ปุ่มเมนูมือถือ และปุ่มเลือกตัวเลขในกราฟกิจกรรม และ `scale(.98)` บนการ์ดเซิร์ฟเวอร์ ใช้ `var(--ease-out)` 160ms ปิดเมื่อ reduced motion (3) **ลิ้นชักมือถือ** เปลี่ยนจาก keyframes 180ms เป็น transition ที่ย้อนกลับกลางทางได้ เปิด 280ms เส้นโค้งแบบ drawer ปิด 200ms และ backdrop จางเข้าออก (`@starting-style` + `allow-discrete` เบราว์เซอร์ที่ไม่รองรับจะปิดทันทีเหมือนเดิม) (4) **ไอคอนเซิร์ฟเวอร์** ที่มีรูปตัดกรอบสีม่วงออกและใช้ outline ขาว 10% ด้านในแทน (5) **มุมโค้งซ้อนกัน** ของรายการเลือกที่เลื่อนได้ (form-kit, safety-editor 2 จุด, server-setup-wizard) เป็น 15px = 6px + padding 8px + เส้นขอบ 1px (6) **ไอคอนเมนูด้านข้าง** เส้น 1.5px จริง (`absoluteStrokeWidth`) ให้เข้ากับตัวอักษรน้ำหนักปกติ การตรวจ: `npm run lint`, `npm run typecheck`, `npm test` (ผ่าน 142) และ `npm run build` ผ่านในเครื่อง ยังไม่ได้เปิดดูในเบราว์เซอร์ เพราะหน้าแดชบอร์ดต้องล็อกอิน Discord ขั้นถัดไป: เปิด Vercel Preview ของ branch แล้วลองบนมือถือ: เปิด/ปิดลิ้นชักเร็ว ๆ, แตะการ์ดเซิร์ฟเวอร์และลิงก์เมนู (ต้องไม่มี hover ค้าง) และดูไอคอนเซิร์ฟเวอร์ที่มีรูป

**4 ธันวาคม 2026 · หน้าแรกรอบสี่ขึ้น Production** ([PR #25](https://github.com/blurdec/Prism/pull/25) squash-merge เข้า main เป็น `d7367ff`) Vercel Preview ของ branch (`649ecf0` และ `b93b005`) build ผ่านก่อน merge และ Vercel รายงานบน GitHub ว่า deploy `d7367ff` เสร็จแล้ว ([deployment](https://vercel.com/blurdecs-projects/prism-bot/HybHxDRM9XYwpPw1WHe9ykXEZeZj)) ยังไม่ได้เปิดดูหน้าเว็บจริง เพราะเครือข่ายของ session นี้บล็อก `*.vercel.app` ขั้นถัดไป: เปิด https://prism-bot-community.vercel.app/ บนเดสก์ท็อปและโทรศัพท์ ดูว่า FAQ 7 ข้อ ตัวอย่างแดชบอร์ด 5 แท็บ (แถบแท็บเป็นแถวเดียวบนมือถือ) และส่วน Prism in your community แสดงครบ และปุ่ม Support center/Join the community ไปถูกที่

**4 ธันวาคม 2026 · หน้าแรกรอบสี่: คืน FAQ ตัวอย่างแดชบอร์ด 5 แท็บ และ Prism in your community** (branch `claude/landing-restore-1796369950` แตกจาก main `87e79f4` ตามคำขอผู้ใช้ push ขึ้น GitHub แล้ว Vercel Preview ของ `649ecf0` build ผ่าน เปิด PR เพื่อ merge เข้า main ตามที่ผู้ใช้สั่ง Vercel deploy Production อัตโนมัติจาก main ผล Production บันทึกในรายการถัดไปหลัง deploy) (1) **FAQ** กลับมาเป็นสองคอลัมน์ (หัวข้อและลิงก์ See all FAQs ด้านซ้าย คำถามด้านขวา ไอคอนบวกหมุนเป็นกากบาท) เพิ่มจาก 3 เป็น 7 ข้อ: Prism คืออะไร, ต้องใช้ Administrator ไหม (ลิงก์ `/faq#bot-permissions`), ลองก่อนติดตั้งได้ไหม (ลิงก์ `/demo`), ใช้ฟรีไหม (ลิงก์ `/plans`), แจ้งเตือนไลฟ์รองรับแพลตฟอร์มไหน, เพลงมาจากไหน และใช้เฉพาะเพลงหรือทิกเก็ตได้ไหม คำตอบอิงข้อความใน `/faq`, `/plans`, `lib/docs.ts` และ README ของ voice-worker บรรทัดเรื่องสิทธิ์ใต้ CTA ท้ายหน้าลบออกเพราะซ้ำกับข้อ 2 (2) **ตัวอย่างแดชบอร์ด 5 แท็บ** คืน `components/product/showcase.tsx`: Overview (ชื่อเซิร์ฟเวอร์ ตัวเลข 4 ช่อง และ Recent activity จาก `previewDashboard`), Music (ฟอร์มตั้งค่าใน `GuildSection` แบบแดชบอร์ดจริงและ MusicPlayer), Tickets (ฟอร์มและ Transcript V2 ใน `GuildSection`), Rooms (Decorator) และ Analytics (ActivityChart) แถบแท็บย้ายไป `components/demo/tab-bar.tsx` ที่ `/demo` ใช้ร่วมกัน (role tablist ลูกศรซ้ายขวา Home/End) บนมือถือแท็บเรียงแถวเดียวโดยไอคอนอยู่เหนือชื่อ คืน `components/dashboard/transcript-demo.tsx` และคำอธิบาย Support tickets เดิม Explore sample transcripts (3) **Prism in your community** กลับมาเป็นสองคอลัมน์ ตัวอย่างห้อง `#prism-hub` มีสองข้อความ คือแจ้งเตือนไลฟ์ Twitch ตามเทมเพลตเริ่มต้นใน `notification-editor.tsx` และการ์ด `/play` ไม่มีกรอบซ้อนรอบตัวอย่างและไม่มีชิป Discord preview/Preview ปุ่มเป็น Join the community เมื่อตั้ง `PRISM_SUPPORT_DISCORD_URL` ไว้ ไม่งั้นเป็น Support center ผลตรวจ: typecheck และ lint ผ่าน unit 142 ผ่าน integration 72 ผ่าน ข้าม 1 (ไม่มีฐานข้อมูลทดสอบ) build ผ่าน Chromium บน `next start` คลิกครบ 5 แท็บที่ 1440 และ 390px ลูกศรขวาจาก Analytics วนกลับ Overview เปิดคำตอบ FAQ ได้ ไม่มีส่วนล้นแนวนอน console มีแค่ Vercel Analytics 404 ซึ่งเกิดเฉพาะนอก Vercel หน้าสูง 3,597px ที่ 1440px และ 4,560px ที่ 390px ขั้นถัดไป: หลัง deploy ตรวจหน้าเว็บจริงบนเดสก์ท็อปและมือถือ

**4 ธันวาคม 2026 · หน้าแรกขึ้น Production** ([PR #23](https://github.com/blurdec/Prism/pull/23) squash-merge เข้า main เป็น `9b7fb94`) Vercel Preview ของ branch (`32a703e`) build ผ่านก่อน merge และ Vercel รายงานบน GitHub ว่า deploy `9b7fb94` เสร็จแล้ว ([deployment](https://vercel.com/blurdecs-projects/prism-bot/HpwVMyQFX62nfDFhtA4duTrJBGYe)) ยังไม่ได้เปิดดูหน้าเว็บจริง เพราะเครือข่ายของ session นี้บล็อก `*.vercel.app` ทั้ง Preview และ Production ขั้นถัดไป: เปิด https://prism-bot-community.vercel.app/ บนเดสก์ท็อปและโทรศัพท์ ดูว่าไม่มีส่วน FAQ/community แล้ว Sound Lab กับแผง Activity overview ใช้พื้นเดียวกัน และ Dashboard Overview หลังล็อกอินแสดงป้ายวันที่แบบไม่มีกรอบ

**4 ธันวาคม 2026 · หน้าแรกรอบสาม: แผง Activity overview และ merge** (branch `claude/clever-tesla-nyg7wc` เปิด PR เพื่อ merge เข้า main ตามที่ผู้ใช้สั่ง Vercel deploy Production อัตโนมัติจาก main) แก้สองจุดที่ยังไม่เข้ากันใน `components/dashboard/activity-chart.tsx` ซึ่งแดชบอร์ดจริงใช้ด้วย: ป้าย Last 7 days ไม่มีกรอบแล้ว (กรอบทำให้ดูเหมือนปุ่มเลือกวันที่) และ View daily totals ใช้ summary แบบ flex เหมือน details อื่นในแดชบอร์ดพร้อมลูกศรที่หมุนเมื่อเปิด แทน marker ▸ ของเบราว์เซอร์ ผลตรวจ: typecheck, lint, unit 142, integration 72 (+1 ข้าม) และ build ผ่าน ตรวจใน Chromium ว่าเปิดตารางรายวันได้ ผล Preview, merge และ Production บันทึกในรายการถัดไปหลัง deploy

**4 ธันวาคม 2026 · หน้าแรกรอบสอง: ตัดทั้งส่วนที่ไม่จำเป็นและรวมสไตล์** (branch `claude/clever-tesla-nyg7wc` push แล้ว ยังไม่เปิด PR ยังไม่ deploy ต่อจากรอบแรกด้านล่าง) (1) **ตัดทั้งส่วน** หัวข้อ Tools for your server และลิงก์ All features (ไปหน้าที่มี 6 รายการเดิม) เหลือ `h2` แบบ sr-only ส่วน Prism in your community (ตัวอย่าง /play เป็นเครื่องเล่นเพลงตัวที่สามบนหน้า ลิงก์ซัพพอร์ตมีใน footer แล้ว) และ FAQ ทั้งส่วน (ข้อแรกซ้ำกับ hero ข้อสามชี้ไปที่ตัวอย่างบนหน้าเดียวกัน) ข้อเรื่องสิทธิ์ย้ายเป็นบรรทัดใต้ปุ่ม CTA ท้ายหน้า ตรวจแล้วว่า `baselinePermissions` ใน `lib/discord/invite.ts` ไม่มี Administrator ประโยคใต้หัวข้อ hero เปลี่ยนเป็นประโยคเดียวที่ไม่ไล่รายการฟีเจอร์ซ้ำกับรายการด้านล่าง (2) **ตัวอย่างแดชบอร์ด** เหลือแผง Analytics แผงเดียว ไม่มีแท็บ (แท็บ Music เป็นเครื่องเล่นเพลงซ้ำ แท็บ Tickets ให้กรอก Discord ID ในฟอร์มจำลอง แท็บ Rooms มีที่ `/demo`) ลบ `components/product/showcase.tsx`, `components/home/discord-preview.tsx`, `components/dashboard/transcript-demo.tsx` ที่ไม่มีที่ใช้แล้ว และ `questions` ใน `lib/product.ts` คำอธิบายฟีเจอร์ Support tickets เลิกอ้าง Explore sample transcripts เพราะไม่มีเดโมนั้นบนเว็บแล้ว (3) **สไตล์ไม่เข้ากัน** แผงที่ฝังจากแดชบอร์ดใช้พื้นขาวโปร่ง ขอบ white/10 มุม 16px ส่วนของหน้าแรกเองใช้พื้นน้ำเงินทึบ ขอบคราม มุม 20px/pill และสีเทาตัวอักษรราวหกค่า Sound Lab จึงเปลี่ยนมาใช้พื้นและขอบเดียวกับ `consolePanel` แถวมุม 8px สีเลือกเดียวกับแดชบอร์ด (`--selected`) และปุ่ม Play ไล่สีเดียวกับ Add to Discord สีตัวอักษร/ขอบในหน้าแรกเปลี่ยนเป็น `--text`, `--muted`, `--border` และ `--teal` ใหม่ใน `globals.css` ฟอนต์หัวข้อ splash เปลี่ยนจาก Avenir Next เป็น `--font-display` และลบ CSS เมนูที่ไม่มีใครใช้แล้ว (`nav-group`, `nav-submenu`, `nav-vote`, `language-selector`) ผลตรวจ: typecheck และ lint ผ่าน unit 142 ผ่าน integration 72 ผ่าน ข้าม 1 (ไม่มีฐานข้อมูลทดสอบ) build ผ่าน Chromium บน `next start` สลับตัวชี้วัดในกราฟและเลือกเพลงได้ ไม่มี console error หน้าสั้นลงจาก 3,789px เหลือ 2,687px ที่ 1440px และจาก 4,711px เหลือ 3,487px ที่ 390px งานค้าง: ภายในแผง Activity overview (ชิปวันที่มุมเหลี่ยม ลูกศร details แบบเดิม ตัวเลข mono) ยังเป็นสไตล์ของแดชบอร์ดจริงซึ่งไม่ได้แก้รอบนี้ ขั้นถัดไป: เปิด PR เมื่อได้รับอนุญาต แล้วตรวจ Vercel Preview บนโทรศัพท์จริง

**4 ธันวาคม 2026 · ลดส่วนเกินบนหน้าแรก** (branch `claude/clever-tesla-nyg7wc` push ขึ้น GitHub แล้ว ยังไม่เปิด PR ยังไม่มี Vercel Preview และยังไม่ deploy) ปรับหน้าแรกตามแนว emil-design-eng และ better-ui: (1) **ตัดป้ายที่บรรยายซ้ำ** ป้าย `A BOT FOR DISCORD COMMUNITIES` ที่ซ้ำกับหัวข้อ แถบตัวเลข Cards/Commands/Website probe latency (เลิกเรียก `/api/status` จากหน้าแรก) คำโปรยใต้หัวข้อที่อธิบาย UI ข้าง ๆ ป้าย Track queue/Selected track และคำว่า Prism Sound Lab ที่ซ้ำใต้ทุกเพลง ชิป Discord preview และ Preview ในตัวอย่างข้อความ Discord และในตัวอย่างแดชบอร์ดลบแท็บ Overview ที่ซ้ำกับ Analytics พร้อมป้าย Demo data/คำอธิบายข้อมูลจำลองที่ซ้ำกันสามจุด เหลือ `Sample server` จุดเดียว (2) **ลดกล่องซ้อนกล่อง** เอากรอบ console รอบแดชบอร์ด กรอบ `prism-discord-frame` และกล่อง CTA ท้ายหน้าออก ฟีเจอร์ 6 รายการเปลี่ยนจากการ์ดมีกรอบเป็นรายการคั่นเส้นบาง ใช้ข้อความสั้นจากฟิลด์ใหม่ `summary` ใน `lib/product.ts` และซ่อนป้าย Available เฉพาะหน้าแรก (หน้า `/features` ยังแสดงคำอธิบายเต็มและป้ายครบ) แท็บแดชบอร์ดเป็น segmented control FAQ เป็นสองคอลัมน์พร้อมไอคอนบวกหมุนเป็นกากบาท (3) **รายละเอียด** hover ทั้งหมดในหน้าแรกอยู่ใต้ `@media (hover: hover)` ปุ่มกดย่อ `scale(.97)` ด้วย `--ease-out` ใหม่ใน `globals.css` เลื่อนไอคอน Play 1px ให้ดูกึ่งกลาง ลด letter-spacing หัวข้อหลักจาก -.065em เป็น -.045em และใส่ `overscroll-behavior: contain` ให้เมนูมือถือ (4) **Splash** คงภาพและเวลาเดิม (อย่างน้อย 1.8 วินาที) แต่ลบข้อความขั้นตอนปลอม Initializing/Establishing secure connections และป้าย SYSTEM/RESOURCES/COMMUNITY และเปลี่ยนหัวข้อ splash จาก `h1` เป็น `p` (5) **ลบโค้ดที่ไม่มีใครใช้** `components/home/feature-previews.tsx`, `card-showcase.tsx`, `pricing.tsx`, `components/product/live-metrics.tsx` และ CSS หน้าแรกรุ่นเก่า (orbit/core/glint, `prism-feature*`, `home-feature*`, `.prism-hero-art` ที่ประกาศซ้ำสามรอบ) สไตล์หน้าแรกย้ายมารวมที่ `app/landing.css` ผลตรวจ: typecheck และ lint ผ่าน unit 142 ผ่าน integration 72 ผ่าน ข้าม 1 (ไม่มี `PRISM_TEST_DATABASE_URL` ข้ามเหมือนบน main) `next build` ผ่าน ตรวจใน Chromium บนเครื่อง dev ที่ 1440, 820 และ 390px ไม่มีส่วนล้นแนวนอน และบน `next start` เลือกเพลงและสลับแท็บแดชบอร์ดได้ console มีแค่ Vercel Analytics 404 ซึ่งเกิดเฉพาะนอก Vercel งานค้าง: ส่วนประกอบเดโมที่ใช้ร่วมกับ `/demo` และแดชบอร์ด (Music player, Queue, Rooms decorator, Activity overview) ยังมีกรอบซ้อนด้านในและป้าย `Music player`/`Prism SOUND LAB` ไม่ได้แก้รอบนี้ ขั้นถัดไป: เปิด PR เมื่อได้รับอนุญาต แล้วตรวจ Vercel Preview บนโทรศัพท์จริง

**4 ธันวาคม 2026 · Rebrand ส่วนที่เหลือจาก PR #7** (branch `rebrand/prism-identifiers-v2` ทำใหม่จาก main `ed0f74d` แทน PR #7 ที่ชนกับ main 8 ไฟล์ ยังไม่ merge/deploy) เปลี่ยนชื่อคุกกี้ Dashboard ชื่อเดิม 3 ตัว เป็น `prism-*` และคุกกี้ invite-state เดิมเป็น `prism-invite-state` คุกกี้ถูกเข้ารหัสโดยผูกกับชื่อ จึงต้องล็อกอิน Dashboard ใหม่หนึ่งครั้งหลัง deploy และใครที่กำลังเชิญบอทอยู่ตอน deploy ต้องเริ่มใหม่ เปลี่ยนคีย์ localStorage ของ demo wallet และ dashboard ชื่อเดิม เป็นชื่อ Prism โดยยังอ่านคีย์เดิมและย้ายให้เมื่อบันทึกครั้งถัดไป เปลี่ยน pack id ของ Card Codex จาก schema ชื่อเดิม เป็น `prism` (อยู่ใน state ของหน้าเท่านั้น ไม่มีข้อมูลที่บันทึกไว้) และเพิ่ม `PRISM_PRIVACY_CONTACT_EMAIL` โดยยังอ่านตัวแปรชื่อเดิม ถ้ายังไม่ได้ตั้งชื่อใหม่ คงไว้ตามเดิม: schema view ชื่อเดิม, rarity ชื่อเดิม, คำสั่ง คำสั่ง status เดิม และ custom id ปุ่ม status เดิม, ตัวแปรชื่อเดิมสำรอง และ CSS token สีชื่อเดิม ผลตรวจบน Node 24.18: lint, typecheck, unit 142, integration 72 ผ่าน 1 ข้าม (ฐานข้อมูลจริง) ไม่ได้ build ในเครื่อง ใช้ผล Vercel Preview งานต่อ: review แล้ว merge จากนั้นล็อกอิน Dashboard บน Production ใหม่เพื่อยืนยันคุกกี้ `__Host-prism-session` และปิด PR #7

**4 ธันวาคม 2026 · จัดระเบียบ branch และ PR** (แก้บน GitHub เท่านั้น ไม่มีโค้ดเปลี่ยน) ลบ branch ที่ merge แล้ว 16 อัน (PR #3, #5, #6, #9–#20 และ `codex/prism-workspaces-docs-sound-lab` ที่อยู่บน main ครบแล้ว) ก่อนลบตรวจว่าหัว branch ตรงกับ commit ที่ PR merge ทุกอัน จากนั้นเทียบทีละบรรทัดกับ main แล้วปิด PR #1, #2, #4, #8 และลบ branch ของ PR เหล่านั้นกับ `codex/prism-button-roles`: #2 (robots) และ #8 (Vercel Analytics) มีบน main ครบแล้ว, Button roles อยู่บน main ในรุ่นใหม่กว่า, #1 (บอท discord.js แยก) และ #4 (Message Studio) ถูกแทนด้วย Voice Worker และตัวแก้ Embed ใน Dashboard โค้ดของ PR ที่ปิดกู้ได้จากปุ่ม Restore branch งานค้าง: PR #7 (rebrand) ชนกับ main 8 ไฟล์ ควรปิดแล้วทำส่วนที่เหลือใหม่จาก main ได้แก่ชื่อคุกกี้ session และ invite-state, คีย์ localStorage ของ demo wallet, card codex และ dashboard ชื่อเดิม, pack id schema ชื่อเดิม และตัวแปร privacy contact ชื่อเดิม (ให้อ่านทั้งชื่อ `PRISM_` และชื่อเดิม เหมือนตัวแปรอื่น) การเปลี่ยนชื่อคุกกี้ session จะทำให้ทุกคนต้องล็อกอิน Dashboard ใหม่หนึ่งครั้ง

**4 ธันวาคม 2026 · ส่วน B Wave 0–1: การ์ดต้อนรับรายสมาชิก** (merge เข้า main ผ่าน PR #20 เป็น `bbfe4bc` และ deploy Production แล้ว ยังไม่ทดสอบจริงในกิลด์) Wave 0 อยู่บน main แล้ว (PR #12, [Owner setup checklist](apps/voice-worker/README.md#owner-setup-checklist)) ยังรอเจ้าของเปิด Server Members Intent และตั้ง `PRISM_MEMBER_EVENTS_TOKEN` บน Vercel Production (ตรวจเฉพาะชื่อตัวแปร ยังไม่มี) Wave 1 ที่มีบน main แล้ว (Server logs, Auto roles, Protected roles, Raid protection, Verification, Moderation cases) ไม่สร้างซ้ำ งานใหม่คือการ์ดรูปภาพต่อยอด Welcome & Goodbye เดิม: ติ๊ก "Attach a member card image" ในข้อความ embed ของ welcome/goodbye (DM ไม่รองรับ) การ์ด 1100×380 มีอวตาร ชื่อ ลำดับสมาชิก ชื่อเซิร์ฟเวอร์ และแถบสเปกตรัม เรนเดอร์ที่ `/api/cards/greeting` จาก URL ที่เซ็น HMAC เท่านั้น (แก้ค่าแล้วได้ 404) รับอวตารจาก Discord CDN เท่านั้น ฟอนต์ไทยฝังในตัว ไม่มี migration ใหม่ (ใช้ `prism_greetings.rules` เดิม เพิ่มฟิลด์ `card` ค่าเริ่มต้นปิด) ผลตรวจ: typecheck, lint, unit 142, integration 71 (+1 ข้าม), build, Worker 27 ผ่านบน Node 24 ตรวจหน้า 390px/1280px ไม่ล้น ป้าย "Member card images" เป็น Requires setup จนกว่าจะส่งจริงในกิลด์ทดสอบ [รายละเอียด](docs/HANDOFF.md#member-card-images)

**4 ธันวาคม 2026 · ส่วน A: Server setup wizard** (merge เข้า main ผ่าน PR #20 เป็น `bbfe4bc` และ deploy Production แล้ว ยังไม่ทดสอบจริงในกิลด์) เพิ่มหน้า Dashboard → Server → **Server setup** (ลิงก์จาก Quick Setup) สร้างหมวด ห้อง และยศจากเทมเพลต Community, Gaming, Study/Class, Creator (ไทย/อังกฤษ เก็บเป็นข้อมูลใน `apps/web/lib/server-setup/templates.json`) สไตล์ชื่อ Soft Prism (ค่าเริ่มต้น), Prism Glow, Clean แยกใน `styles.json` และอักษรที่อนุญาตชุดเดียวใน `glyphs.json` มีระดับ Safe/Extended, ตัวคั่น, ชื่อเต็ม/ย่อ, ช่องว่างทดลอง (ปิดเป็นค่าเริ่มต้น) แก้ชื่อรายห้องในพรีวิวได้ ชื่อที่ผิดกฎ (ZWJ, ธง, variation selector, อิโมจิกำหนดเอง, >100 ตัว) fallback เป็นชื่อเรียบโดยไม่ล้มทั้งงาน dry-run ฝั่งเซิร์ฟเวอร์แสดง Will create / Use existing / Similar / Duplicate / Needs permission พร้อมลิมิต (ห้อง 500, 50 ต่อหมวด, ยศ 250) ชื่อคล้ายหรือซ้ำต้องให้ผู้ใช้เลือก ต้องติ๊กยืนยันก่อนเขียน สร้างทีละรายการพร้อม X-Audit-Log-Reason, จัดการ 429, ทำต่อได้ด้วย run id โดยไม่สร้างซ้ำ, อ่านชื่อที่ Discord ส่งกลับมาแสดงในรายงาน, ไม่ลบหรือเปลี่ยนชื่อของเดิม, ยศใหม่ไม่มี Administrator และอยู่ใต้ยศ Prism migration ใหม่ `20261204000100_prism_server_setup_runs.sql` (RLS เปิด, revoke anon/authenticated) **ลง Supabase Production แล้ว** (ตรวจแล้วว่า anon/authenticated ไม่มีสิทธิ์อ่าน) และโค้ด deploy แล้ว ผลตรวจ: typecheck, lint, unit 138, integration 70 (+1 ทดสอบฐานข้อมูลจริงที่ข้ามเมื่อไม่มี `PRISM_TEST_DATABASE_URL`; รันกับ Postgres 16 ในเครื่องผ่าน 5/5), build, Worker 27 ผ่านบน Node 24 ตรวจหน้า 390px และ 1280px ไม่มีล้นแนวนอน ป้าย "Apply room templates" เป็น Requires setup จนกว่าจะทดสอบในกิลด์ทดสอบ [รายละเอียด](docs/HANDOFF.md#server-setup-wizard)

ขั้นถัดไปของส่วน A: (1) รันทั้ง 4 เทมเพลตในกิลด์ทดสอบบน Production ทั้ง Safe และ Extended (2) เปิดดูชื่อบน iOS, Android และเดสก์ท็อป บันทึกอักษรที่แสดงเป็นกล่อง แล้วตัดออกจาก `glyphs.json` (3) ยืนยันลิมิต Discord กับเอกสารทางการ (session ที่ทำงานนี้เข้า discord.com ไม่ได้) ส่วน B Wave 2 รอคำสั่ง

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

**3 ธันวาคม 2026 · Wave 0: เตรียมเชื่อม Member Worker** (PR #12 จาก branch `docs/wave0-member-worker-setup` ซึ่ง merge และลบแล้ว แก้เอกสารเท่านั้น ไม่มีโค้ดใหม่) ตรวจ `main` และ Production รุ่น `0396678` ตรงกัน Vercel Production ยังไม่มี `PRISM_MEMBER_EVENTS_TOKEN` (ตรวจชื่อคีย์เท่านั้น ไม่ได้อ่านค่า) ทำให้ relay ตอบ 503 และ Welcome/Goodbye/สถิติ join-leave ยังไม่ทำงาน เพิ่มรายการตั้งค่าสำหรับเจ้าของ วิธีรันบนโฮสต์ การตรวจผล และความหมายของ log ใน [คู่มือ Worker](apps/voice-worker/README.md#owner-setup-checklist) พบว่า `compose.yaml` และ `CMD` ของ Dockerfile เริ่มเฉพาะ Music Worker ต้อง override คำสั่งเป็น `node dist/src/member-events.js` และคำสั่ง `node --import tsx --test` ใช้กับ Worker ไม่ได้ในโคลนใหม่เพราะ Worker ไม่มี tsx ให้ใช้ `npm test` แทน ผลตรวจด้วย Node 24.23.0: เว็บ lint, typecheck, build, unit 58 และ integration 39 ผ่าน Worker typecheck, build และ unit 9 ผ่าน PR #1, #2, #4, #7, #8 ยัง mergeable=false และไม่แตะไฟล์ Worker หรือ Welcome งานถัดไปคือเจ้าของเปิด Server Members Intent ตั้ง token บน Vercel แล้ว redeploy เริ่ม Member Worker บนโฮสต์ และทดสอบ join, leave และ DM ในกิลด์ทดสอบ ดู [บันทึกส่งต่องาน](docs/HANDOFF.md#wave-0-member-worker)

**3 ธันวาคม 2026 · Overview บนมือถือแบบกะทัดรัด** (PR #11 merge แล้ว ขึ้น Production รุ่น `0396678` สถานะ Ready) ลดการเลื่อนบนจอต่ำกว่า 640px โดยไม่เปลี่ยนเดสก์ท็อปและ drawer เดิม Server status แสดง Gateway/API คู่กันและตัวเลขสองคอลัมน์ Needs attention ซ่อนคำอธิบายย่อยบนมือถือแต่คงชื่อรายการ สถานะ และลิงก์แก้ไข Quick Setup, Recent changes, Live alert deliveries, Membership activity และ Activity overview แสดงสรุปหนึ่งบรรทัดพร้อมปุ่ม Show/Hide หน้า Overview ที่ 390px สั้นลงจากประมาณ 3,800px เหลือ 1,940px Lint, typecheck, build, unit 58 และ integration 39 ผ่าน ตรวจ Chrome ที่ 320, 390 และ 1280px ไม่มีส่วนล้นหรือ console error งานถัดไปคือลองบนโทรศัพท์จริงหลังล็อกอิน

**3 ธันวาคม 2026 · Overview: Needs attention และสรุปสถานะ** (PR #10 merge แล้ว ขึ้น Production รุ่น `ab34554` สถานะ Ready ตรวจหน้า Dashboard แบบไม่ล็อกอินได้ 200 ยังไม่ได้ตรวจด้วยบัญชีแอดมินจริง) เพิ่มการ์ด Needs attention ที่รวม Gateway, Member Worker, AutoMod, ผู้ให้บริการ Live alerts และสิทธิ์ของ Prism พร้อมลิงก์ไปหน้าที่แก้ได้ เพิ่มผลตรวจยศและสิทธิ์ในหน้า Setup & permissions และแสดงจำนวนปัญหาบน Overview จากโมดูลเดียวกัน แยกกฎลำดับยศออกมาเป็น `lib/dashboard/role-hierarchy.ts` ให้ตัวแก้ Roles/Channels ใช้ร่วมกัน เพิ่ม Recent changes by admins จาก Activity log เดิม และผลส่งล่าสุดรายบัญชีจากคิว `prism_notifications` ตัวเลข Active alerts เปลี่ยนมานับจาก `prism_notifications` เพราะ view `social_alerts` เดิม เป็น view ของ `prism.social_alerts` ที่ตัวส่งไม่ได้อ่าน การ์ด Members คงตัวเลขประมาณจาก Discord และแสดง joins/leaves 7 วันเมื่อมี relay token ถ้าไม่มีจะบอกว่าต้องตั้งค่าอะไร หน้า Overview ใช้การ์ดนี้แทนรายการ Recent activity เดิม ส่วนหน้า Activity log ยังเหมือนเดิม ผลตรวจในเครื่องด้วย Node 24.23.0: lint, typecheck, build, unit 58 และ integration 39 ผ่าน ตรวจ Chrome ที่ 320, 390 และ 1280px ด้วย Discord จำลองและ PostgreSQL ในเครื่อง ไม่มีส่วนล้นแนวนอน drawer มือถือยังใช้ได้ ข้อมูลแยกตามกิลด์ถูกต้อง ยังไม่ได้ตรวจกับกิลด์จริงหรือบน Preview ที่ล็อกอินแล้ว งานถัดไปคือ review PR แล้วตรวจ Preview ด้วยบัญชีแอดมินจริง ดู [บันทึกส่งต่องาน](docs/HANDOFF.md#overview-needs-attention)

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
- ข้อมูลจริงใช้ตาราง `prism.*` ใน Supabase ของ Prism ระบุ `SUPABASE_DATABASE_URL` ของโครงการนั้น และอนุมัติกิลด์ที่จะเผยแพร่ใน `PRISM_PUBLIC_LEADERBOARD_GUILDS`
- ตั้ง `PRISM_SUPPORT_DISCORD_URL` เป็นลิงก์เชิญ Discord ซัพพอร์ตจริงเพื่อแสดงในเมนู FAQ หน้าแพ็กเกจ และช่องทางติดต่อ จากนั้น deploy ใหม่
- ตั้ง `PRISM_TOP_GG_URL` เป็น URL รายการจริงของ Prism บน Top.gg เช่นรูปแบบ `https://top.gg/bot/<application-id>/vote` โดย ID ต้องตรงกับ `DISCORD_APPLICATION_ID`

ใช้ `apps/web` เป็น Root Directory เมื่อเชื่อมรีโปกับ Vercel

## ตัวแก้ Embed หลังล็อกอิน Discord

เข้าสู่ระบบด้วยบัญชี Discord ของคุณ เลือกเซิร์ฟเวอร์ที่จัดการได้ แล้วเปิดเมนู **ตัวแก้ Embed** เพื่อเลือกห้อง เขียนประกาศ ดูพรีวิว บันทึกแบบร่าง และส่งเข้า Discord

- ใช้ Discord OAuth2 ของ Prism โดยลงทะเบียน `https://prism-bot-community.vercel.app/api/auth/callback` เป็น Redirect URL สำหรับ Production
- บน Supabase โครงการของ Prism ให้รัน [migration สำหรับ Embed](supabase/migrations/20261202000200_prism_embeds.sql) แล้วตั้ง `SUPABASE_DATABASE_URL` ฝั่งเซิร์ฟเวอร์ ตัวแก้ Embed ใช้ schema ส่วนตัวของตัวเองและเปิดได้โดยยังไม่มีข้อมูลใน `prism.*`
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
5. การลองส่งซ้ำและการเช็ก YouTube ทำงานทุก tick ของ `/api/webhooks/community-tick`: `pg_cron` ในฐานข้อมูลเรียกทุกนาที (ตั้งเองตอน build ลง migration ไม่ต้องตั้ง secret) Member Worker เรียกทุกประมาณ 1 นาทีถ้ารันอยู่ และ GitHub Action [community-tick](.github/workflows/community-tick.yml) เป็นตัวสำรองสุดท้าย (GitHub มักเริ่มช้าหลายชั่วโมง) ถ้าใช้ scheduler อื่น ให้ตั้ง `CRON_SECRET` (อย่างน้อย 32 ตัวอักษร) แล้วเรียก `POST /api/webhooks/community-tick` พร้อม `Authorization: Bearer <CRON_SECRET>`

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

ไฟล์ migration ของ Embed และการแจ้งเตือน Twitch อยู่ใน `supabase/migrations` ส่วนตารางหลัก `prism.*` สำหรับสถิติและกระดานอันดับสร้างไว้นอกรีโปนี้ (view ชื่อเดิม เดิมถูกลบแล้ว)
