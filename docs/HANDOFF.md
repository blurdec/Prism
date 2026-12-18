# Prism project handoff

อัปเดตเริ่มต้น 3 ธันวาคม 2026 · [เว็บ Production](https://prism-bot-community.vercel.app) · [GitHub](https://github.com/blurdec/Prism)

เริ่มจาก [สถานะงานใน README](../README.md#สถานะงานและงานค้าง) ก่อนรับงานต่อ แล้วตรวจหลักฐานล่าสุดของส่วนที่จะเปลี่ยน ใช้ [README](../README.md) สำหรับการตั้งค่า และ [Production Audit](PRODUCTION-AUDIT.md) สำหรับประวัติการตรวจรุ่นก่อน

## 18 ธันวาคม 2026 · YouTube playback, แผงห้องเพลง, Overview

- Lavalink `application.yml`: clients `MUSIC, TVHTML5_SIMPLY, WEB, MWEB, ANDROID_VR, WEBEMBEDDED` (ลำดับตาม README ของ youtube-source; MUSIC ค้นอย่างเดียว) · `remoteCipher.url` = `${YOUTUBE_CIPHER_URL:https://cipher.kikkia.dev/}` · `oauth.enabled`/`oauth.tv.refreshToken` จาก env, log `YoutubeOauth2Handler` ระดับ INFO เพื่อเห็นรหัสเข้าสู่ระบบ
- `roomPanel` (worker `src/music-embed.ts`): ตอนเล่นแสดงปกเพลงแทนแบนเนอร์ + หัวข้อ `## ชื่อเพลง` + คิว 5 เพลง; `refreshSetupPanel` เรียกจาก `playNext`/`disconnect` อยู่แล้ว
- Overview: `OverviewSnapshot` แทน `LiveOverview` ในมุมมอง overview (analytics ยังใช้ `LiveOverview`) · ข้อมูลจาก `getLiveOverview` (+ `online`, `boosts`), `getReadiness`, `readOverviewTodo`

## 14 ธันวาคม 2026 · ตรวจทุกฟีเจอร์ และแบนคนที่ออกไปแล้ว

| งาน | สิ่งที่ตรวจและข้อจำกัด |
| --- | --- |
| `/ban` คนที่ออกแล้ว | `applyResourceChange`: ตรวจ owner/บอท/ตัวผู้สั่งก่อนอ่านสมาชิก · อ่านสมาชิกไม่ได้ (403/404 → null) แล้ว action เป็น `ban` → `PUT /bans/:id` ทันที (ไม่มียศให้เทียบ) · `kick`/`timeout` → 404 `That member is not in this server.` (มีคำแปลไทยใน `mod-commands.ts` อยู่แล้ว) |
| migrate.ts กับฐานข้อมูลเปล่า | หยุดที่ `20261210000300_prism_rss_alerts.sql` (`schema "prism_notifications" does not exist`) เพราะไฟล์ถึง `baselineFile` ถูกนับว่าลงแล้ว ตั้งใจไว้สำหรับ Production ฐานข้อมูลทดสอบให้ใช้ fixture + `psql --single-transaction` ทีละไฟล์ |
| เดินแดชบอร์ดใน browser | iframe ใช้ไม่ได้ (`frame-ancestors 'none'`) จึงเปิดทีละหน้าใน browser ของแอป ใส่ cookie `prism-session` จาก `session-cookie.ts` (origin ต้องเป็น `localhost:3000` ตาม `DISCORD_REDIRECT_URI`) · console error ที่เห็นทุกหน้ามีแค่ `/_vercel/insights` (มีเฉพาะบน Vercel) และ prefetch ของลิงก์ `/invite` ที่ redirect ไป discord.com (CORS, คลิกจริงยังไปได้) |
| เทียบคำสั่งที่ลงทะเบียน | อ่านจากใน container `music` (role `prism_music_worker` อ่าน `prism.guilds` ได้) + `GET /applications/:id/(guilds/:id/)commands` แล้วเทียบกับ `desiredGuildCommands`/`globalCommands` ด้วย `commandShape` · เซิร์ฟเวอร์ที่ไม่มีแถวใน `prism.guilds` ไม่เคยถูก sync จึงค้างคำสั่งรุ่นเก่า |
| เพลงจริง | `resolveTrack` ใน container กับ Lavalink จริง: ชื่อเพลงไทย/อังกฤษ, ลิงก์ YouTube/youtu.be/SoundCloud/Spotify ได้เพลงทั้งหมด · Lavalink ในเครื่องไม่มี Spotify source (`SPOTIFY_ENABLED` ไม่ได้ตั้ง) จึงใช้ fallback อ่านชื่อเพลงจากหน้า Spotify |

## 14 ธันวาคม 2026 · สุขภาพคิว /music ในรายงาน Worker

| งาน | สิ่งที่ตรวจและข้อจำกัด |
| --- | --- |
| อาการ | Worker ออนไลน์และ Lavalink พร้อม แต่ทุก claim ของ `prism.music_commands` ได้ `28P01` เพราะรหัสใน `PRISM_MUSIC_DATABASE_URL` ผิด แดชบอร์ดรอ 15 วินาทีแล้วบอกว่า Worker ออฟไลน์ ซึ่งไม่ตรงสาเหตุ |
| ทดสอบไปกลับโดยไม่ใช้แดชบอร์ด | รันสคริปต์ใน container `music` (`node --input-type=module -` อ่านจาก stdin) ใส่แถว `command='queue', origin='dashboard'` ด้วย user id ของบอท แล้วดู `state` เป็น `running` → `done` ภายใน 15 วินาที ไม่เล่นเสียงและไม่โพสต์ใน Discord · แถวที่ไม่มีใครรับให้ตั้ง `expired` แบบเดียวกับเว็บ |
| รายงาน | `music.queue = { state: 'ok' | 'failing', code? }` · code ต้องตรง `^[A-Za-z0-9_]{2,32}$` ไม่ส่งข้อความ error (อาจมี connection string) · `/api/status` ตัด code ออก แดชบอร์ดที่ login แล้วเห็น code ผ่าน readiness |
| ข้อจำกัด | Worker รุ่นเก่าไม่ส่ง `queue` จึงไม่มีเช็กนี้ (ไม่ fail) · claim ไม่ทำงานถ้า Worker ไม่มีเซิร์ฟเวอร์เลย จึงรายงาน `ok` |
| ตรวจ log | `docker compose logs --since` คืนค่าว่างบนเครื่องนี้ทั้งแบบเวลาเต็มและ `10m` (นาฬิกา Mac กับ Docker ตรงกัน) ใช้ `--tail=N` แทน |
| login ของ Worker | `prism_music_worker` ไม่มีรหัสใน repo ตั้งครั้งเดียวผ่าน SQL Editor (`music-database-login.sh`) · ผ่าน pooler ใช้ user `prism_music_worker.<project ref>` · ใช้งานจริงบน Production แล้ว (14 ธ.ค. 07:33 UTC): login ผ่าน Supavisor พอร์ต 6543 และ `/api/status` → `music.queue.state: ok` · ก่อนรัน `alter role … login` Supavisor ตอบ `XX000 (EAUTHQUERY) user not found` เหมือน role ที่ไม่มีอยู่ · ถ้ารีเซ็ตรหัส `postgres` เว็บไม่กระทบ Worker อีกต่อไป |
| ทดสอบไปกลับหลังมี login ของตัวเอง | สคริปต์ทดสอบเดิมใช้ `PRISM_MUSIC_DATABASE_URL` ของ Worker ซึ่งตอนนี้ insert ไม่ได้ (42501 ตามที่ตั้งใจ) ต้องใส่แถวทดสอบด้วย role ของเว็บ (SQL Editor) หรือใช้คำสั่งจริงจาก Discord/แดชบอร์ด · ยังไม่ได้ทำบน Production |

## 14 ธันวาคม 2026 · บอทออฟไลน์หลัง clone ใหม่ และ setup.sh ที่ถามซ้ำ

| งาน | สิ่งที่ตรวจและข้อจำกัด |
| --- | --- |
| สาเหตุ | `/api/status` → `shards.mode: stale` รายงานล่าสุด 03:34 UTC · Docker Desktop ไม่ได้รัน และหลังเปิดไม่มี container, image หรือ volume `lavalink-plugins` ของ Prism · โฟลเดอร์ถูก clone ใหม่ 13:24 จึงไม่มี `.env` ของ Worker (ไม่อยู่ใน git) · `AutoStart: false` ใน settings ของ Docker Desktop: เจ้าของเลือกให้ปิดไว้ อย่าเปิดเอง |
| token | เจ้าของรัน `setup.sh` แล้วใส่ token เดิมจาก Vercel ทับ token ใหม่ใน `.env` จึงไม่ต้องแก้ Vercel หรือ redeploy · ตรวจแค่ความยาว (64 ตัวทั้งคู่) ไม่ได้ดูค่า |
| Mac ค้าง | 13:52–13:56 (เวลาไทย) หลัง Worker ขึ้นครั้งแรก ไม่มี panic report/คำเตือนหน่วยความจำ · `QUERY_TIMEOUT` ของคิว `/music`, giveaway check ไม่ถึง และ shard health ส่งไม่ได้ อยู่ในช่วงนี้เท่านั้น · หลังรีสตาร์ตจำกัด Docker Desktop เป็น 4 CPU / 4 GB (เดิมทุกคอร์ + 8 GB) Worker ทั้งหมดใช้ ~555 MB และไม่มีข้อผิดพลาด 3 นาทีแรก |
| `setup.sh` | ทุกคำถามวนถามซ้ำเมื่อคำตอบผิด ไม่ echo ค่าลับ · token ต้องเป็น 3 ส่วนคั่นด้วยจุด · connection string: ว่าง, `https://`, มี `[YOUR-PASSWORD]`, ไม่มี user/password หรือไม่ขึ้นต้น `postgres(ql)://` ได้ข้อความเฉพาะ · Lavalink node ของตัวเองถูกเรียก `/v4/info` (200 ผ่าน, 401/403 รหัสผิด, 000 ต่อไม่ได้) แล้วถาม "Use it anyway?" · ใช้ได้กับ bash 3.2 ของ macOS |
| แดชบอร์ด | `lib/dashboard/readiness.ts`: `WORKER_START`/`WORKER_SETUP`/`WORKER_TOKEN` ใช้ทั้ง Member และ Music Worker · `connecting` บอกให้อ่าน log ของ lavalink/music ตรวจ Tailscale หรือสลับไป Lavalink ใน compose · เทสต์ "an offline Worker says how to start it…" |
| Lavalink ของเจ้าของ | node บน Tailscale (เครื่อง Linux ที่แชร์มาจากบัญชีอื่น) ตอบ `tailscale ping` แต่พอร์ต 2333 ตอบ connection refused ต้องเปิด Lavalink บนเครื่องนั้นก่อนจะกลับไปใช้ (คืนค่า `LAVALINK_URL`/`LAVALINK_PASSWORD` จาก `.env.before-local-lavalink` และลบ `COMPOSE_PROFILES=lavalink`) |

## 14 ธันวาคม 2026 · เปิดใช้งานโมดูลในเซิร์ฟเวอร์ทดสอบ

- เปิดสี่โมดูลจากเว็บ Production โดยคงเซิร์ฟเวอร์อื่นไว้ เปิดทิกเก็ตด้วยคำสั่งเท่านั้นตามเจ้าของกำหนด ไม่เผยแพร่แผงและไม่เปิดการลงโทษอัตโนมัติ ลำดับบทบาทเป็นงานที่เจ้าของเลือกทำเอง
- Discord ปฏิเสธ 4 จาก 9 รายการตอนเปิดคำสั่งดูแลครั้งแรก การบันทึกโมดูลถัดไปซิงก์ครบก่อนลงโค้ดใหม่ ตรวจ 12 global และ 29 guild commands แล้ว ป้องกันการส่งพร้อมกันมากเกินไปด้วยชุดละ 4 และ retry สำหรับ 429 ระยะสั้นหรือข้อผิดพลาดชั่วคราว ไม่ทราบ HTTP status เดิม
- ปรับเฉพาะ Supabase pooler พอร์ตมาตรฐานให้ใช้ 6543 ทิ้ง pool เดิมหลังไม่มีงาน 15 วินาที และบันทึกเมื่อ polling กลับมาทำงาน ไม่เล่นคำสั่งเดิมซ้ำ ผ่าน unit 308, integration 178, Worker 71, lint, typecheck, build และ Docker
- ทดสอบจริงบนเว็บและ Discord ก่อน deploy เว็บรุ่นนี้ ได้รายการเคสว่าง ยอดคำเชิญศูนย์ เปิด รับ และปิดทิกเก็ตส่วนตัวสำเร็จ พบในประวัติพร้อมปุ่ม transcript หลังอัปเดต Worker ตรวจคิวว่างจากเว็บสำเร็จ
- ค้างตรวจหลังเครื่องหลับจริง การเล่นเสียงจริง เปิดห้องผ่าน lobby ที่เพิ่งตั้ง และสิทธิ์หลายบัญชี ไม่ถือว่าการลงทะเบียนยืนยันทุกคำสั่ง

## 13 ธันวาคม 2026 · Worker recovery and dashboard

| งาน | สิ่งที่ตรวจและข้อจำกัด |
| --- | --- |
| Music | หมุน pool ครั้งเดียวต่อชุดที่หลุด ต่อใหม่ในการ poll ถัดไป ลองซ้ำเฉพาะอ่าน playlist และบันทึกผลแบบมีเงื่อนไข ไม่สั่งเล่นซ้ำ คำสั่งที่ขาดการยืนยันขณะหลุดอาจหมดเวลา |
| Members | ไม่มี connection ไป Postgres บน Mac ตัวส่งลองใหม่หนึ่งครั้งด้วย event เดิมเมื่อเครือข่ายหลุดหรือ 502/503 เว็บสร้าง pool ใหม่เมื่ออ่านกฎแล้วพบ connection หลุด ไม่รัน handler ทั้งชุดซ้ำ |
| Live alerts | POST ต้องมี channelId ตรงกับกฎใน DB ตรวจสิทธิ์ ติด [TEST] ใช้ nonce ต่อบัญชีและห้องต่อนาที และบันทึกผลตอบรับ Discord ลง Activity โดยไม่เก็บข้อความ |
| Music player | เพิ่ม volume ในคิว dashboard เดิม ดึงสิทธิ์ Manage Server ใหม่ และจำกัดขนาด JSON ก่อนส่งกลับ |
| Activity | ใช้ cursor เวลาและ ID ไปกลับครั้งละ 25 รายการ แยกเซิร์ฟเวอร์และคงตัวกรอง มีหมวดทดสอบแจ้งเตือน |
| Channels | แก้ 8 สิทธิ์รายบทบาทในห้องข้อความ ประกาศ และเสียง ตรวจยศและสิทธิ์สดของผู้ใช้และบอต ปฏิเสธเมื่อค่าเดิมเปลี่ยน รักษาสิทธิ์อื่น ไม่แก้รายสมาชิกหรือหมวดห้อง |

ผ่าน lint, typecheck, build, unit 308, integration 177, Worker 69 รวมตัด backend ของ Postgres ในเครื่องระหว่าง query และต่อใหม่ใน process เดิม ตรวจหน้าจอ EN 1440 และ TH 390 ทั้งห้าหน้า รวม Setup กดเปลี่ยนสิทธิ์ ส่งทดสอบบัญชีที่สอง และกลับหน้ากิจกรรมกับ Discord จำลอง ตรวจ Gateway หลังอัปเดต Docker สองตัวบน Mac แล้ว ไม่มี migration ใหม่

Claude Sheet 52 รายการ ตอนตรวจไม่ผ่าน 0 ยังไม่ทดสอบ 28 ผ่านในระบบจำลอง 23 ผ่านจริง 1 ไม่เปลี่ยนสถานะในชีต ตรวจต่อในเซิร์ฟเวอร์ทดสอบหลังพักเครื่องจริง รวมเสียงเพลง ระดับเสียง การแจ้งเตือน และสิทธิ์ห้อง ก่อนลงผลจริง

## 12 ธันวาคม 2026 · งานตามเวลาจาก pg_cron

| เรื่อง | ก่อน | หลัง | ไฟล์ |
| --- | --- | --- | --- |
| ตัวเรียก community-tick | GitHub Action (ช้า 9–15 ชม.) หรือ Member Worker บน Mac | `pg_cron` job `prism-community-tick` ทุกนาที เรียกด้วย `pg_net` และ secret ที่สร้างในฐานข้อมูล · ตัวเดิมยังใช้ได้ | `supabase/migrations/20261212000100_prism_database_scheduler.sql`, `lib/community/database-scheduler.ts`, `app/api/webhooks/community-tick/route.ts` |
| Readiness งานตามเวลา | เขียว "every 5 minutes" เสมอ | เขียวเมื่อ pg_cron เรียกใน 3 นาที หรือ Worker online · ไม่งั้นเหลือง พร้อมวิธีแก้ | `lib/dashboard/readiness.ts`, `lib/dashboard/readiness-server.ts` |

- ปิดชั่วคราว: `select cron.unschedule('prism-community-tick')` (migration ใหม่ตั้งกลับ หรือ `cron.schedule` ด้วยคำสั่งเดิมในไฟล์ migration)
- เปลี่ยน secret: `update prism_status.scheduler set secret = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')` มีผลทันทีทั้งสองฝั่ง
- เทสต์: `tests/readiness.test.ts` (ข้อ timed jobs), `tests/database-scheduler.integration.ts`

## 12 ธันวาคม 2026 · Lavalink: สิทธิ์โฟลเดอร์ปลั๊กอิน, Spotify ของตัวทดสอบแยก, SoundCloud ผ่าน Soundy

- `lavalink-plugins-folder` ในทั้ง `compose.yaml` และ `lavalink/compose.yaml` รัน `lavalink/plugins-folder.sh` (root, mount อ่านอย่างเดียว) ก่อน `lavalink` (`service_completed_successfully`) สคริปต์ออกด้วย 0 เสมอเมื่อดาวน์โหลดหรือตรวจ hash ไม่ผ่าน เพื่อไม่ให้ Lavalink ล่มทั้งตัว
- Soundy ใส่ใน `lavalink.plugins` ไม่ได้ (ไม่มีบน Maven repository ที่ Lavalink ดาวน์โหลดได้) จึงวาง jar ใน volume `plugins` เอง Lavalink โหลด jar ทุกไฟล์ในโฟลเดอร์และไม่ลบ jar ที่ไม่ได้ประกาศไว้ ใช้ชื่อแหล่ง `soundcloud` เดิม รายงาน source health ของ worker จึงไม่ต้องแก้
- อัปเดต Soundy: แก้ `SOUNDY_VERSION` และ `SOUNDY_SHA256` พร้อมกัน ตรวจ jar ใหม่ก่อน (โดเมนที่ติดต่อและ API ที่ใช้) แล้ว `docker compose up -d --force-recreate lavalink-plugins-folder lavalink`
- `lavalink/compose.yaml` ส่ง `PLUGINS_LAVASRC_SOURCES_SPOTIFY` แบบเดียวกับตัวหลัก คีย์อยู่ใน `lavalink/.env` (git ไม่ติดตาม)

<a id="discord-workflows-2026-12-11"></a>

## 11 ธันวาคม 2026 · คำสั่งพื้นฐาน, คำสั่งอัปเดตเอง, Spotify fallback

- `lib/discord/utility-commands.ts`: `utilityReply()` ตอบ `/avatar` `/userinfo` `/poll` `/roll` `/choose` จาก interaction ทันที (type 4) ใน `lib/discord/handler.ts`; `/serverinfo` เป็น publicDeferred ใน route และอ่าน `GET /guilds/{id}?with_counts=true`
- `keepCommandsCurrent()` ใน `lib/discord/help-server.ts` ถูก schedule หลังทุก slash command ในเซิร์ฟเวอร์ (throttle 10 นาทีต่อเซิร์ฟเวอร์ต่อ instance): ซ่อม global commands และเพิ่ม/แก้คำสั่งของเซิร์ฟเวอร์ตาม `desiredGuildCommands()` โดยไม่ลบ
- worker `resolveTrack()`: ถ้าลิงก์ Spotify/Apple Music โหลดไม่ได้ ใช้ `pageSearchText()` อ่าน `<title>`/`og:*` ของหน้าเว็บ แล้วค้น `ytsearch:` และ `scsearch:` ต่อ
- เทสต์: `tests/utility-commands.test.ts`, `tests/help.test.ts` (handler + keepCommands), worker `tests/music.test.ts`

## 11 ธันวาคม 2026 · migration ใช้ transaction mode, ย่อลิงก์เพลง

- `scripts/migrate.ts` ใช้ `runtimeDatabaseUrl()` แล้ว (build `7e36746` ล้มด้วย EMAXCONNSESSION)
- `shortMusicLink()` อยู่ทั้งเว็บและ worker (เขียนแยกเพราะอยู่คนละแพ็กเกจ) เทสต์: เว็บ `tests/music.test.ts` และ worker `tests/music.test.ts`

## 11 ธันวาคม 2026 · ฐานข้อมูล: transaction mode สำหรับเว็บ

- สาเหตุที่เพลงล้มจริงคือ Supavisor `EMAXCONNSESSION` (โหมด session รับรวม 15 ไคลเอนต์) เว็บจึงเชื่อมผ่าน `runtimeDatabaseUrl()` ซึ่งเปลี่ยน `*.pooler.supabase.com:5432` เป็น `:6543` ส่วน `scripts/migrate.ts` และ worker (process เดียว ใช้ 2 การเชื่อมต่อ) ยังใช้โหมด session
- เทสต์: `tests/database-tls.test.ts`

## 11 ธันวาคม 2026 · เพลง: ลองเชื่อมฐานข้อมูลซ้ำ

- ฟังก์ชัน Vercel ที่เพิ่งตื่นเชื่อม Supabase ครั้งแรกล้มได้ (`/api/status` เห็น down แล้ว up ในครั้งถัดไป) `handleMusic` และ `runMusicRequest` จึงลองซ้ำ 1 ครั้ง (`retryOnce`) และ log รหัส error ถ้าล้มสองครั้ง เวลารอการอ่านและการ insert เป็น 5 วินาที คำสั่งเพลง defer อยู่แล้ว (`maxDuration` 60) เวลาเหลือพอ
- เทสต์: `tests/music.integration.ts` เพิ่มกรณีล้มครั้งแรกแล้วผ่าน

## 11 ธันวาคม 2026 · Spotify จาก `.env`

- `compose.yaml` → Lavalink: `PLUGINS_LAVASRC_SOURCES_SPOTIFY=${SPOTIFY_ENABLED:-false}` (Spring relaxed binding ทับ `plugins.lavasrc.sources.spotify` ใน `application.yml`) ตรวจด้วย `docker compose config` เท่านั้น
- Worker เจ้าของ: local commit `eb39a6b` ไม่อยู่บน GitHub ทำให้ pull หยุด ต้อง reset เป็น `origin/main`

## 11 ธันวาคม 2026 · ขัดเกลา UI แดชบอร์ด

- Hover เฉพาะอุปกรณ์ที่ชี้ได้: ทุกกฎ `:hover` ใน `fui.css`/`globals.css` อยู่ใน `@media (hover:hover)` (dashboard.module.css ทำไว้แล้ว)
- `overscroll-behavior: contain`: `member-picker` listbox, `.command-dialog`, `.pp-sheet`
- Image outline `oklch(1 0 0 / .1)` inset 1px: levels/partners/embed/greeting previews, `.pp-guild img`
- รายการเลื่อนในแผง (role picker, wizard, transcript) ไม่ใช่ overlay จึงไม่ใส่ overscroll; มุมโค้งซ้อนของ role list (15px/p-2/6px) ถูกต้องอยู่แล้ว

## 11 ธันวาคม 2026 · คำสั่ง Discord และขั้นตอนสำหรับทีมงานกับสมาชิก

| ระบบ | ใช้ทดสอบและตั้งค่า |
| --- | --- |
| Moderation | เปิด Moderation slash commands ใน Cases ใช้ `/case view id:42`, `/case list`, `/untimeout member:@Ari reason:…` และ `/unban user:… reason:…` อ่านเลขเคสเดิม บันทึกผู้ดำเนินการและเหตุผล ตรวจสิทธิ์และลำดับยศในกรณีที่ Discord มีสมาชิกให้ตรวจ |
| Tickets | ใช้ `/ticket add user:@Ari` และ `/ticket remove user:@Ari` โดยทีมงานในห้องทิกเก็ต และ `/ticket transcript id:42` กับเคสที่ปิดและมีบันทึก ลิงก์ผูกกับบัญชี Discord เดิม หมดอายุใน 60 วินาที และตรวจสิทธิ์ที่ยังมีในตอนเปิด |
| Chambers | ใช้ `/voice claim` เมื่ออยู่ในห้องและเจ้าของออกแล้ว ใช้ `/voice transfer member:@Ari`, `/voice hide`, `/voice show` โดยเจ้าของ ปุ่มและคำสั่งใช้สถานะห้องเดียวกัน การเปลี่ยนเจ้าของพร้อมกันถูกจัดลำดับต่อห้อง |
| Giveaways | ใช้ `/giveaway end id:42` หรือ `/giveaway reroll id:42` ด้วย Manage Server ใช้หมายเลขจากแดชบอร์ด รอบปิดซ้ำไม่ประกาศผลอีก และถ้าสุ่มใหม่โดยไม่มีผู้เข้าร่วมที่เลือกได้จะเก็บผู้ชนะเดิม |
| Invites | เปิดในหน้า Invites แล้วใช้ `/invites` และ `/invite leaderboard` จากรายงานเดียวกับแดชบอร์ด จับคู่จากการเพิ่มของตัวนับ Discord และนับเฉพาะรายการที่จับคู่ได้ย้อนหลัง 30 วัน |

- `/help` และ `/commands` ใช้คำอธิบาย ตัวอย่าง สิทธิ์ และลิงก์ตั้งค่าชุดเดียวกัน มี Tickets, Moderation, Voice, Events และ Invites การเรียก `/help` หลัง deploy ซิงก์คำสั่งใหม่ที่เปิดใช้ในเซิร์ฟเวอร์โดยไม่ลบคำสั่งอื่น และปรับ global registry หากยังเป็นชุดเก่า ผู้จัดการยังกดบันทึกจากหน้าโมดูลเพื่อซิงก์ได้
- ใช้ Stain อ้างอิงลำดับแผง → หัวข้อ → ฟอร์มก่อนสร้างห้อง → รับเรื่อง → ปิด/เปิดใหม่ → transcript และแนวทางตั้งห้อง Lobby กับ Category ของ VoiceMaster ส่วน Blockd แยก Settings/Panels/History/Analytics ให้สร้างและเผยแพร่แผงเป็นลำดับ หน้า Giveaways ชี้ให้ทำรายการใน Discord และ Invites แสดงอันดับกับประวัติเข้าร่วม Prism สร้างกิฟอะเวย์ที่แดชบอร์ดและใช้วิธีนับแบบจับคู่ 30 วันตามรายงานเดิม [Stain Tickets](https://docs.stain.app/tickets/overview) · [Blockd Dashboard](https://blockd.online/dashboard/948612446829027389)
- ผลประเมิน Ticket Panels เดิม Prism มีปุ่มถามทีมงานและเมนูสินค้าเสริมในแผง ใช้หมวดห้องและยศทีมงานร่วมกัน ส่วนฟอร์มข้อเสนอแนะรับคำตอบลงห้องตรวจและไม่เปิดทิกเก็ต ถ้าต้องการฟอร์มรายหัวข้อ ควรให้หัวข้อเก็บหมวดห้อง ยศทีมงาน และชุดคำถามของตัวเอง ตรวจตัวเลือกตอนส่งฟอร์มซ้ำอีกครั้ง และเก็บปุ่ม/เมนูเดิมให้ใช้ได้ในช่วงเปลี่ยนผ่าน
- การตรวจในเครื่องครอบคลุมผู้มีสิทธิ์/ไม่มีสิทธิ์ อ่านข้ามเซิร์ฟเวอร์ ลิงก์ที่ส่งต่อและสิทธิ์ที่ถูกถอน การรับห้องพร้อมกัน การปิดกิฟอะเวย์ซ้ำ และผลคำเชิญตรงกับแดชบอร์ด Node 24 ผ่าน lint, typecheck, build, unit 295/295 และ integration 174/174 เปิด `/commands` และแดชบอร์ดที่เกี่ยวข้อง 8 มุมมองใน Chromium ที่ 1,440 และ 390 px ทั้งอังกฤษและไทย

### ผล Discord จริงในเซิร์ฟเวอร์ backup

- `/help` ซิงก์และแสดงคำสั่งใหม่ใน Discord หลัง Production พร้อม `/case list` ตอบประวัติว่างแบบส่วนตัว และ `/case view` ตอบว่าไม่มีหมายเลขที่ระบุ
- `/ticket open` สร้างทิกเก็ตทดสอบส่วนตัว `/ticket close` ปิดและเก็บบันทึก และ `/ticket transcript` ออกลิงก์ที่เปิดบันทึกได้ด้วยบัญชี Discord ผู้ขอ คืนสถานะตั้งค่า Tickets เดิมหลังทดสอบ
- เปิด Invite Tracking ชั่วคราว `/invites` ตอบ 0 และ `/invite leaderboard` แสดงอันดับว่าง ตรงกับรายงาน Dashboard ช่วง 30 วัน ปิดการติดตามกลับตามเดิม
- สร้างกิฟอะเวย์ไม่มีรางวัลในห้องทิกเก็ตทดสอบที่ปิด `/giveaway end` ประกาศผลหนึ่งครั้ง เมื่อกดจบซ้ำได้รับข้อความปฏิเสธ และ `/giveaway reroll` แจ้งว่าไม่มีคนให้สุ่มแทน
- Chambers เปิด Lobby ชั่วคราว เข้าครั้งแรกยังไม่เปิดห้อง ได้ผลเมื่อทดสอบซ้ำหลังช่วงแคชกฎของ Worker (กำหนด 5 นาที) Prism สร้างและย้ายเจ้าของเข้า Chamber แล้ว `/voice hide` และ `/voice show` ตอบสำเร็จ `/voice claim` ปฏิเสธเมื่อยังไม่ได้เข้าห้องและแจ้งว่าเป็นเจ้าของอยู่แล้วเมื่ออยู่ในห้องของตัวเอง หลังออกห้อง Dashboard ยืนยันว่าห้องถูกลบ คืน Lobby และสถานะ Chambers เดิม
- บัญชีที่ใช้จริงเป็นบัญชีผู้จัดการเพียงบัญชีเดียว การยกเลิกการลงโทษ การเพิ่มและถอนสิทธิ์ทิกเก็ตด้วยสมาชิกคนละบัญชี การเปิดลิงก์จากบัญชีอื่น และการโอนหรือแย่งรับห้องพร้อมกันยืนยันด้วยชุดจำลอง การสุ่มผู้ชนะรอบใหม่ที่มีผู้สมัครทดสอบมากกว่าหนึ่งคนก็ยังต้องใช้บัญชีเพิ่ม คืนค่าทดสอบของ Cases, Tickets, Chambers และ Invites แล้ว เก็บห้องทิกเก็ตส่วนตัวที่ปิดและกิฟอะเวย์ไม่มีรางวัลไว้เป็นหลักฐานทดสอบ

<a id="dashboard-variables-2026-12-11"></a>

## 11 ธันวาคม 2026 · ตรวจความพร้อมเปิดสาธารณะ

- เครื่องมือ: `apps/web/scripts/local/` (fake Discord, walk-dashboard, exercise-dashboard) กับฐานข้อมูลที่ apply fixture และทุก migration
- แก้ CSS รั่วของ FAQ หน้าแรก (ตอนนี้ใช้ `details.qa`), ข้อความ error เฉพาะจุดของทิกเก็ตและสเปกตรัม, ป้าย optional ซ้ำ
- สิ่งที่เจ้าของต้องทำก่อนเปิดให้คนอื่นใช้อยู่ใน README รายการเดียวกัน

## 11 ธันวาคม 2026 · ต่อยอดตามรายงาน (9 ข้อ)

| ส่วน | ไฟล์หลัก | หมายเหตุ |
| --- | --- | --- |
| สุขภาพแหล่งเพลง | `apps/voice-worker/src/source-health.ts`, `lib/status/shards.ts`, `lib/dashboard/readiness.ts` | Worker รุ่นเก่าไม่ส่ง `sources` จึงไม่มีเช็คนี้ |
| จำนวนสมาชิกและ intent | `shard-status.ts` (`reach`), `docs/discord-intents.md` | `/api/status` ตัด `reach` ออกจากหน้าสาธารณะ |
| PromptPay | `lib/premium/promptpay.ts`, `lib/premium/orders.ts`, `app/api/admin/payments`, `/plans/review` | ปิดเมื่อไม่มี `PRISM_PROMPTPAY_ID`; สลิปลบหลังตรวจ |
| คำขอผิดพลาด | `lib/discord/invalid-guard.ts` | งบ 2,000 ต่อ 10 นาที ต่อ instance |
| ที่มาเซิร์ฟเวอร์และโหวต | `lib/growth/*`, `app/api/webhooks/topgg` | cookie `prism-invite-ref` ใช้ครั้งเดียว |
| สถานะห้องเสียง | `apps/voice-worker/src/index.ts` (`setVoiceStatus`) | 403/404 ข้ามเซิร์ฟเวอร์นั้น 1 ชั่วโมง |
| TTS Cloud | `apps/voice-worker/src/tts-cloud.ts` | คลิปอยู่ในหน่วยความจำ 1 นาที เสิร์ฟพอร์ต 8090 ใน compose (`PRISM_TTS_URL`) |

การตรวจ: lint, typecheck, unit 288, integration 158, build, worker 62 ผ่าน และทดสอบ Lavalink 4.2.2 จริงในเครื่อง (รายละเอียดใน README) ยังไม่ได้ทดสอบกับ Discord จริง

## 11 ธันวาคม 2026 · อ่านแดชบอร์ดจากมุมคนใช้ครั้งแรกและแทรกตัวแปร

- อัปเดตจาก main ที่เพิ่ม Announcements, RSS, ขอบคุณบูสต์, วันเกิด, ข้อความเลเวลอัป, พาร์ทเนอร์ และชื่อเล่นเมื่อเข้าร่วม แล้วตรวจหัวเรื่อง ป้ายช่องกรอก จุดเริ่มต้นและข้อความแจ้งปัญหาครบ 61 มุมมอง ปรับคำอธิบายใน Overview, สิทธิ์, แจ้งเตือน, กฎข้อความ, เพลงและฟอร์มให้ระบุว่ามีผลกับผู้ใช้อย่างไรและทำอะไรต่อได้
- ประกาศเรียงส่วนเขียน → พรีวิว → ห้องปลายทางและการบันทึก/ส่ง เก็บรูปและผู้โพสต์แบบ webhook ที่มีอยู่แล้ว ส่วน JSON พับได้ แบบร่างเก็บข้อความ สี ห้อง และการเลือกให้แทนตัวแปร รูปและชื่อผู้โพสต์ใช้เมื่อส่ง
- ตัวเลือกแสดงรหัสและค่าตัวอย่างก่อนแทรกท้ายช่องที่เลือก ตรวจขนาดก่อนแทรกเสมอ ประกาศรองรับชื่อเซิร์ฟเวอร์และลิงก์ห้องที่เลือก เมื่อใช้ตัวเลือกจะเปิดการแทนค่าให้อัตโนมัติ แบบร่างและเทมเพลตเก่ายังคงข้อความเดิมจนกว่าจะเปิดตัวเลือกนี้ เทมเพลตใหม่จดจำตัวเลือกและคืนได้เมื่อกดย้อนกลับ เทมเพลตประกาศที่คัดลอกไปยังข้อความต้อนรับมีคำแนะนำให้ใช้ตัวแปรของหน้าปลายทาง
- API ตรวจห้องและสิทธิ์เดิมก่อนส่ง แทนค่าจากข้อมูล Discord ฝั่งเซิร์ฟเวอร์ ตรวจขนาดอีกครั้ง และคืนข้อความจากการส่งครั้งเดิมเมื่อได้รับคำขอซ้ำ ใช้ JSON ของแบบร่างเดิมโดยไม่เพิ่ม migration
- ตรวจ build, lint, unit 278 และ integration 156 รวมถึงแทนค่าเฉพาะเมื่อเปิดตัวเลือก เก็บและเปิดแบบร่าง ตรวจขนาดหลังแทนค่า การส่งซ้ำหลังเปลี่ยนชื่อเซิร์ฟเวอร์ และรักษาข้อความของผู้ใช้เดิม ตรวจผ่านเบราว์เซอร์ด้วย PostgreSQL และ Discord จำลองที่ 1440 และ 390px การทดสอบส่งใช้ห้องจำลอง


<a id="dashboard-polish-2026-12-10"></a>

## 10 ธันวาคม 2026 · ฟอร์มแบบเลือกจากรายการ

- ฟอร์ม: คำถามแบบใหม่ "Dropdown" ให้สมาชิกเลือก 1 ข้อจากรายการในหน้าต่างฟอร์ม (2–25 ตัวเลือก ตัวเลือกละไม่เกิน 100 ตัวอักษร) ห้องตรวจเห็นข้อความของตัวเลือกที่เลือก ฟอร์มเดิมโหลดได้เหมือนเดิม
- โค้ด: `lib/community/forms.ts` (Discord string select ใน label ของ modal), `components/dashboard/forms-panel.tsx`; เทสต์ใน `tests/forms.integration.ts`
- Premium ผ่าน Discord: ตัดออกจากงานค้างตามที่เจ้าของสั่ง (ยังยืนยันเงื่อนไข Monetization ของ Discord ไม่ได้) เว็บไม่ได้ขายแผนเสียเงินอยู่แล้ว หน้า /plans มีแค่แผนฟรี จึงไม่ต้องแก้โค้ด
- ตรวจ: lint, typecheck, unit 275/275, integration 153/153, build ผ่าน; push ขึ้น main แล้ว ยังไม่ได้เปิดฟอร์มใน Discord จริง

## 10 ธันวาคม 2026 · วันเกิดและยศชั่วคราว

- แดชบอร์ด → ชุมชน → วันเกิดและยศชั่วคราว (`components/dashboard/birthdays-panel.tsx`, `app/api/dashboard/birthdays/route.ts`)
- วันเกิด: สมาชิกใช้ `/birthday set|remove|list` (เก็บแค่วันกับเดือน) Prism อวยพรหลังเที่ยงคืนเวลาไทยในห้องที่เลือก แท็กเฉพาะคนที่เกิดวันนั้น ให้ยศวันเกิด (ไม่บังคับ) แล้วเอาออกหลัง 24 ชั่วโมง คนเกิด 29 ก.พ. ฉลองวันที่ 28 ในปีที่ไม่ใช่ปีอธิกสุรทิน อวยพรปีละครั้งต่อคน
- ยศชั่วคราว: ทีมงานใช้ `/temprole add|remove|list` (Discord แสดงเฉพาะคนที่มี Manage Roles และต้องมียศสูงกว่ายศที่ให้) หรือให้จากแดชบอร์ด Prism เอายศออกเองเมื่อหมดเวลา ถ้าเอาออกไม่ได้จะลองใหม่ทุก 10 นาที 5 ครั้ง สูงสุด 100 ยศต่อเซิร์ฟเวอร์
- งานตั้งเวลา: `runBirthdays` และ `runTimedRoles` ใน `/api/webhooks/community-tick` (ทุกนาทีเมื่อ Worker ออนไลน์ หรือทุก 5 นาทีจาก GitHub Action)
- ฐานข้อมูล: `supabase/migrations/20261210000400_prism_birthdays_timed_roles.sql` รันเองตอน build บน Production
- รายงานความพร้อม: เพิ่มโมดูล Birthdays และ Timed roles (รวม 28 โมดูล); คำสั่งอยู่ใน /help และหน้าคำสั่ง
- ตรวจ: lint, typecheck, unit 275/275, integration 152/152, build ผ่าน; push ขึ้น main แล้ว ยังไม่ได้ลองใน Discord จริง และยังไม่ได้เปิดดูหน้าแดชบอร์ดด้วยตา
- ถัดไป: Premium ผ่าน Discord และ modal select

## 10 ธันวาคม 2026 · แจ้งเตือน RSS

- แจ้งเตือนไลฟ์ → แพลตฟอร์ม RSS: ใส่ลิงก์ฟีด https (ข่าว, บล็อก, Reddit `.rss`, Bluesky `/rss`) สูงสุด 5 ฟีดต่อเซิร์ฟเวอร์ Prism เช็คฟีดละทุก 10 นาที (ทีละ 3 ฟีดต่อรอบ) ประกาศเฉพาะโพสต์ใหม่ที่อายุไม่เกิน 3 ชั่วโมง และไม่ประกาศโพสต์เก่าตอนเพิ่มฟีดครั้งแรก ไม่ต้องใช้คีย์
- ความปลอดภัย: รับเฉพาะ https โฮสต์สาธารณะ (ไม่รับ IP, localhost, พอร์ต, รหัสผ่านในลิงก์) ตาม redirect ไม่เกิน 3 ครั้งและตรวจทุกครั้ง จำกัด 1 MB และ 5 วินาที
- ฐานข้อมูล: `supabase/migrations/20261210000300_prism_rss_alerts.sql` (เพิ่ม platform rss, คอลัมน์ `url` ใน external_deliveries, ตาราง `feed_sources`) รันเองตอน build บน Production
- โค้ด: `lib/notifications/rss-parse.ts`, `lib/notifications/rss.ts`, `platforms.ts`, `external-database.ts`, `drain.ts`, `notification-editor.tsx`; รายงานความพร้อมนับฟีด RSS ในโมดูล Live alerts
- Kick: ยังไม่ทำ เพราะเปิดเอกสาร API ทางการของ Kick จากเครือข่ายนี้ไม่ได้ ไม่เดา endpoint
- ตรวจ: lint, typecheck, unit 275/275, integration 148/148, build ผ่าน; push ขึ้น main แล้ว ยังไม่ได้ลองฟีดจริงใน Discord
- ถัดไป: ยศชั่วคราวและวันเกิด แล้ว Premium ผ่าน Discord และ modal select

## 10 ธันวาคม 2026 · กันลิงก์หลอกลวง

- กันลิงก์หลอกลวง (Protection → Anti-spam): กฎ Discord AutoMod แบบ keyword ชื่อ "Prism · Scam links" (regex 6 ตัว + keyword 8 ตัว + allow list โดเมนจริงของ Discord/Steam) บล็อกข้อความพร้อมข้อความแจ้งไทย/อังกฤษ เลือกห้องแจ้งเตือนและ timeout (0/10 นาที/1 ชม./1 วัน/7 วัน) ได้ มีช่องลองวางข้อความทดสอบ ทำงานฝั่ง Discord ไม่ต้องมี Member Worker; กฎ keyword อื่นของเซิร์ฟเวอร์ไม่ถูกแตะ; ต้องมี Manage Server
- โค้ด: `lib/safety/scam-patterns.ts`, `lib/discord/automod.ts`, `types/automod.ts`, `components/dashboard/automod-editor.tsx`; หน้า Overview นับกฎนี้ใน "AutoMod rules are off"
- ตรวจ: lint, typecheck, unit 272/272, integration 147/147, build ผ่าน; ยังไม่ได้สร้างกฎใน Discord จริง

## 10 ธันวาคม 2026 · รายงานความพร้อมโมดูลใหม่

- รายงานความพร้อม (Setup & permissions) เพิ่ม 5 โมดูล: TTS & ห้องโฟกัส (Music Worker, Message Content Intent, Connect/Speak), ขอบคุณคนบูสต์, พาร์ทเนอร์, คำสั่งดูแลเซิร์ฟเวอร์ (/timeout /kick /ban /purge), แจ้งเตือนไลฟ์ (นับบัญชีที่เปิดต่อแพลตฟอร์ม แล้วบอกชื่อตัวแปร Vercel ที่ขาด) รวม 26 โมดูล
- ตรวจ: lint, typecheck, unit 270/270, integration 146/146, build ผ่าน

## 10 ธันวาคม 2026 · ล็อกอินมือถือ

- ล็อกอินมือถือหลุด: (1) เซสชันเดิมอยู่ได้แค่ 8 ชั่วโมง เปลี่ยนเป็นเท่าอายุโทเค็น Discord (สูงสุด 7 วัน) ออกจากระบบยังล้างทันที แก้หน้า privacy ให้ตรง (2) บนมือถือ/แท็บเล็ต (pointer: coarse หรือจอแคบกว่า 768px) ล็อกอินในแท็บเดิมแทน popup เพราะ popup บนมือถือเป็นแท็บใหม่ และแอป Discord อาจส่งกลับไปเบราว์เซอร์อื่นทำให้คุกกี้หาย ล็อกอินหลายเครื่องพร้อมกันได้อยู่แล้ว (แต่ละเครื่องมีคุกกี้และโทเค็นของตัวเอง ไม่มีการ revoke)
- ยืนยันบน Production: build `8830567` พิมพ์ "Database migrations: up to date." และ `prism.schema_files` มี 37 ไฟล์ (baseline)
- ตรวจ: lint, unit, security-routes integration 11/11 ผ่าน; ยังไม่ได้ลองล็อกอินบนมือถือจริง

## 10 ธันวาคม 2026 · migration อัตโนมัติ และ Lavalink ใน compose เดียว

- ฐานข้อมูลอัปเดตเอง: `apps/web/scripts/migrate.ts` รันก่อน `next build` เฉพาะ Vercel production (หรือ `npm run db:migrate`) ใช้ `SUPABASE_DATABASE_URL` ที่มีอยู่แล้ว รันไฟล์ใหม่ใน `supabase/migrations` ทีละไฟล์ในทรานแซกชัน บันทึกใน `prism.schema_files` ไฟล์ไหนพัง build หยุดและเวอร์ชันเดิมยังออนไลน์ ไฟล์จนถึง `20261210000200_prism_boost_voice_panel.sql` ถือว่ารันแล้ว (baseline) ห้ามใช้ CONCURRENTLY
- Lavalink อยู่ใน `apps/voice-worker/compose.yaml` แล้ว (profile `lavalink`): `./setup.sh` ปล่อยว่างคำถาม Lavalink = สร้างรหัสให้และรันในเครื่องเดียวกัน คำสั่งเดียว `docker compose up -d --build` เปิดครบ
- ตรวจ: lint, typecheck, unit 269/269, migrate integration 2/2 (Postgres ในเครื่อง), build ผ่าน; `docker compose config` ผ่านทั้งแบบมีและไม่มี Lavalink แต่ไม่ได้เปิด container จริง (ไม่มี Docker daemon); ยังไม่เห็น log migration บน Vercel

## 10 ธันวาคม 2026 · ธีมและรูปภาพเลเวลอัป

- ปรับแต่งข้อความเลเวลอัปได้มากขึ้น: 3 แบบ (การ์ดตกแต่ง, รูปภาพ, ข้อความ), ธีมสำเร็จรูป 7 แบบ (ปริซึม, ออโรรา, ซากุระ, พระอาทิตย์ตก, ทะเล, ทองคำ, ขาวดำ), ข้อความสำเร็จรูป 5 แบบ กดแล้วแก้ต่อได้
- แบบรูปภาพ: Prism สร้างรูป 1100×380 ที่ `/api/cards/level` (ลิงก์เซ็นด้วย DASHBOARD_SESSION_SECRET) มีรูปโปรไฟล์, ชื่อ, เลเวลเก่า → ใหม่, หลอด XP, ชื่อเซิร์ฟ ใส่รูปพื้นหลังเองได้ (https, PNG/JPG, ไม่เกิน 4 MB, ไม่ตาม redirect, ไม่รับ IP หรือชื่อภายใน) โหลดไม่ได้ใช้ธีมแทน
- `LevelCard` เพิ่ม `theme` และ `background`; การ์ดที่บันทึกแบบเก่าได้ธีมปริซึมอัตโนมัติ ไม่ต้องรันฐานข้อมูล
- ตรวจ: lint, typecheck, unit 269/269, integration 144/144, build ผ่าน; เรนเดอร์รูปในเครื่องได้ (รูปโปรไฟล์และพื้นหลังโหลดไม่ได้เพราะเครือข่ายของ session นี้บล็อก Discord CDN) ยังไม่ได้ลองใน Discord จริงและยังไม่ได้เปิดดูหน้าแดชบอร์ดด้วยตา
- โค้ด: `lib/community/level-themes.ts`, `lib/community/level-image.ts`, `app/api/cards/level/route.tsx`, `levels-panel.tsx`

## 10 ธันวาคม 2026 · ข้อความเลเวลอัปแบบการ์ด

- ข้อความเลเวลอัปแบบใหม่ (Light → Levels → ประกาศเลเวลอัป): การ์ด Components V2 มีรูปโปรไฟล์, หัวข้อ, ข้อความ, แถบสเปกตรัม 10 ช่องไปเลเวลถัดไป, ยศรางวัล (แสดงแต่ไม่แท็ก) และท้ายการ์ด "Light · ชื่อเซิร์ฟ" ตั้งหัวข้อ ข้อความ สี แบนเนอร์ และเปิดปิดรูปโปรไฟล์/แถบได้ หรือเลือกแบบข้อความธรรมดา
- `LevelSettings.card` (style card|text, title, message, color, image, showAvatar, showProgress) ตั้งค่าที่บันทึกไว้ก่อนหน้าได้การ์ดค่าเริ่มต้นอัตโนมัติ ไม่ต้องรันฐานข้อมูล
- Production: รัน migration `prism_spectrum_goals_focus` และ `prism_boost_voice_panel` แล้ว ตรวจแล้วว่าตารางและ check ครบ เห็น redeploy หลังใส่คีย์ Twitch/YouTube แล้ว
- ตรวจในเครื่อง: lint ผ่าน, unit 266/266, integration 144/144, build ผ่าน ยังไม่ได้ลองโพสต์ใน Discord จริง และยังไม่ได้เปิดดูหน้าแดชบอร์ดด้วยตา
- ค้าง: ลบ `NEON_PUBLIC_SITE_URL` ใน Vercel, Message Content Intent, Lavalink, อัปเดต Worker
- โค้ด: `lib/community/levels.ts` (`levelUpPayload`, `spectrumBar`, `avatarUrl`), `runtime.ts` `applyLightLevel`, `levels-panel.tsx` `LevelCardEditor`; เทสต์ `tests/level-card.test.ts`

## 10 ธันวาคม 2026 · ประกาศแบบเว็บฮุค, เมนูสินค้า, พาร์ทเนอร์, ยืนยันตัวตน

- ประกาศ: เลือกโพสต์ด้วยชื่อและรูปที่ตั้งเอง (สร้างหรือใช้เว็บฮุค "Prism announcements" ของห้อง ต้องมี Manage Webhooks) และใส่รูปใหญ่ เช่น รูปสินค้า ทั้งสองค่าใช้ตอนส่งเท่านั้น ไม่เก็บในแบบร่าง ไม่มี nonce ฝั่งเว็บฮุค การกันส่งซ้ำใช้ claim เดิม
- ทิกเก็ต: รายการสินค้า (สูงสุด 25) ในหน้าทิกเก็ต แผงมีเมนู `prism:ticket:order` เลือกแล้วเปิดทิกเก็ตพร้อมข้อความคำสั่งซื้อ (ชื่อ ราคา รายละเอียด) ค่าที่บันทึกก่อนหน้าโหลดเป็นไม่มีสินค้า
- พาร์ทเนอร์: module `partners` + `/partner server [contact]` (Manage Server เป็นค่าเริ่มต้น + ยศทีมงาน) นับจาก audit_logs event `partner.added` ไม่ต้องรัน migration หน้าแดชบอร์ด การเติบโต → พาร์ทเนอร์ มีตัวอย่างและตารางยอดของทีมงาน สัปดาห์เริ่มวันจันทร์เวลาไทย
- ยืนยันตัวตน: ปุ่มใหม่เซ็นด้วย action `verify` ตอบด้วยข้อความสำเร็จที่ตั้งเอง และปุ่ม "ทำไมต้องยืนยัน?" (`prism:verify:why`) ตอบข้อความที่ตั้งไว้ module `verification` บันทึกตอนเผยแพร่แผง แผงเก่ายังใช้ได้
- ยังไม่ได้ทำ: ข้อความเลเวลอัปตามแบบ (รอรูปตัวอย่าง)
- ตรวจในเครื่อง: lint, typecheck, unit 262/262, integration 144/144 (local Postgres), build ผ่าน ยังไม่ได้ลองกับ Discord จริง

## 10 ธันวาคม 2026 · หน้า Changelog

- เอาปุ่ม Commit history และ Project README ออกจาก `/docs/changelog` หน้านี้เป็นรายการอัปเดตใหญ่แทน (แก้ใน `lib/docs.ts`) เพิ่มหัวข้อใหม่เมื่อมีอัปเดตใหญ่เท่านั้น
- ตรวจในเครื่อง: typecheck, unit 260/260 ผ่าน

## 10 ธันวาคม 2026 · ประกาศ, หน้าต้อนรับ, แผงควบคุม Chambers

- เมนู Customization → Embed editor ถูกเอาออก ตัวเขียนประกาศย้ายไปที่ ข้อความ → ประกาศ (view `embeds` เดิม ลิงก์เก่ายังเปิดได้) Bot profile ย้ายไปกลุ่ม Server
- หน้า ต้อนรับ/อำลา/DM/บูสต์ เป็นภาษาไทยตามภาษาที่เลือก แบ่งเป็น 3 ขั้น (ส่งไปที่ไหน, เขียนข้อความ, ตกแต่ง) ปุ่มตัวแปรมีชื่อไทย ตัวนับตัวอักษร ปุ่มบันทึกติดด้านล่าง ตัวอย่างติดด้านขวาบนจอกว้าง
- `ColorField` ใน form-kit: สีสำเร็จรูป 11 สี + ตัวเลือกสีเอง + ช่อง hex ใช้ในหน้าต้อนรับ ทิกเก็ต ปุ่มสุ่มห้องเสียง คำสั่งกำหนดเอง และตอบกลับอัตโนมัติ
- Chambers: ห้องที่สร้างใหม่มีแผงควบคุม (Components V2) ในแชทของห้องเสียง ปุ่ม ตั้งชื่อ, จำกัดคน, รับเป็นเจ้าของ, ล็อก/ปลดล็อก, ซ่อน/แสดง และเมนูเลือกคนเพื่อเตะ+บล็อก หรือโอนห้อง `lib/community/chamber-panel.ts`, `chamberPanelAction` ใน tools-runtime, `transferChamber` ใน tools-db ไม่ต้องรัน migration
- แก้บั๊ก: ปุ่มสุ่มห้องเสียง (`prism:vroom:`) ไม่ถูกส่งต่อใน handler ทำให้ตอบว่าไม่รองรับ
- ตรวจในเครื่อง: lint, typecheck, unit 260/260, integration 138/138 (local Postgres), build ผ่าน ยังไม่ได้ลองกับ Discord จริง

## 10 ธันวาคม 2026 · บันทึกห้องเสียง, ชื่อเล่น, /stats, ใครเชิญมา

- `logEventGroups` เพิ่ม `voice` และเหตุการณ์ `voice-log` (`lib/safety/events.ts`)
- `JoinRoles.nickname` และ `joinNickname` (`lib/safety/settings.ts`), ใช้ใน `handleJoin`
- `readMemberStats` (`activity-server.ts`), `statsEmbed` (`activity.ts`), คำสั่ง `statsCommand`
- `recordInviteJoin` คืน `{ inviterId, invites }` และ route รอผลก่อนส่งข้อความต้อนรับ

## 10 ธันวาคม 2026 · ชุดร้านค้า

- ทิกเก็ต: `TicketSettings` เพิ่ม `panelColor`, `panelImage`, `panelThumbnail`, `buttonEmoji` (`imageLink`, `buttonEmoji` ใน `lib/community/settings.ts`) และ `panelPayload` ใช้ Section + Thumbnail และ Media Gallery ของ Components V2
- บูสต์: `greetingKinds` เพิ่ม `boost`, `member-events` route ส่งเฉพาะข้อความบูสต์เมื่อ `kind: 'boost'`, worker `member-events.ts` ส่งเหตุการณ์เมื่อเริ่มบูสต์
- สุ่มห้องเสียง: `lib/discord/voice-roulette.ts`, `/api/dashboard/voice-roulette`, `voice-roulette-panel.tsx`; worker จัดการ `voice-random` ใน `handle()` ก่อนส่วนเพลง
- คำสั่งกำหนดเอง: `image` และ `color` (ต้องมีคู่กัน) ทำให้ตอบเป็น embed พร้อมรูป
- Migration: `20261210000200_prism_boost_voice_panel.sql`

## 10 ธันวาคม 2026 · สเปกตรัม, เป้าหมาย, ห้องโฟกัส

- Web: `lib/community/activity.ts` (ส่วนที่ไม่แตะฐานข้อมูล), `activity-server.ts` (ตัวนับ), `goals-server.ts` และ `spectrum-server.ts` (งานใน `/api/webhooks/community-tick`), `activity-commands.ts` (คำสั่ง), API `/api/dashboard/spectrum-goals` และแผง `spectrum-goals-panel.tsx`
- ตัวนับถูกเพิ่มที่ `handleMessageEvent` (ข้อความ), `voice-xp` webhook (นาทีเสียง), `queue-server.ts` (เพลงจาก /play) และ worker (เพลงที่พิมพ์ในห้องเพลง, นาทีโฟกัส)
- Worker: `src/activity.ts`, session `focus` ใน `src/index.ts` ใช้ตัวเล่น TTS (`readChat:false`) ระหว่างโฟกัสเปิดเพลง/TTS ไม่ได้
- Migration ที่ยังต้องรันบน Production: `20261209000100_prism_music_loop_tts.sql` และ `20261210000100_prism_spectrum_goals_focus.sql`
- คู่มือใหม่ `/docs/spectrum-goals` และ `/docs/focus`

## 10 ธันวาคม 2026 · ลดข้อความซ้ำและข้อเสนอ Prism Club

- ตรวจ Carl-bot หลังล็อกอินแบบอ่านอย่างเดียว หน้า Bot Settings แยกฟอร์มชื่อ สถานะแพ็กเกจ และประวัติกิจกรรม ส่วนหน้า Premium อธิบายโควตาที่เพิ่มและฟีเจอร์ปรับรูปโปรไฟล์ [Carl-bot Premium](https://carl.gg/get-premium)
- Prism ใช้คีย์ลัดเดียวกันทั้งช่องค้นหาในหน้าตั้งค่าทั้งหมดและหน้าต่างค้นหาจากหน้าอื่น รายการค้นหาทั้งสองใช้ชื่อทางเลือกจากคลังฟีเจอร์ชุดเดียวกัน ลดคำซ้ำใต้หัวเรื่อง ในโปรไฟล์ ตัวอย่าง Embed และหน้า Club คงคำแนะนำที่ต้องใช้ตอนกรอกฟอร์ม
- ลดพื้นผิวและปุ่มแบบไล่สีเฉพาะแดชบอร์ด หัวหน้าของเดสก์ท็อปเริ่มจากชื่อหน้า มือถือยังมีแถบเลือกเซิร์ฟเวอร์และเปิดเมนู ป้ายตรวจ Discord และ Worker ที่มีรายละเอียดใช้ใน Overview และ Status
- ข้อเสนอสำหรับ Premium คือโควตาติดตามเพิ่ม รายงานย้อนหลังและส่งออกอัตโนมัติ และชุดแบรนด์ที่ใช้ซ้ำได้ คงโควตาและฟีเจอร์ที่ผู้ใช้ใช้ได้ในตอนนี้ รวมถึงความปลอดภัย ทิกเก็ตพื้นฐาน และการเลือกสีชื่อบอท ข้อเสนอนี้ยังไม่ใช่รายการสิทธิ์ขาย
- ตรวจ lint, typecheck, build, unit 238 และ integration 136 หลังอัปเดตจาก main ทดสอบช่องค้นหา คีย์ลัดและการคืนโฟกัส โปรไฟล์ Embed และหน้าแผนในระบบจำลองที่ 320, 390 และ 1,440 px

<a id="dashboard-references-2026-12-09"></a>

## 9 ธันวาคม 2026 · เทียบและจัดเมนูแดชบอร์ดทั้งชุด

เปิด Blockd, Koya และ Milin หลังล็อกอินแบบอ่านอย่างเดียว Stain Studio ค้างระหว่างโหลด จึงเทียบจาก [ตัวสร้าง Embed สาธารณะของ Stain](https://stain.app/embeds/builder) แดชบอร์ด Prism ใช้การจัดหมวดตามงานและหน้าตาของ Prism เอง

| หมวดอ้างอิงใน Blockd | ทางเข้าของ Prism และช่องว่าง |
| --- | --- |
| Overview, All Settings, Audit Logs, Profile Bot | Overview, All settings, Activity log, Bot profile หน้ารวมค้นหน้าได้ สวิตช์รายโมดูลและ Discord audit feed ในหน้ารวมยังค้าง |
| Custom Panel, Embed Builder | ปรับแต่ง → Embed editor ใช้เทมเพลตเดิมและ JSON ใหม่ ยังจำกัดที่ข้อความและ Embed พื้นฐานหนึ่งรายการ การแก้ system panel จากจุดเดียวและ Components V2 ยังแยกเป็นงานต่อ |
| Verification, AutoMod, Honeypot, Secure Protection, Moderation | ป้องกัน → Verification, Protection และ Cases & actions เทียบได้ในระดับงาน การตั้งค่ารายตัวกรองยังต่างกัน |
| Shop Status, Check Slip, PlusOne, Auto Reply, Notification | ข้อความ → Shop status, Commands & replies, Live alerts มีฟังก์ชันที่ซ้อนกันบางส่วน Check Slip และ PlusOne เปิดได้เฉพาะหน้าล็อก Premium ของ Blockd และยังไม่มีใน Prism |
| Ticket Panels, Settings, History, Analytics | ซัพพอร์ต → Tickets มีทั้งสี่แท็บ Prism ใช้การตั้งค่าแผงเดิมและประวัติตามสิทธิ์ หลายประเภทต่อแผงและฟอร์ม intake ก่อนเปิดทิกเก็ตยังต่างกัน |
| Roles, Starboard, Birthdays, Temp Voice | ชุมชน → Roles, Starboard และ Chambers ระบบวันเกิดยังค้าง ส่วน Chambers มีห้องสร้างอัตโนมัติและวิธีจัดการของ Prism เอง |
| Invite Tracking, Levels & EXP, Server Statistics | การเติบโต → Invites, Levels, Analytics & insights และ Counters ข้อมูลจริงขึ้นกับสิทธิ์และ Worker ของแต่ละเซิร์ฟเวอร์ |
| Welcome & Leave, Auto Responder, FAQ, Sticky Messages, Auto Sending, Auto Reaction | ข้อความ → Welcome & goodbye, Commands & replies และ Message tools ส่วน Discord FAQ อยู่ใน Guides และใช้วิธีเผยแพร่แผงของ Prism |
| Giveaways, Events, Polls & Suggestions, Announcements | กิจกรรม → Events & polls และปรับแต่ง → Embed editor |
| Documentation | ช่วยเหลือ → Guides และ Feature library |

- Koya มีรายการข้อความ ตัวสร้าง และเทมเพลตแยกจากกัน Prism คงเทมเพลตใน Embed editor รอบนี้เพิ่มนำเข้า/ส่งออก JSON เท่านั้น ยังรองรับเฉพาะข้อความ หัวข้อ รายละเอียด และสี นำเข้าจะไม่เปลี่ยนห้องและไม่ส่งข้อความ
- Milin แยกหน้าควบคุมคิวและหน้าตั้งค่า Prism เพิ่ม `?view=music-player` สำหรับ Live queue / Saved playlists ส่วน `?view=music` ยังเปิด Music settings ได้ ต้องใช้ Music Worker จริงเพื่อยืนยันการเล่นเสียง
- ตรวจเส้นทางเดิมทุกหน้าในเมนูและคลังฟีเจอร์ เปิดเมนูบนมือถือ นำเข้า JSON ที่ถูกและผิด คัดลอกกลับ บันทึกร่างแล้วรีโหลด สลับแท็บเพลง และบันทึกเพลย์ลิสต์ให้คงอยู่หลังรีโหลดด้วย PostgreSQL และ Discord จำลอง งานถัดไปสำหรับความเทียบเท่าคือเลือกโมดูลที่ยังขาดตามตารางและตรวจการทำงานจริงทีละระบบ

<a id="bot-profile-style-2026-12-09"></a>

## 9 ธันวาคม 2026 · รูปแบบชื่อบนหน้า Bot profile

- ตรวจหน้า Profile Bot ของ Blockd หลังโหลดเสร็จ ใช้ตัวเลือกฟอนต์ 12 แบบ เอฟเฟกต์ 6 แบบ สีชื่อและรหัส HEX เป็นแนวทาง Prism มีพรีวิวแยกตามขนาดจอ ใช้ฟอนต์ใกล้เคียงในพรีวิว
- API ใช้การตรวจ Manage Server เดิมและแก้เฉพาะ member ของ Prism ในกิลด์ที่เลือก ส่งฟิลด์รูปแบบชื่อผ่าน Discord แล้วตรวจค่าที่ตอบกลับหรืออ่าน member ใหม่ หาก Discord ไม่ยืนยัน จะแสดงข้อผิดพลาดเพื่อให้ผู้ใช้โหลดค่าล่าสุด
- เทสต์ครอบคลุมช่วงค่า RGB รูปแบบ payload สิทธิ์ กรณี PATCH ไม่คืนรูปแบบทันที การปฏิเสธผลที่ไม่ตรง และการคืนค่า รูปแบบชื่อเดิมที่มีสีเดียวจะคงสีเดียวเมื่อแก้เฉพาะฟอนต์
- ตรวจการบันทึกและคืนค่ากับ Discord จำลอง ขั้นต่อไปของการยืนยันผลจริงคือให้ผู้ดูแลเลือกสไตล์ในกิลด์ของตนและกดบันทึก แล้วเปิดโปรไฟล์ Prism ใน Discord เพื่อเทียบผล

<a id="blockd-workflows-2026-12-09"></a>

## 9 ธันวาคม 2026 · เทียบขั้นตอนของ Blockd และ Prism

- ตรวจ Blockd หลังล็อกอินแบบอ่านอย่างเดียว และเปิด Prism บนเซิร์ฟเวอร์เดียวกัน ใช้เมนูและขั้นตอนเป็นข้อมูลอ้างอิง งานนี้ใช้ดีไซน์แดชบอร์ดและ API ของ Prism เดิม
- หน้าตั้งค่าทั้งหมดใช้รายการจากเมนูที่ผ่านการกรองสิทธิ์แล้ว ค้นได้ด้วยชื่อไทยหรืออังกฤษ Staff ที่มีโมดูล Tickets ใช้ Settings, Panels และ History ผ่านสิทธิ์เดิม ส่วน Analytics ใช้การอนุญาตเดิมแยกกัน
- เส้นทางใหม่ `?view=all-settings`, `?view=ticket-panels`, `?view=ticket-history` และ `?view=auto-reacts` พร้อมทางเข้าจากเมนูและคลังฟีเจอร์ เมนู Reactions & roles ยังเปิด Auto Reacts ได้ ลิงก์บันทึก Ticket ที่ปิดใหม่พาไป History → Closed และเมื่อรีเฟรชกฎ Auto Reaction หลังบันทึกไม่สำเร็จ UI ยังแสดงผลการบันทึกแยกจากผลโหลด
- ตรวจด้วย Node 24, PostgreSQL และ Fake Discord ในเครื่อง เปิดครบ 55 มุมมองทั้งเดสก์ท็อป 1,440 px และมือถือ 390 px ทดสอบการค้นหา สลับประวัติโดยหน่วงการตอบกลับ บันทึกการตั้งค่าและเผยแพร่แผง และยืนยันกฎ Auto Reaction ยังอยู่หลังรีโหลด ไม่ได้โพสต์ข้อความทดสอบในกิลด์จริง
- ช่องว่างที่ยังเหลือ ได้แก่ สวิตช์เปิดปิดโมดูลจากหน้ารวมโดยตรง ระบบวันเกิด Check Slip และ PlusOne ฟอร์มพรีเมียมบางหน้าเปิดได้เฉพาะหน้าสถานะ และหน้า Moderation ของ Blockd โหลดไม่สำเร็จ ขั้นต่อไปให้ตรวจรายละเอียดที่บัญชีอ้างอิงเข้าถึงได้ และเทียบสัญญาการทำงานก่อนต่อแต่ละโมดูล

<a id="fui-port-2026-12-08"></a>

## 9 ธันวาคม 2026 · /help รายการเดียว, การ์ด /play, ห้องเพลง, /tts

| ส่วน | ไฟล์หลัก | สถานะ |
| --- | --- | --- |
| /help | `lib/discord/help.ts` (`FLAT_LIMIT = 25`) | pushed |
| การ์ด /play | worker `withCard` (`music-queue.ts`) → web `lib/music/card.ts` | pushed |
| ห้องเพลง | worker `MessageCreate` + `roomPanel`/`requestCard` (`music-embed.ts`), loop ใน `queue.ts`, ปุ่มขอเพลง `prism:music:request` (modal ใน `handler.ts`) | pushed, ยังไม่ทดสอบกับ Discord จริง |
| /tts | worker `tts.ts` + session `tts` ใน `index.ts`, web `ttsCommand`/`parseTtsCommand`, คู่มือ `/docs/tts` | pushed, ต้องมี Lavalink `http: true` |
| Migration | `20261209000100_prism_music_loop_tts.sql` | **10 ธันวาคม 2026 · หน้า Premium และทดลองใช้ฟรี 30 วัน**
- หน้า `/plans` ออกแบบใหม่เป็นหน้า Premium (79 บาท/เดือน หรือ 790 บาท/ปี) มีลิงก์ Premium ใน navbar, ตารางเทียบแผน, FAQ และหน้าต่างสั่งซื้อ (สรุปคำสั่งซื้อ + เลือกเซิร์ฟเวอร์ + ช่องชำระเงินที่ระบุชัดว่ายังไม่เปิด)
- ใช้ได้จริงตอนนี้: ทดลองฟรี 30 วัน เซิร์ฟเวอร์ละ 1 ครั้ง (ต้องมี Manage Server) ผ่าน `POST /api/dashboard/premium` ระหว่าง Premium: แจ้งเตือนไลฟ์ 20 บัญชีต่อแพลตฟอร์ม (ฟรี 5, บังคับใน trigger ฐานข้อมูลด้วย), เป้าหมาย 10 (ฟรี 3), ยศชั่วคราว 1,000 (ฟรี 100) โควตาฟรีไม่ลดลง
- ยังไม่ทำ: รับชำระเงินจริง (ต้องมีผู้ให้บริการและคีย์จากเจ้าของ), เพลง 24/7, ธีมการ์ดพิเศษ, สถิติ 1 ปี (ติดป้าย "เร็ว ๆ นี้"), แท็บ Premium ในแดชบอร์ด
- Migration ใหม่: `supabase/migrations/20261210000500_prism_premium_trial.sql` (ลง Production อัตโนมัติตอน build)
- ตรวจแล้ว: lint, typecheck, unit 275/275, integration 155/155, build ผ่าน; ถ่ายภาพหน้าจอในเครื่องที่ 1440 และ 390 ไม่มีล้นแนวนอน ยังไม่ได้ลองกับบัญชี Discord จริง

**ยังไม่ได้รันบน Production** (เครื่องมือถูกปฏิเสธสิทธิ์) |

Worker เพลงขอ GuildMessages + MessageContent แล้ว ถ้า Developer Portal ไม่เปิด Message Content Intent การล็อกอินจะล้มพร้อมข้อความบอกวิธีแก้

## 9 ธันวาคม 2026 · เอาชื่อบอทเดิมออกจากทั้งรีโป

- ลบเทสต์คำสั่ง status เดิมและ `tests/schema-references.test.ts`, เปลี่ยนชื่อ migration `20261205000100_*` เป็น `prism_drop_legacy_views` (เนื้อหาเหลือ `select 1`) และเขียนเอกสารใหม่โดยไม่ใช้ชื่อเดิม
- นอกรีโปยังเหลือ: ตาราง/ฟังก์ชันชื่อเดิมใน `public` ของ Supabase Production, ตัวแปร site URL ชื่อเดิมใน Vercel, ประวัติ git และ `supabase_migrations.schema_migrations` รอเจ้าของยืนยันก่อนลบ

## 8 ธันวาคม 2026 · Port ดีไซน์ FUI เข้าเว็บจริง

- ต้นแบบ: `docs/previews/prism-fui-concept.html` (mock ไม่ได้ต่อ API) ทำตามทีละรอบ: 1 แบรนด์/หน้าโหลด/Navbar (เสร็จ) · 2 หน้าแรก · 3 Log in · 4 โครงแดชบอร์ด · 5 ฟอร์มแดชบอร์ด
- โลโก้ใช้ `<img>` ของไฟล์ SVG ใน `public/brand/` (ไม่ inline เพราะ gradient id ในไฟล์ชนกันถ้าใส่หลายที่) · ฟอนต์โลโก้ Michroma เป็นค่าเริ่มต้น เจ้าของยังไม่ได้ยืนยันฟอนต์สุดท้าย
- รอบ 2–5 เสร็จแล้ว ตามรายละเอียดใน README · โค้ดวาดอนุภาคร่วม: `components/shell/light-field.ts` (หน้าโหลด + hero) · Chladni: `components/dashboard/sign-in-gate.tsx`
- ตรวจ workspace แดชบอร์ดในเครื่องโดยไม่มี credential: ใส่บรรทัดชั่วคราวต้น `getDashboard` ให้ `return (await import('./preview')).previewDashboard(guildId, '/invite', locale)` เมื่อมี env ที่ตั้งเอง แล้วถอดออกก่อน commit · สถานะยังไม่เข้าสู่ระบบ: ตั้ง `DISCORD_APPLICATION_ID` (snowflake), `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI=http://localhost:PORT/api/auth/callback`, `DASHBOARD_SESSION_SECRET` (hex 64 ตัว) เป็นค่าปลอม
- โลโก้หนาขึ้นด้วย stroke 6 หน่วยบน path (ไม่ใช่ฟอนต์ใหม่) ให้ใกล้น้ำหนัก Plus Jakarta Sans 650 ของหัวหน้าแดชบอร์ด
- รอบ "เป๊ะตาม concept" (A, B เสร็จ; C ค้าง): ใช้ CSS ของ concept ตรง ๆ ใน `app/fui.css` (สร้างด้วยสคริปต์ scope ใต้ `.fui` + CSS glue ท้ายไฟล์) · `.fui` root ถือ `data-v` = home/login/page/server และ class `booting`/`dopen` · แดชบอร์ด workspace ใช้ลิงก์ `<a>` ใน `.sg`/`.tabs` (selector ของ concept เปลี่ยนเป็น `:is(button,a)`) · Chladni ย้ายไป `components/fui/cymatics.ts`
- รอบ C เสร็จ: ทุกหน้าใช้ markup/กรอบของ concept, ลบ `.site-v2` + `app/site.css` · ค่า default ของเบราว์เซอร์ที่ concept ต้องใช้ (น้ำหนักหัวข้อ ระยะ `<p>`) คืนให้ใน `@layer base` ต้น `app/fui.css` เฉพาะใน markup concept · ภาษาไทยมี line-height ของตัวเองท้ายไฟล์
- รอบ D: nav ตอนล็อกอินอ่าน `GET /api/auth/session` → `{ signedIn, viewer }` (viewer เก็บใน session cookie ตอน callback ล็อกอิน/เชิญ (`Session.viewer`), session เก่าค่อยใช้ `readDiscordIdentity`; ล้มเหลว = viewer null) · คอลัมน์ขวา nav `minmax(max-content,1fr)` กันปุ่มทับกัน · `server-picker.tsx` แยกกลุ่มตาม `botPresence` · ชื่อไทยของ sidebar/แท็บอยู่ใน `thaiLabels` และคำอธิบายหน้าใน `pageLeads` ใน `app/(server)/dashboard/[guildId]/page.tsx` (ชื่ออังกฤษยังเป็นคีย์ค้นหา) · ไม่มีเส้นฟ้าซ้ายของรายการที่เลือกแล้ว (override ท้าย `app/fui.css`)
- `/help` (9 ธ.ค.): handler defer แบบส่วนตัวแล้ว edit ด้วย embed จาก `buildHelp` (อ่าน global + guild commands ผ่าน bot token, cache 60 วินาทีต่อเซิร์ฟเวอร์) · เมนู `prism:help:menu` ตอบ type 6 แล้วแก้ข้อความเดิม · ชุดคำสั่ง global อยู่ที่ `lib/discord/global-commands.ts` (สคริปต์ register มีสำเนา แก้คู่กัน) และ `/help` ซ่อมชุดบน Discord เองถ้าไม่ตรง
- หน้าโหลดวาดด้วย canvas 2D เพื่อไม่ต้องเพิ่ม three.js ใน bundle ทุกหน้า · `role="status"` และปุ่ม Skip กดได้ (ของเดิมเป็น `pointer-events: none` ทั้งหน้า)

<a id="dashboard-fixes-2026-12-08"></a>

## 8 ธันวาคม 2026 · แก้ผลตรวจแดชบอร์ด

- อ่าน Discord ด้วย bot token: ใช้ `discordRead(config, path)` ทุกที่ (คืน null เฉพาะ 403/404, 429/5xx/timeout โยน `DiscordRequestError`) อย่าเขียน helper `response.ok ? json : null` ใหม่ เพราะจะทำให้ rate limit กลายเป็น "Add Prism" อีก · cache ใน `discordRead` ปิดเมื่อไม่มี `VERCEL` เพื่อให้เทสต์ที่ mock fetch ทีละเคสไม่เห็นค่าของเคสอื่น
- route ใหม่: ใน catch ของ GET ให้ `return discordFailureResponse(error) ?? fail(...)` · POST ยังคงข้อความเดิมเพื่อไม่ให้ผู้ใช้กดส่งซ้ำเมื่อ Discord อาจรับไปแล้ว
- client: โหลดข้อมูลด้วย `retryGet` (`lib/dashboard/retry-get.ts`) ห้ามใช้กับคำขอที่เปลี่ยนค่า (โยน error ถ้า method ไม่ใช่ GET)
- แถบแท็บของหน้า: `components/dashboard/dashboard-tabs.tsx` (client) · รายการช่อง/role: `server-directory-list.tsx` หน้าละ 50
- เทสต์ `music.integration.ts` ผ่านแล้วหลัง rebase (main แก้ไว้ใน `1c831eb`)
- Production `f76faf1`: เดินครบ 51 view ของ S3 ด้วยการกดแท็บ sidebar ติดกัน ได้ 105 คำขอ ไม่มี 4xx/5xx · iframe ใช้เดินหน้าไม่ได้เพราะหน้าแดชบอร์ดห้ามฝังใน frame · หน้าต่าง Chrome ย่อได้แคบสุด 606 px ถ้าจะตรวจ 390 px ต้องใช้ device mode

<a id="dashboard-qa-2026-12-08"></a>

## 8 ธันวาคม 2026 · ผลตรวจแดชบอร์ดที่ล็อกอินแล้ว

ตรวจ Production `6a03d9b` ผ่าน Claude in Chrome ที่ล็อกอิน Discord ของเจ้าของ ไม่ได้กดปุ่มที่เปลี่ยนค่า เซิร์ฟเวอร์เรียกเป็นเลข ไม่ใส่ชื่อจริง: **S1** = 135 ช่อง 225 role, **S2** = 90 สมาชิก, **S3** = 67 role (ID อยู่ในโฟลเดอร์ภาพ `.qa/2026-12-08/` บนเครื่องเจ้าของ) ระดับความหนัก: **หนัก** = ใช้งานไม่ได้ / **กลาง** = ทำให้เข้าใจผิดหรือดูพัง / **เบา** = ความสวยงาม

วิธีตรวจ: เปิดทุก `?view=` (51 ค่า) รอให้หายจาก "Loading…" แล้วรันสคริปต์หา error, ปุ่มที่ไม่มี handler ใน React props, ลิงก์ว่าง, element ที่ล้นจอ, ข้อความถูกตัด, ปุ่มซ้อนกัน พร้อมแคปหน้าจอ เช็ก status ของ `/api/dashboard/*` ด้วย `performance` และ `fetch` แบบ GET

### ทุกเซิร์ฟเวอร์ (โค้ดเดียวกัน)

- **หนัก · API ล้มแบบสุ่ม (502/503)** หน้าแสดง "Could not reach Discord or the settings database. Try again." หรือ "Could not load …" แทนฟอร์ม พอโหลดซ้ำหรือกด Try again ก็ได้ 200 (ลองแล้วที่ Levels: 502 → 200) ยิง GET ช้า ๆ ไปที่ `greetings`, `sticky-messages`, `honeypot`, `anti-nuke`, `forms`, `button-roles` ของ S3 ได้ 200 ทุกตัว
  - สาเหตุที่น่าจะเป็น (ยังไม่ยืนยัน): route รวม error ทุกชนิดที่ไม่ใช่ `DiscordRequestError` เป็น 502 ข้อความเดียว เช่น `app/api/dashboard/greetings/route.ts:84` ซึ่งเรียก `listMessageChannels` ด้วย bot token ทุกครั้งที่เปิดหน้า เปิดหลายหน้าติดกันจึงน่าจะชน rate limit ของ Discord หรือ timeout ของ DB ควรแยก 429 ออกมาแล้ว retry/cache รายการช่อง
  - ครั้งหนึ่ง S1 Cases ทั้งหน้ากลายเป็น "Discord is limiting requests right now. Wait 1 seconds" โดยไม่มี sidebar และหัวเรื่องเป็น "Prism dashboard" (ภาพ `desktop/s1/18-cases-RATELIMIT`) · S1 Overview ครั้งแรกขึ้น "We couldn't load server data from the database" กับ "Can't check … recent changes" แต่หายไปเมื่อโหลดใหม่
- **กลาง · มือถือ: แถบแท็บถูกตัด** ไม่มีเงาหรือลูกศรบอกว่าเลื่อนได้ และแท็บที่เลือกไม่ถูกเลื่อนเข้ามาให้เห็น: Setup & permissions (Bot profile มองไม่เห็น), Protection (Honeypot ถูกตัด, Protected roles มองไม่เห็น), Events & polls (Giveaways ถูกตัด), Message tools (Starboard ถูกตัดแม้กำลังเลือกอยู่), Guides (Request composer ถูกตัด, Feature library มองไม่เห็น)
- **กลาง · มือถือ: Prism Club** ตารางเทียบ คอลัมน์ Standard กว้าง 68px คำหักกลางคำ ("Standar d", "playbac k")
- **เบา · ทุกหน้าที่มีแท็บ ทั้งสองขนาดจอ**: เส้นใต้แท็บชิดบรรทัดคำอธิบายด้านล่าง ไม่มีช่องว่าง
- **เบา · มือถือ**: ปุ่ม Search dashboard อยู่ใต้หัวเรื่องในหน้าที่ชื่อยาว (Overview, Setup, Protection) แต่อยู่ข้างหัวเรื่องในหน้าที่ชื่อสั้น (Roles, Music, Tickets, Guides) · Shards: คำว่า "to" ของช่วงเงินค่าจ้างตกไปอยู่บรรทัดของตัวเอง
- **เบา · Setup & permissions → Channels / Discord roles**: แสดงรายการทั้งหมดโดยไม่แบ่งหน้า (S1 หน้าสูง 7,425px และ 12,051px)
- **เบา · ข้อความภายในหลุดถึงผู้ใช้**: Autoresponders บอกให้ตั้ง `PRISM_MEMBER_MESSAGE_CONTENT=true`, Music พูดถึง `PRISM_MUSIC_GUILD_IDS` และ `PRISM_MUSIC_DATABASE_URL` ซึ่งแอดมินเซิร์ฟเวอร์ทำเองไม่ได้
- **เบา · `/dashboard`**: ชื่อเซิร์ฟเวอร์ซ้ำกันแยกไม่ออก (7 อันชื่อ "CODEX's server", 5 อันชื่อ "blurdec's server", 4 อันชื่อ hsk) ไม่มีรูปหรือ ID ให้ดู · ปุ่มภาษา EN มีสองที่ (header และแถวบัญชี)
- ใช้งานได้: เมนูมือถือ, Search dashboard (พิมพ์ "ticket" ได้ Tickets/Ticket analytics), ช่องค้นหาเซิร์ฟเวอร์ ("hsk" → 4 of 41), Try again · ไม่พบปุ่มที่ไม่มี handler, ไม่มี console error, ไม่มีหน้าล้นแนวนอนทั้งสองขนาดจอ

### S1

- Overview › Summary: **หนัก (สุ่ม)** "We couldn't load server data from the database" ครั้งแรกที่เปิด
- Setup & permissions › Permissions: แจ้ง "Discord did not return Prism's roles" ในรอบแรก (สุ่ม)
- Protection › Anti-nuke, Honeypot: **หนัก (สุ่ม)** 502 (`/api/dashboard/anti-nuke`, `/honeypot`)
- Cases & actions › Cases: **หนัก (สุ่ม)** ทั้งหน้ากลายเป็นข้อความ rate limit ตามด้านบน
- Welcome & goodbye › Goodbye, Welcome DM: **หนัก (สุ่ม)** 502 รอบแรก เปิดซ้ำแล้วได้
- Roles › Button roles, Reaction roles · Verification · Tickets › Tickets · Levels: **หนัก (สุ่ม)** โหลดไม่ขึ้นตอนตรวจมือถือ
- Events & polls › Suggestions: ส่วน Forms 502 (`/api/dashboard/forms`)
- Message tools › Sticky: **หนัก (สุ่ม)** 502 `{"error":"Could not load sticky messages. Try again."}`
- Live alerts: "Prism couldn't list channels right now, so enter the ID by hand" (ช่องเลือกช่องกลายเป็นช่องพิมพ์ ID)
- Prism Club (มือถือ): คำหักกลางคำ ตามด้านบน

### S2

- Protection › Anti-spam: **กลาง** กล่องแดง "Add Prism to this server and give its Discord role the Manage Server permission." ทั้งที่ติดตั้งแล้ว ควรบอกแค่ว่าขาดสิทธิ์ Manage Server
- Verification: **หนัก (สุ่ม)** "Could not load Discord roles. Check that Prism is installed." จริง ๆ คือ `/api/dashboard/button-roles` ตอบ 503 ข้อความจึงพาไปผิดทาง
- Tickets › Tickets · Announcements › Shop status: **หนัก (สุ่ม)** โหลดไม่ขึ้น
- ข้อความเตือนสิทธิ์ที่ถูกต้อง (ไม่ใช่บั๊ก): Events ต้องการ Create/Manage Events, Chambers ต้องการ Manage Channels + Move Members, Auto delete ต้องการ Manage Messages

### S3

- Server logs · Welcome & goodbye › Welcome, Goodbye · Roles › Button roles, Reaction roles · Verification · Tickets › Tickets · Levels · Announcements › Shop status · Message tools › Scheduled, Sticky, Auto delete, Starboard · Guides › Discord FAQ: **หนัก (สุ่ม)** โหลดไม่ขึ้นตอนเปิดติดกัน (S3 เจอบ่อยที่สุด) เปิดซ้ำทีหลังแล้วโหลดได้ (Shop status ตรวจซ้ำแล้ว)
- Events & polls › Suggestions: **กลาง** "Add Prism to this server, then refresh." ทั้งที่ติดตั้งแล้ว
- Setup & permissions › Permissions: แจ้ง Prism's role อยู่ต่ำกว่า 66 role ที่มอบให้ได้ (ข้อมูลจริง ไม่ใช่บั๊ก)

<a id="dashboard-fixes-2026-12-08"></a>

## 8 ธันวาคม 2026 · แก้ปัญหาแดชบอร์ดจากการไล่ตรวจ 51 แท็บ และ scheduler ของงานตามเวลา

ตรวจด้วย stack ในเครื่อง (`apps/web/scripts/local/`: Postgres 16 + fake Discord + session cookie) ไม่ได้แตะ Production หรือ Discord จริง

| เรื่อง | ก่อน | หลัง | ไฟล์ |
| --- | --- | --- | --- |
| งานตามเวลา (giveaway, scheduled/`/remind`, auto delete, shop status, counters, invite pruning, คิว live alerts, YouTube) | ทำงานเฉพาะตอน Member Worker เรียก community-tick ทุกนาที Production ไม่มี Worker จึงไม่ทำงานเลย | GitHub Action เรียกทุก 5 นาที ยืนยันด้วย GitHub OIDC (ไม่มี secret) · รับ `CRON_SECRET` ≥32 ตัวได้ · Worker ยังเรียกทุกนาทีได้เหมือนเดิม · readiness แสดง "Timed jobs every 5 minutes (scheduled GitHub Action)" · `schedulerConfigured` เป็นจริงบน Production | `.github/workflows/community-tick.yml`, `lib/community/scheduler-auth.ts`, `app/api/webhooks/community-tick/route.ts`, `lib/dashboard/readiness.ts`, `lib/notifications/config.ts` |
| ช่อง member ID | พิมพ์ snowflake เอง 8 จุด | `MemberPicker` ค้นชื่อ (Discord member search, prefix ของ username/nickname) หรือวาง ID/mention · ล้างค่าเมื่อฟอร์ม reset · บล็อก submit ถ้าพิมพ์ชื่อแต่ไม่ได้เลือก · API `GET /api/dashboard/members?guildId&query[&module]` (module = Prism Manager module ของหน้า, ไม่มี = ต้องมี Manage Server) | `components/dashboard/member-picker.tsx`, `lib/dashboard/members.ts`, `app/api/dashboard/members/route.ts` |
| Safety ตอบ 400 | "Check the highlighted settings" แต่ไม่มีอะไรไฮไลต์ | `safetyProblem()` บอกช่องและวิธีแก้ | `lib/safety/settings.ts`, `app/api/dashboard/safety/route.ts` |
| รายการยาว (roles/channels) | ถูกตัดที่ ~5 รายการ | >8 รายการมีช่องค้นหา (`useListFilter`) สูงสุด `max-h-80` เลื่อนได้ | `components/dashboard/form-kit.tsx`, `safety-editor.tsx` |
| Music | Save เปิด/ปิดแล้วแผงคิวไม่เปลี่ยนจนรีโหลด | แผงคิวผูก key กับ `musicEnabled` | `app/(server)/dashboard/[guildId]/page.tsx` |
| Twitch ที่ยังไม่มี credential | บอกว่าบันทึกได้ แต่ Save ได้ 503 | บอกว่าเพิ่มไม่ได้ ปิด Save บอกตัวแปรที่ต้องตั้ง | `components/dashboard/notification-editor.tsx` |
| เลย์เอาต์ | ชื่อบัญชีถูกบีบ, Slowmode แคบ | ปุ่ม Sign out แบบไอคอน, grid 2 คอลัมน์ | `dashboard-shell.tsx`, `server-tools-panel.tsx` |
| Guides → Commands | "อยู่ใน roadmap" ทุกคำสั่ง Beta | อธิบายว่า Beta = ยังไม่ได้ตรวจในเซิร์ฟเวอร์จริง เพิ่ม `/setup` | `components/commands/*` |

| รายการ | ตรวจแบบ | ผล |
| --- | --- | --- |
| typecheck, lint, unit 220, integration 134, build | local | PASS |
| 51 แท็บ × 1440/390px | local Chromium + fake Discord | PASS (200, ไม่มี JS error, ไม่ล้นจอ) |
| กรอกฟอร์มและกด Save ในแท็บที่แก้ | local Chromium + fake Discord | PASS |
| Vercel deploy `1c831eb`, `e429a99` | Production | READY · `/api/dashboard/members` 401 เมื่อไม่ล็อกอิน · community-tick 401 กับ JWT ปลอม |
| GitHub Action community-tick | GitHub Actions (`workflow_dispatch`) → Production | PASS: run `48004282134` ตอบ 200 ทุกงานทำงาน · รอบ `schedule` อัตโนมัติยังไม่เห็นใน 27 นาทีแรก |
| ทดสอบกับ Discord จริง | — | NOT CONFIGURED: ยังไม่ได้ทดสอบ live |

<a id="planned-commands-2026-12-05"></a>

## 5 ธันวาคม 2026 · คำสั่งที่ค้างในแผน

- Shards: `tools-runtime.ts` (`pay`, `leaderboard`, `history`, `slots`, `startBlackjack`, `blackjackButton`), `tools-db.ts` (`transferShards`, `readShardLeaders`), `blackjack.ts` (สำรับจาก HMAC, ปุ่มลงลายเซ็น `prism:bj:<hit|stand>:<round>:<bet>:<taken>:<sig>`) · ปุ่ม blackjack ตอบด้วย type 6 แล้วแก้ข้อความเดิม (`handler.ts`) · `MessageBody.components` รับรายการว่างเพื่อลบปุ่ม
- เพลง: `lib/music/commands.ts` (`volume`, `join`, `leave`) · worker `index.ts` (`join`, `leaveWhenIdle`, volume แบบค่าตรง) · migration `20261205000900_prism_music_join.sql` **ยังไม่ได้รันบน Production**
- `/purge`: `mod-commands.ts` (`parsePurgeCommand`, `purgeTargets`), `mod-commands-server.ts` (`handlePurge`, audit `purge.messages`)
- `/ticket`: `tickets.ts` (`ticketCommand`), `runtime.ts` (`handleTicketCommand`), `database.ts` (`ticketForChannel`) · `CommandSettings` รวม `tickets` และ `app/api/dashboard/tickets` sync คำสั่งตอน Save
- เทสต์ใหม่: `blackjack.test.ts`, `economy-commands.test.ts` และเพิ่มใน `mod-commands.integration.ts`

<a id="short-commands-2026-12-05"></a>

## 5 ธันวาคม 2026 · คำสั่งสั้น

- `lib/discord/short-commands.ts`: `toShortCommands()` แตก subcommand ของ `music` และ `shards` เป็นคำสั่งระดับบน และเปลี่ยนชื่อ `prism-status`→`status`, `warnings`→`warns`, `chamber`→`voice` · `expandShortCommand()` ถูกเรียกใน `handleInteraction` หลัง JSON.parse เพื่อแปลงกลับเป็นรูปภายใน (`data.name` = กลุ่ม, `options[0]` = subcommand) · ใช้ `Object.hasOwn` กันชื่ออย่าง `toString`
- `reservedCommandNames` รวม `shortCommandNames` · global script ลงทะเบียน `/status`
- เทสต์: `tests/short-commands.test.ts` และปรับ `mod-commands.integration.ts`, `music.integration.ts`

<a id="slash-only-single-stack-2026-12-05"></a>

## 5 ธันวาคม 2026 · Slash commands อย่างเดียว, ลบชื่อบอทเดิม, รวม Worker เป็น stack เดียว

- Worker: `src/commands.ts` ไม่มี `parseCommand`/`prefix` แล้ว, `readMusicQueueUrl` บังคับมีค่า · `src/index.ts` ลบ `MessageCreate`/`handleMessage`, intents เหลือ `Guilds` + `GuildVoiceStates` · `musicQueueEmbed` ไม่รับ prefix · ลบ `musicRequestEmbed` (ใช้เฉพาะ prefix reply)
- Web: `components/commands/catalog.ts` เหลือเฉพาะ `/music *` · `lib/discord/handler.ts` ไม่รับ คำสั่ง status เดิม และ ปุ่ม status เดิม (ตอบ unsupported) · `lib/notifications/config.ts` `schedulerConfigured` = `CRON_SECRET` หรือ relay token ≥ 32 ตัว
- ใหม่: `apps/voice-worker/setup.sh`, `apps/web/scripts/register-global-commands.mjs` (PUT global commands ทับทั้งหมด ไม่แตะ guild commands)
- Vercel: ตัวแปร site URL ชื่อเก่า ไม่มีโค้ดอ่านแล้ว (ค่า default ใน `lib/site-metadata.ts` เป็น URL เดียวกัน, status ใช้ `STATUS_WEB_ORIGIN`) ลบได้

<a id="moodenglink-2026-12-05"></a>

## 5 ธันวาคม 2026 · Music Worker ใช้ Moodenglink แทน Shoukaku

- `src/lavalink.ts`: `resolveTrack` ใช้ `node.rest.loadTracks` (ตรวจรูปข้อมูลจาก node เอง), `playerTrack()` สร้าง Track ที่มี `userData.prismRequestId`, `closeLavalink` เรียก `node.destroy()`
- `src/index.ts`:
  - `new Moodenglink({ send: guild.shard.send, autoPlay/autoMove/autoResume false, voiceReconnectTries 0, playerBehavior ปิดทั้งหมด })` และ `lavalink.init(clientId)` ตอน ClientReady
  - voice packet ส่งผ่าน `client.on(Events.Raw)` → `updateVoiceState` · `connect()` รอ voice packet ครบภายใน 12 วินาทีแทน `joinVoiceChannel` ถ้าไม่ครบจะ destroy แล้วตอบ connectFailed เหมือนเดิม
  - event: `trackEnd`/`trackStuck`/`socketClosed` (ระดับ manager จับคู่ session ด้วย `player`) · `nodeConnect` + ค่า `resumed` จาก READY ผ่าน `nodeRaw` · `nodeDisconnect` · `nodeDestroy` → addNode ใหม่หลัง 15 วินาที
- จุดที่ต่างจากเดิม: ถ้า Lavalink session ไม่ resume, client จะพยายามคืนสถานะ player เองก่อนที่ Prism จะสั่งปิด session ตามเดิม (ผลสุดท้ายเหมือนเดิม: ปิด session)
- ทดสอบกับ Lavalink 4.2.2 ในเครื่องแล้ว (ยกเว้น SoundCloud ที่ network บล็อก) ยังไม่ได้ทดสอบเสียงในห้อง Discord จริง ต้อง deploy worker รุ่นนี้ก่อนทดสอบ

<a id="backup-live-alerts-2026-12-05"></a>

## 5 ธันวาคม 2026 · Backup รวม Live alerts

- `lib/dashboard/backup.ts`: `LiveAlertBackup` = `{ platform, source, channelId, template, uploads, broadcasterId }` (Twitch มี broadcasterId ตัวเลข, แพลตฟอร์มอื่นเป็น `null`) · `parseLiveAlertsBackup` ตรวจทีละบัญชี ไม่ซ้ำ ไม่เกิน 5 ต่อแพลตฟอร์ม · `buildBackup(..., liveAlerts[])` ตัดบัญชีที่เสียออก · `planRestore` ตรวจเฉพาะ `channelId` ของ live alerts (ชื่อ TikTok หรือ Twitch ID ที่เป็นตัวเลขจึงไม่ถูกนับเป็นห้องที่หายไป)
- `app/api/dashboard/backup/route.ts`: export อ่าน `prism_notifications.twitch_rules` และ `external_rules` · restore ใส่ `enabled = false` ด้วย `insert ... where count < 5 on conflict do nothing` ใน transaction เดียวกัน ตอบ `liveAlerts: { added, notAdded }` และรวมไว้ใน `notice` · audit `settings.restore` มีจำนวนที่เพิ่ม/ไม่ได้เพิ่ม
- เปิดใช้งาน: ผู้ใช้กดเปิดในหน้า Live alerts → `PUT /api/notifications` เดิมตรวจห้องและสมัคร Twitch EventSub / ตั้งรอบ YouTube
- เทสต์: `tests/backup.integration.ts` 2 ข้อใหม่ (parser และ restore จริงบน Postgres: เพิ่มแบบพัก, ไม่แตะบัญชีเดิม, เพดาน 5, กู้ซ้ำไม่เพิ่ม, export ไม่มีสถานะเปิด/ปิด)

<a id="rays-embed-2026-12-05"></a>

## 5 ธันวาคม 2026 · Rays ตอบเป็น embed

- `Autoresponder` มีฟิลด์ `replyStyle` (`text` | `embed`), `embedTitle` (≤256, ว่างได้), `embedColor` (`#rrggbb`)
- parser รับเป็นกลุ่ม: 7 คีย์เดิม, +4 คีย์เงื่อนไข, +3 คีย์ style แต่ละกลุ่มต้องมีครบหรือไม่มีเลย ถ้าไม่มีกลุ่ม style จะได้ `text` / `''` / `#a78bfa`
- `handleMessageEvent` ใน `lib/community/runtime.ts` ส่ง `embeds: [{ title?, description, color }]` แทน `content` เมื่อเป็น embed ส่วน `allowed_mentions`, `message_reference` และ nonce เหมือนเดิม
- แดชบอร์ด: `components/dashboard/automation-panel.tsx` ขั้น "Then" (select + TextField + `<input type="color">` แบบเดียวกับ greeting-editor)
- เทสต์: `tests/automation-flow.test.ts` (parser) และ `tests/community.integration.ts` (payload ที่ส่งไป Discord แบบ mock)
- ยังไม่ได้ทดสอบในกิลด์จริง

<a id="gap-audit-2026-12-05"></a>

## 5 ธันวาคม 2026 · Complete feature gap audit (รอบ 1)

- Matrix รายเมนูและรายการ env: [FEATURE-MATRIX-2026-12-05.md](FEATURE-MATRIX-2026-12-05.md)
- **Rays**:
  - `Autoresponder` มีฟิลด์ `enabled`, `ignoredChannelIds`, `requiredRoleIds`, `ignoredRoleIds` และ match `ends`
  - parser รับทั้งรูปแบบเดิม 7 คีย์และรูปแบบใหม่ 11 คีย์
  - ฟังก์ชัน `triggerHits` / `ruleApplies` ใช้ร่วมกันระหว่างตัวทดสอบในแดชบอร์ดกับ runtime
  - worker `matchTrigger` รับบทบาทของผู้ส่ง และ `readMessageRules` รับรายการเงื่อนไขที่ไม่มี (จาก dashboard รุ่นเก่า)
- ถัดไป:
  - deploy worker
  - ตั้ง env ตาม matrix
  - ทดสอบในกิลด์จริงตามลำดับ: A → W → S → M → K
  - ทำ competitor research จากเซสชันที่เข้าถึงเว็บของคู่แข่งได้

<a id="reconcile-2026-12-05"></a>

## 5 ธันวาคม 2026 · Reconcile migration, AI community summary

- **Production DB**: apply แล้วผ่าน Supabase MCP ตามลำดับ `prism_greetings_last_delivery`, `prism_foreign_key_indexes`, `prism_card_trades_and_forms`, `prism_youtube_uploads`, `prism_music_dashboard` (เนื้อหาเหมือนไฟล์ใน repo ตัดคอมเมนต์และ `begin/commit` ออก) · ประวัติบน Prod ใช้เวอร์ชันตามเวลาที่ apply จึงเทียบด้วยชื่อ ไม่ใช่เวอร์ชัน
- บน Prod มี migration ที่ไม่มีไฟล์ใน repo: `prism_private_dashboard_compatibility`, `prism_authenticated_embeds` (ไฟล์ใน repo ชื่อ `prism_embeds`), `prism_scheduled_announcements` ยังไม่ได้สร้างไฟล์ย้อนหลัง เพราะห้ามแก้ไฟล์เก่าและไม่มีเนื้อ SQL ต้นฉบับ
- **AI summary**: `lib/community/ai-summary.ts` (prompt, ตรวจ input/output), `lib/community/ai-summary-server.ts` (อ่านตัวเลขรวม, cooldown, เรียก `generateText` ของแพ็กเกจ `ai`), `app/api/dashboard/summary/route.ts`, `components/dashboard/community-summary.tsx` บน Overview
  - ถ้า OIDC ของโปรเจกต์ Vercel ปิดอยู่ จะตอบ 502 "AI service did not return a summary" ให้เปิด OIDC หรือใส่ `AI_GATEWAY_API_KEY`
- **ยังค้าง (ต้องใช้เจ้าของ)**:
  - เครื่องสำหรับ Member Worker + Music Worker + Lavalink พร้อม token
  - env ที่ขาดบน Vercel (`PRISM_MEMBER_EVENTS_TOKEN`, `PRISM_SHARD_STATUS_TOKEN`, `CRON_SECRET`, Twitch, YouTube, TikTok relay)
  - ทดสอบในกิลด์จริง

<a id="round4-2026-12-05"></a>

## 5 ธันวาคม 2026 · YouTube uploads, Music dashboard, Playlists, Automation builder, Control center

- **Owner action**: apply `20261205000600`, `20261205000700`, `20261205000800` ใน Supabase ตามลำดับ (`apply_migration` ถูกปฏิเสธในเซสชันนี้) แล้ว deploy `apps/voice-worker` ใหม่
- **YouTube uploads**: `external_rules.uploads` (เฉพาะ YouTube) · `lib/notifications/youtube.ts` `pollUploads` อ่าน uploads playlist (`UU…`) เลือกคลิปที่ไม่ใช่ไลฟ์ อายุไม่เกิน 2 ชม. · event id ขึ้นต้น `up-` ใช้ template "อัปโหลดวิดีโอใหม่" · ถ้าคอลัมน์ยังไม่มี โค้ดอ่าน/บันทึกแบบเดิม (error 42703) และตอบ 503 `uploads_unavailable` เมื่อเปิด uploads
- **Music dashboard**: `app/api/dashboard/music` (Manage Server เท่านั้น) insert ลง `prism.music_commands` origin `dashboard` แล้วรอผลจาก Worker ไม่เกิน 15 วิ ถ้าไม่มี Worker รับ คำสั่งหมดอายุ · Worker `handle(..., remote)` เช็ก ManageGuild และใช้ห้องเสียงของ session เดิมเท่านั้น ตอบ snapshot คิวเป็น JSON
- **Playlists**: `prism.music_playlists` (RLS เปิด, revoke) · audit `music.playlist_saved/deleted`
- **Automation builder**: `lib/community/automation-flow.ts` (`simulateAutoresponders`, `moveItem`) และ `components/dashboard/automation-panel.tsx` ไม่เปลี่ยนรูปแบบข้อมูลที่บันทึก
- **Control center**: ใช้ Overview + Readiness report เดิม เพิ่มโมดูล Forms ใน `lib/dashboard/readiness.ts` (ลิงก์ไปหน้า Suggestions)
- ตรวจ: lint, tsc, build · unit 198/198 · integration 126/126 กับ Postgres ในเครื่องหลัง apply migration ทั้งหมด · worker 44/44 · ยังไม่ได้ทดสอบกับ Discord/YouTube จริง
- Backup: `lib/dashboard/backup.ts` เพิ่ม entry `greetings` (สูงสุด 3 ข้อความ ชนิดละ 1) และล้าง `panelChannelId/panelMessageId` ของ Forms เมื่อ restore ข้ามเซิร์ฟเวอร์ · route restore ใช้ transaction เดียว
- งานถัดไป: apply migration, deploy worker, ทดสอบในกิลด์จริง, AI summary (รอเลือก provider)

<a id="dashboard-language"></a>

## 5 ธันวาคม 2026 · ปุ่มภาษาใน Dashboard

- ใช้ LanguageToggle ร่วมกันระหว่าง Navbar และแถวบัญชี Dashboard ปุ่มในแถวบัญชีไม่มีกรอบ มีพื้นที่กดอย่างน้อย 44 × 44 px คุกกี้ `prism-language` เก็บค่าทั้งสองส่วน
- หน้าเลือกเซิร์ฟเวอร์และหน้าจัดการรายเซิร์ฟเวอร์อ่านค่าภาษาเดียวกัน ฟอร์มและชื่อหมวดที่ยังมีเฉพาะภาษาอังกฤษจะแสดงภาษาอังกฤษ
- ตรวจ TypeScript, ESLint, Production Build, unit 194 รายการ และ Chromium ด้วยเซสชันทดสอบบนเครื่องที่ 320, 390 และ 1440 px ยืนยันการกดด้วยคีย์บอร์ด ตำแหน่งข้าง Sign out การอยู่หมวดเดิม และการจำภาษาหลังรีโหลดและข้ามหน้า
- หลัง Vercel ปล่อยจาก `main` ให้ตรวจการสลับภาษาในเมนูมือถือด้วยบัญชี Discord จริงที่มีสิทธิ์จัดการเซิร์ฟเวอร์

<a id="trades-forms-2026-12-05"></a>

## 5 ธันวาคม 2026 · Card trading และ Forms builder

- **Migration** `20261205000600_prism_card_trades_and_forms.sql`: `prism.card_trades` และ `prism_community.form_submissions` เปิด RLS ไม่มี policy และ revoke จาก anon/authenticated ยังไม่ได้ apply บน Prod (`apply_migration` ถูกปฏิเสธในเซสชันนี้)
- **Card trading** (ต่อจาก `/cards` เดิม):
  - `lib/cards/discord.ts`: subcommand `trade` (member, give, want, shards), `tradeOfferMessage`, `parseTradeButton` custom_id `prism:trade:<accept|decline>:<id>` ไม่ต้องลงลายเซ็น เพราะสิทธิ์ตัดสินจากแถวในฐานข้อมูล
  - `lib/community/tools-db.ts`: `createCardTrade` (idempotency key = interaction id) และ `decideCardTrade` (`for update` บนแถว trade, ล็อก wallet ตามลำดับ ID กัน deadlock, ย้าย `user_cards` 1 แถวต่อฝั่ง, ledger `card_trade` สองแถว)
  - `lib/community/tools-runtime.ts`: `cardTradeOffer` โพสต์ข้อเสนอด้วย nonce ถ้าโพสต์ไม่ได้จะยกเลิก; `handleTradeButton` แก้ข้อความข้อเสนอให้ไม่มีปุ่มหลังตัดสิน
  - route interactions เพิ่ม prefix `prism:trade:` เข้าเส้นทาง community component เดิม (defer แบบ ephemeral)
- **Forms** (แยกจาก Suggestions เพราะคำถามกำหนดเองและตรวจใน Discord):
  - นิยามฟอร์มเก็บใน `settings_json.forms` (โมดูล community ใหม่ `forms`, ผ่าน `parseForms`) Backup/restore รวมโมดูลนี้อัตโนมัติ
  - `lib/community/forms.ts`: ตัวตรวจ, Modal (type 18 label + text input), ข้อความตรวจ
  - `lib/community/forms-server.ts`: `openForm` (handler รอได้ 2.2 วินาทีเพราะ Modal ต้องเป็นคำตอบแรก), `finishForm` (ส่งคำตอบ, อนุมัติ/ปฏิเสธ), `publishFormPanel`, `saveFormPanel`
  - `app/api/dashboard/forms/route.ts`: GET/PATCH/POST(publish) ใช้ `authorize(..., 'community')`; PATCH ไม่เชื่อ panel ID จากเบราว์เซอร์ ตรวจห้องตรวจและบทบาทที่ให้
  - UI: `components/dashboard/forms-panel.tsx` แสดงใต้ Suggestions ไม่เพิ่มเมนูใหม่
- **เทสต์ใหม่**: `card-trades.integration.ts`, `forms.integration.ts`, เทสต์ interaction ของปุ่มฟอร์ม
  - Postgres ในเครื่องต้องมี `prism.cards`, `prism.user_cards`, `prism.wallets`, `prism.transactions` ตามคอลัมน์ Prod ก่อนรัน migration
- **AI community summary** (ยังไม่ทำ): สรุปรายวัน/รายสัปดาห์ให้ทีมงาน เช่น หัวข้อที่คุยกันมาก คำถามที่ยังไม่มีคนตอบ แนวโน้มเคสและทิกเก็ต ต้องเลือก provider และตั้ง API key ผ่าน env ก่อน

<a id="audit-followups-2026-12-05"></a>

## 5 ธันวาคม 2026 · งานค้างจาก audit: Role menu, Backup, Ticket reopen/rating/SLA

- **Role menu**: ต่อจาก `lib/discord/button-roles.ts` ไม่ได้สร้างระบบใหม่
  - `roleMenuComponents()` สร้าง string select
  - custom_id มีรูปแบบ `prism:menu:<guild>:<m|s>:<sig>` โดยลายเซ็นครอบรายการ role ID ที่เรียงแล้ว
  - `verifyRoleMenu()` อ่านรายการตัวเลือกจาก `payload.message` แล้วตรวจลายเซ็น
  - `changeMenuRoles()` เพิ่มบทบาทที่เลือก และถอดบทบาทในเมนูที่ไม่ได้เลือก ใช้เฉพาะบทบาทที่ `eligibleButtonRoles` ยังอนุญาต และส่งทีละคำขอ
  - Handler: `componentType 3` + `prism:menu:` → defer แบบ ephemeral แล้ว edit ข้อความผลลัพธ์ (mention บทบาทโดยไม่ ping)
  - Route `POST /api/dashboard/button-roles` รับ `{ kind: 'menu', roleIds, multi }`
- **Backup**: `lib/dashboard/backup.ts` + `app/api/dashboard/backup/route.ts`
  - GET ส่งออกไฟล์ ส่วน POST ใช้ restore
  - restore ได้ 3 ครั้งต่อนาที รับไฟล์ได้สูงสุด 256 KB และต้องมีสิทธิ์ admin
  - การเช็กว่า ID มีอยู่จริงในเซิร์ฟเวอร์ข้ามคีย์ `panelMessageId` และ `trustedUserIds`
  - ถ้า restore ข้ามเซิร์ฟเวอร์ ระบบล้าง `panelChannelId/panelMessageId` ของ tickets
  - restore จะ merge เฉพาะโมดูลที่ผ่านด้วย `||` โมดูลอื่นในเซิร์ฟเวอร์ไม่ถูกแตะ
- **Tickets** (`lib/community/tickets.ts`, `runtime.ts`, `database.ts`):
  - `reopenTicket()` ใช้ `not exists` ร่วมกับ index เปิดได้คนละ 1 ใบ ถ้า Discord ไม่ยอมเปิดห้อง ระบบปิดทิกเก็ตกลับ
  - `saveTranscript` เปลี่ยนเป็น upsert
  - Rating ส่ง DM ด้วย `ticketRatingPayload()`
    - custom_id `prism:ticket:rate:<guild>:<ticket>:<1-5>:<sig>` ผูกกับเจ้าของ แต่คะแนนไม่ได้อยู่ในลายเซ็น เพราะเจ้าของเลือกคะแนนไหนก็ได้
    - route รับปุ่มจาก DM ก่อน `readInteractionContext`
    - `rateTicket()` บันทึก `ticket.rated` ครั้งเดียว (ถ้ากดพร้อมกันสองครั้งพอดีอาจได้ 2 แถว เป็นข้อจำกัดที่ยอมรับได้)
  - SLA ใน `lib/dashboard/ticket-insights.ts`:
    - median เวลาจากเปิดถึงเหตุการณ์ `ticket.claimed` แรก
    - จำนวน open ที่เกิน 24 ชม.
    - ค่าเฉลี่ยคะแนนในช่วงเวลาที่เลือก
- **เทสต์ใหม่**: `role-menus.integration.ts`, `backup.integration.ts`, `ticket-lifecycle.integration.ts` และเทสต์ interaction ของ role menu
  - Postgres ในเครื่องต้องมีตาราง `prism.tickets` และ `prism.member_levels` แบบฐาน (คอลัมน์ตาม Prod) ก่อนรัน migration `20261203000700`

<a id="full-audit-2026-12-05"></a>

## 5 ธันวาคม 2026 · Full audit, /warn, ลงโทษอัตโนมัติ, ทดสอบแจ้งเตือนไลฟ์

- รายงาน audit พร้อมหลักฐานและรายการที่ตรวจไม่ได้อยู่ที่ [AUDIT-2026-12-05.md](AUDIT-2026-12-05.md)
- **Region**: `apps/web/vercel.json` กำหนด `regions: ["icn1"]` (Root Directory ของ Vercel คือ `apps/web`) ก่อนแก้ Function อยู่ iad1 และ DB อยู่โซล `/api/status` วัด DB ได้ 1437ms ถ้าย้าย Supabase ต้องแก้ไฟล์นี้ด้วย หลัง deploy `612d62f` วัด Prod `/api/status` ได้ supabase-db 71ms (เดิม 1437ms) และ x-vercel-id เป็น `iad1::icn1`
- **Warn**: `lib/safety/warn-server.ts` → `issueWarning()` ใช้ทั้งใน `POST /api/dashboard/cases` และ `/warn`
  - ตรวจ Timeout Members, ลำดับยศ, Protected roles และเป้าหมายต้องห้าม (ตัวเอง, เจ้าของ, Prism)
  - DM ใช้ nonce
  - คำเตือนเดียวกันภายใน 120 วินาทีถูกบันทึกครั้งเดียว
- **คำสั่ง**: `/warn member reason [dm]` และ `/warnings member` อยู่ใน `moderationCommands` (`lib/safety/mod-commands.ts`) ลงทะเบียนเมื่อเปิด `modCommands` และชื่อทั้งสองถูกสงวนจาก custom commands แล้ว `/warnings` ตรวจ `MODERATE_MEMBERS` ซ้ำฝั่งเซิร์ฟเวอร์
- **ลงโทษอัตโนมัติ**: `settings_json.warnEscalation = { enabled, warnings 2–10, windowDays 1–90, action timeout|kick|ban, timeoutMinutes }`
  - บันทึกผ่าน `PATCH /api/dashboard/safety` (module `warnEscalation`) ต้องมี Manage Server และ Prism ต้องมีสิทธิ์ของ action นั้น
  - ทำงานเมื่อนับคำเตือนในช่วงเวลาได้**เท่ากับ**จำนวนที่ตั้งพอดี จึงไม่ลงโทษซ้ำทุกครั้งหลังจากนั้น
  - เรียก `changeDiscordResource` ด้วย actor เป็นผู้เตือน และบันทึกเคสด้วย `source: 'escalation'`
  - ถ้าสิทธิ์ไม่พอ ระบบตอบเหตุผลกลับไป ไม่ล้มเงียบ
- **ทดสอบแจ้งเตือนไลฟ์**: `POST /api/notifications?guildId&platform&source` (`lib/notifications/test-alert.ts`)
  - ต้องมี session และ origin เดียวกัน จำกัด 3 ครั้งต่อนาที
  - ใช้เฉพาะบัญชีที่บันทึกแล้ว และตรวจสิทธิ์ห้องก่อนส่ง
  - nonce เดิมภายในนาทีเดียวกัน ผู้ใช้ไม่ต้องตั้ง provider key ก่อน
- **เทสต์ใหม่**:
  - `tests/warn-escalation.integration.ts` และ `tests/live-alert-test.integration.ts` ใช้ Postgres จริง ข้ามถ้าไม่มี `PRISM_TEST_DATABASE_URL`
  - การตั้ง Postgres ในเครื่อง: สร้างตาราง `prism.guilds` และ `prism.audit_logs` ตาม Prod ก่อน (สคีมาฐานไม่อยู่ใน migrations) แล้ว apply migrations
- **ข้อจำกัด**:
  - ยังไม่ทดสอบในกิลด์จริงและยังไม่ถ่ายภาพหน้าจอ เพราะแดชบอร์ดอยู่หลัง login
  - บล็อก Automatic punishment ใช้ component และ class เดิมของแผง Cases

<a id="prism-music-design-preview"></a>

## 5 ธันวาคม 2026 · Prism Music ใน Discord

- `/setup` สร้างหมวด Prism Music ห้อง `#prism-music` และห้องเสียง โพสต์แผงที่อัปเดตตามคิว ใช้ advisory lock และ nonce กันการโพสต์ซ้ำ คงแบนเนอร์ Prism และการ์ดยืนยันเพลงแยกใน Discord
- แถวควบคุมมี Stop, Previous, Pause/Resume, Next และ Shuffle แยกระดับเสียง −10/+10 ไว้อีกแถว ย้อนเพลงด้วยประวัติคิวไม่เกิน 20 รายการ Shuffle ใช้สิทธิ์ Manage Server ตามเดิม และ Volume จำกัด 0–100%
- ปุ่มใช้ Discord HTTP Interactions แบบ defer และคิว PostgreSQL ของ `/music` บน main Worker ตรวจห้องข้อความ ตัวระบุแผง เพลงปัจจุบัน และสิทธิ์ในห้องเสียงก่อนแตะ Lavalink ใช้ interaction ID ของคิวเดิมกันประมวลผลซ้ำ ต้องลง migration `20261205000400_prism_music_panel_controls.sql` หลัง migration ของ `/music`
- ไอคอนเป็น Lucide PNG ที่อัปโหลดให้ Discord App ผ่านสคริปต์เมื่อได้รับอนุมัติ หากยังไม่ได้ตั้ง ID จะใช้ชื่อปุ่มแทน [วิธีเปิดใช้](../apps/voice-worker/README.md#discord-music-panel-controls)
- ตรวจ Voice Worker 45 เทสต์ เว็บเฉพาะ Music, Interactions และ Setup 28 เทสต์ พร้อม TypeScript และ lint ผ่าน ตรวจ migration และ RLS ใน PGlite ตรวจภาพ 320, 390 และ 1200 px ด้วย Chromium จาก payload ปุ่มจริงและข้อมูลเพลงตัวอย่าง
- รุ่นถัดมาย้ายปุ่มขนส่งเพลง ระดับเสียง และลิงก์ห้องเสียงไปอยู่ใน Components V2 Container เดียวกับเพลงและแบนเนอร์ `/setup` โพสต์ Container โดยตรง และ Worker รองรับการอัปเดตทั้งการ์ดเก่าที่มี footer marker กับการ์ดใหม่ที่มี Text Display marker โดยตรวจเจ้าของข้อความก่อนแก้
- เพิ่มปุ่ม EN/TH ข้างเมนูบน Navbar สาธารณะ คุกกี้ `prism-language` ใช้เลือกข้อความเดิมที่แปลไว้ ปรับภาษาเอกสารและ Open Graph ตามภาษาที่เลือก รักษา canonical เดิมและเริ่มต้นอังกฤษ พื้นที่ตั้งค่าเซิร์ฟเวอร์รายกิลด์และเนื้อหาคู่มือที่มีเฉพาะอังกฤษยังใช้ข้อความเดิม
- เจ้าของอนุมัติปล่อยรุ่นนี้ ปุ่ม EN/TH ใช้กรอบ โฟกัส และเอฟเฟกต์ร่วมกับ Navbar และคงพื้นที่กดอย่างน้อย 44 px บนมือถือ ตรวจ lint, TypeScript, Production Build และเทสต์เว็บ/Worker ในเครื่องก่อน push
- ใช้ Supabase Production ลง `20261205000300_prism_music_commands.sql` และ `20261205000400_prism_music_panel_controls.sql` แล้ว ตรวจ constraint สำหรับ Previous/Volume และยืนยันว่าเปิด RLS และปิดสิทธิ์ anon/authenticated
- เว็บปล่อยผ่าน Vercel Git integration บน `main` ฝั่ง Discord ยังต้องเชื่อมโฮสต์ Music Worker และตั้ง `PRISM_MUSIC_DATABASE_URL` และ `PRISM_MUSIC_GUILD_IDS` ให้ตรงกับเว็บ จากนั้นลงทะเบียน `/setup` ในกิลด์ทดสอบและเริ่ม Worker/Lavalink ตาม [คู่มือ](../apps/voice-worker/README.md#discord-music-panel-controls) ไอคอน Discord App ยังรออัปโหลด ป้ายข้อความเป็น fallback


<a id="public-dashboard-catalog"></a>

## 5 ธันวาคม 2026 · บอท Discord ส่วน G: ฟีเจอร์ที่เคยเป็น Planned

เจ้าของสั่งให้ทำครบในรอบเดียว จึงตรวจและทดสอบทีละระบบตามลำดับในโจทย์ ก่อนไประบบถัดไป

| ระบบ | ก่อนรอบนี้ | ทำในรอบนี้ | ไฟล์ |
| --- | --- | --- | --- |
| Auto role (Refract) | มีครบ: Manage Roles, ลำดับยศ, ยศอันตราย, reason, ข้ามยศที่มีอยู่, หน่วงเวลา | **แก้ช่องโหว่**: สมาชิกที่ `pending` (ยังไม่ยอมรับ Membership Screening) ไม่ได้ยศจนกว่าจะผ่าน Worker ส่ง `autorole` เมื่อ pending → ผ่าน และ autorole ที่มาทีหลังเช็ก `raid.flagged` 1 วันถ้าเปิด Hold flagged | `lib/safety/engine.ts`, `lib/safety/database.ts` (`flaggedRecently`), `apps/voice-worker/src/member-events.ts` |
| Levels + Leaderboard | `/rank` มีแล้ว (อังกฤษ) หน้า Commands บอก Planned | `/levels` ใหม่ (top 10 เป็น mention ไม่ ping, อันดับของคุณ) ลงทะเบียนคู่ `/rank` ตอบไทย/อังกฤษ หน้า Commands เป็น Beta | `lib/community/levels.ts`, `runtime.ts`, `database.ts` (`readLevelTop`), `commands.ts` |
| Tickets + Transcript | ปุ่ม open/claim/close, transcript, log มีแล้ว (อังกฤษ) | ข้อความตอบปุ่มเป็นไทยตามภาษา Discord (`ticketReply`) ไม่สร้าง `/ticket` ซ้ำกับปุ่ม จึงยัง Planned | `lib/community/tickets.ts`, route interactions |
| Private voice (Chambers) | สร้างเมื่อเข้า lobby, ลบเมื่อว่าง, reserve กันซ้ำ, เช็กสิทธิ์ | ข้อความ `/chamber` และ `/shards` เป็นไทย (`toolReply`, ข้อความที่ไม่รู้จักคงอังกฤษ) | `lib/community/tool-replies.ts` |
| Economy / Cards | Shards ครบ การ์ดมีแค่หน้าเว็บ (เก็บใน localStorage) `prism.cards`/`user_cards` ว่าง | `/cards draw` และ `/cards inventory` จ่าย Shards + เก็บการ์ดใน transaction เดียว, idempotency key = interaction id, upsert catalog ลง `prism.cards` ครั้งแรก, ประวัติ Shards แสดง Card draw ไม่มี migration (ตรวจ SQL ด้วย EXPLAIN บน Production) | `lib/cards/discord.ts`, `lib/community/tools-db.ts`, `tools-runtime.ts` |
| Server template apply | dry-run, ยืนยันด้วย fingerprint, resume, adopt ของเดิม, กฎชื่อ, อ่าน `actualName`, fallback ชื่อธรรมดา, audit reason มีครบ | ไม่แก้ | `lib/server-setup/*` |

ชื่อคำสั่งใหม่ `levels`, `cards` เพิ่มใน `reservedCommandNames` (เช็ก custom command ในฐานข้อมูลจริงแบบอ่านอย่างเดียว: 0 ชื่อชน) ผลตรวจ local: เว็บ lint, typecheck, unit 188, integration 95 (+1 ข้าม), build ผ่าน · voice-worker typecheck, test 36, build ผ่าน · ทดสอบด้วย Discord จำลองเท่านั้น

ต้องทดสอบ live: (1) เซิร์ฟเวอร์ที่เปิด Membership Screening + Auto role: เข้าด้วยบัญชีทดสอบ ยังไม่ยอมรับกติกาต้องไม่ได้ยศ ยอมรับแล้วได้ยศ (2) `/levels` `/rank` ด้วย Discord ภาษาไทยและอังกฤษ (3) เปิด/ปิดทิกเก็ตดูข้อความไทย (4) `/cards draw` ตอน Shards ไม่พอและพอ ส่งซ้ำแล้วไม่หักซ้ำ

## 5 ธันวาคม 2026 · บอท Discord ส่วน F: Music

ปัญหาหลัก: Discord ส่ง slash command และปุ่มทั้งหมดไปที่เว็บ (`/api/discord/interactions`) แต่ห้องเสียงกับ Lavalink อยู่ใน Music Worker เจ้าของเลือกแบบ "เว็บบันทึกคำขอลงตาราง, Worker ดึงทุก 1–2 วินาที" (Worker ไม่ต้องเปิดพอร์ตสาธารณะ)

ทำในรอบนี้:

- Migration ใหม่ `supabase/migrations/20261205000300_prism_music_commands.sql`: ตาราง `prism.music_commands` (id = interaction id กันคำขอซ้ำ, guild/user, command, query, position, locale, state pending/running/done/expired, result, playing) เปิด RLS, revoke จาก public/anon/authenticated/service_role ไม่เก็บ interaction token **ยังไม่ได้ apply** (`apply_migration` ถูก classifier ปฏิเสธในรอบก่อน)
- เว็บ: `lib/music/commands.ts` (นิยาม `/music` + subcommand, parse, ปุ่ม `prism:music:*`, ข้อความไทย/อังกฤษ), `lib/music/queue-server.ts` (`handleMusic`: เช็ก Settings → Music, insert แล้วรอผลทุก 0.5 วินาที สูงสุด 15 วินาที ถ้าไม่มีใครรับจะ mark expired)
- `lib/discord/handler.ts`: คำตอบแบบ deferred ส่ง `components` ได้ และปุ่ม `prism:music:` ใช้ทาง defer + edit เดียวกับปุ่ม ticket/giveaway
- `CommunitySettings.musicEnabled` อ่านจาก key `musicEnabled` เดิม ทำให้ทุกจุดที่ sync คำสั่ง (levels, automation, tools) ไม่ลบ `/music` · `app/api/dashboard/settings/route.ts` sync คำสั่งเมื่อเปลี่ยน `musicEnabled` และส่ง `notice` ถ้า Discord ปฏิเสธ · เพิ่ม `music` ใน `reservedCommandNames` (เช็กฐานข้อมูลจริงแบบอ่านอย่างเดียว: custom command ชื่อ `music` = 0)
- Worker: `handle()` เดิมแยกเป็นฟังก์ชันที่คืนข้อความ (ใช้ทั้ง `!prism` ภาษาอังกฤษแบบเดิม และ `/music` ตามภาษา) · `src/music-copy.ts` ข้อความไทย/อังกฤษ · `src/music-queue.ts` poller (claim ด้วย `for update skip locked`, รับเฉพาะแถวอายุไม่เกิน 20 วินาที, ลบแถวเก่ากว่า 1 วันทุก 10 นาที) · `PRISM_MUSIC_DATABASE_URL` ไม่ตั้ง = `/music` ปิดและ log หนึ่งบรรทัด · `src/database-tls.ts` คัดลอกจากเว็บ (ต้องเหมือนกัน) · เพิ่ม dependency `postgres` 4.2.0 (เวอร์ชันเดียวกับเว็บ) · intent ไม่เพิ่ม
- หน้า Commands: `/music *` เป็น Beta เท่ากับ `!prism` เอา `/play` `/pause` `/resume` `/skip` `/queue` `/clearqueue` ที่เป็น Planned ออก (`/join` `/volume` `/leave` ยัง Planned) ป้าย Music ในแดชบอร์ด/readiness ไม่ได้แตะ

ผลตรวจ local: เว็บ lint, typecheck, unit 181, integration 93 (+1 ข้าม), build ผ่าน · voice-worker typecheck, test 36, build ผ่าน · ทดสอบด้วย Discord/DB จำลองเท่านั้น

ยังไม่ได้ทำ/ต้องทำต่อ:

1. เจ้าของรัน `20261205000300_prism_music_commands.sql` (และ `20261205000200_prism_greetings_last_delivery.sql` ที่ค้าง)
2. ตั้ง `PRISM_MUSIC_DATABASE_URL` ที่ Music Worker แล้ว restart
3. เปิดแดชบอร์ด → Music ในเซิร์ฟเวอร์ทดสอบ ตรวจว่า `/music` โผล่ แล้วลอง `/music play` ในห้องเสียงจริงกับ Lavalink จริง ก่อนจะเปลี่ยนป้ายสถานะใด ๆ

## 5 ธันวาคม 2026 · บอท Discord ส่วน E: Live alerts

ผลตรวจก่อนเริ่ม:

| ข้อในส่วน E | สถานะก่อนรอบนี้ | ที่อยู่ |
| --- | --- | --- |
| ดึงคิวแล้วโพสต์ หลายบัญชีต่อเซิร์ฟเวอร์ | มีแล้ว | `lib/notifications/delivery.ts`, `external-delivery.ts` |
| กันส่งซ้ำ | มีแล้ว: PK ของ stream ใน `*_deliveries`, nonce + `enforce_nonce` | `lib/notifications/discord.ts` |
| retry แบบ backoff | มีแค่ 429 (Retry-After, สูงสุด 5 ครั้ง) · **5xx และเน็ตหลุดไม่ลองใหม่** (`uncertain` ทันที) | `discord.ts` |
| สิ่งที่เรียกงาน retry และ YouTube | **ไม่มี**: ต้องมี scheduler เรียก `/api/notifications/drain` แต่ไม่มี cron ในรีโปและ Production ไม่มี `CRON_SECRET` | — |
| ผลส่งล่าสุดต่อบัญชี | มีแล้ว | `lib/notifications/delivery-history.ts` |
| Needs setup ถ้ายังไม่ตั้ง credential | มีแล้ว (Needs attention: Live alert providers not configured) | `lib/dashboard/needs-attention.ts` |
| view `social_alerts` เดิม กับ `prism_notifications` | schema ชื่อเดิม ถูกลบแล้ว · `prism.social_alerts` เป็นตารางเก่าที่ตัวส่งไม่อ่าน ตัวนับ Active alerts อ่าน `prism_notifications` | — |

ทำในรอบนี้:

- `lib/notifications/drain.ts` `drainNotifications()` รวมงาน: ส่ง Twitch ที่ถึงเวลา, เช็ก YouTube 1 ช่องตาม quota, ส่ง YouTube/TikTok, ลบแถวหมดอายุ
- `app/api/webhooks/community-tick/route.ts` เรียก `drainNotifications` ทุก tick (Member Worker ประมาณนาทีละครั้ง) งานอื่นใน tick ไม่กระทบถ้างานนี้ล้ม · `app/api/notifications/drain/route.ts` ใช้ฟังก์ชันเดียวกัน
- `unconfirmedRetry` ใน `discord.ts`: 5xx หรือเน็ตหลุด ลองใหม่เมื่อ attempt 1 และ 2 (รอ 20 และ 40 วินาที) แล้วเป็น `uncertain` ใช้ nonce เดิมทุกครั้ง
- เทสต์ `tests/live-alert-retry.integration.ts` 2 ข้อ (ลำดับ backoff, nonce เดิมทุกครั้ง, 4xx จบทันที)
- README ขั้นที่ 5 ของ Live alerts: ใช้ Member Worker แทน scheduler ได้

| รายการ | ตรวจแบบ | ผล |
| --- | --- | --- |
| lint, typecheck, unit 177, integration 89 (+1 ข้าม), build | local | PASS |
| แจ้งเตือนจริงจาก Twitch/YouTube/TikTok | — | NOT CONFIGURED: ยังไม่ได้ทดสอบ live ต้องมี Member Worker ที่รันอยู่, `PRISM_MEMBER_EVENTS_TOKEN` และ credential ของแต่ละแพลตฟอร์ม |

## 5 ธันวาคม 2026 · บอท Discord ส่วน D: Roles & Channels

ผลตรวจก่อนเริ่ม:

| ข้อในส่วน D | สถานะก่อนรอบนี้ | ที่อยู่ |
| --- | --- | --- |
| Button roles: ปุ่ม, เพิ่ม/ถอนยศ, กันยศที่ให้ไม่ได้, ตอบ ephemeral | มีแล้ว (ปุ่มเซ็น HMAC, ยศต้องไม่มีสิทธิ์พิเศษ ไม่ใช่ยศที่ใช้ใน channel overwrite และต่ำกว่ายศบอท) · **ไม่มี** X-Audit-Log-Reason | `lib/discord/button-roles.ts`, `lib/discord/handler.ts` |
| ยศ/ห้อง: อ่านจริงและแก้ไข, rename cooldown | มีแล้ว | `lib/dashboard/discord-resources.ts`, `channel-cooldown.ts` |
| อ่านชื่อที่ Discord ตอบกลับหลังแก้ | **ไม่มี** (ทิ้ง response body) | — |
| Embed: ส่งลงห้องที่เลือก เช็กสิทธิ์ก่อน | มีแล้ว พร้อมกันส่งซ้ำ | `lib/embeds/http.ts` |

ทำในรอบนี้:

- `changeDiscordResource` คืน `{ name }` ที่ Discord บันทึกสำหรับการสร้าง เปลี่ยนชื่อ และแก้ไข · route `/api/dashboard/resources` ตอบ 200 `{ name }` แทน 204 เมื่อมีชื่อ · `resource-editor.tsx` แจ้งชื่อจริงเมื่อไม่ตรงกับที่พิมพ์
- `button-roles.ts` ใส่ X-Audit-Log-Reason ตอนให้/ถอนยศจากปุ่ม
- เทสต์ใหม่ใน `tests/discord-resources.integration.ts` (Discord คืนชื่อ `team-chat` จากที่ขอ `Team Chat`)

ไม่ได้ทำ: แก้ข้อความ embed ที่โพสต์ไปแล้ว (ต้องมีรายการข้อความที่ส่งและ UI ใหม่ ถ้าต้องการให้สั่งเป็นงานแยก)

| รายการ | ตรวจแบบ | ผล |
| --- | --- | --- |
| lint, typecheck, unit 177, integration 87 (+1 ข้าม), build | local | PASS |
| ทดสอบกับ Discord จริง | — | NOT CONFIGURED: ยังไม่ได้ทดสอบ live |

## 5 ธันวาคม 2026 · บอท Discord ส่วน C: Moderation

ผลตรวจก่อนเริ่ม:

| ข้อในส่วน C | สถานะก่อนรอบนี้ | ที่อยู่ |
| --- | --- | --- |
| Anti-spam ซิงก์ Discord AutoMod | มีแล้ว (สร้าง/แก้กฎใน Discord ไม่กรองเองซ้ำ) | `lib/discord/automod.ts`, `app/api/dashboard/automod/route.ts` |
| Kick/Ban/Timeout จากแดชบอร์ด | มีแล้ว พร้อม X-Audit-Log-Reason, ลำดับยศ, Protected roles, บันทึกเคส | `lib/dashboard/discord-resources.ts`, `app/api/dashboard/resources/route.ts` |
| Kick/Ban/Timeout ผ่านบอทใน Discord | **ไม่มี** (`/timeout` `/kick` `/ban` เป็น Planned) | — |
| Activity log การกระทำของแอดมิน | มีบางส่วน: settings, moderation, server setup, lockdown, slowmode · **ไม่มี**: แก้ยศ ห้อง AutoMod | `lib/safety/database.ts` (`recordAudit`) |

ทำในรอบนี้:

- โมดูลใหม่ `modCommands: { enabled }` ใน `prism.guilds.settings_json` (`lib/community/settings.ts`) ค่าเริ่มต้นปิด
- `lib/safety/mod-commands.ts`: นิยามคำสั่ง (`default_member_permissions` = Moderate/Kick/Ban Members), ตรวจ option (สมาชิก, เหตุผล 1–300 ตัว, นาที 0–40320), ข้อความตอบไทย/อังกฤษ
- `lib/safety/mod-commands-server.ts`: อ่านสวิตช์และ Protected roles (อ่านไม่ได้ = ไม่ทำ), เรียก `changeDiscordResource` ตัวเดียวกับแดชบอร์ด, บันทึกเคส dedupe 120 วินาที
- `lib/dashboard/discord-resources.ts`: รับ `via` เพื่อให้ Audit Log บอกว่าทำผ่าน `/kick` หรือแดชบอร์ด
- `lib/community/commands.ts`, `tools.ts`: ลงทะเบียน/ลบคำสั่งตามสวิตช์ และเทียบ `default_member_permissions` ตอนซิงก์ (คำสั่งเดิมที่ไม่มีค่านี้ไม่ถูกแก้ซ้ำ)
- `app/api/discord/interactions/route.ts`: คำสั่งทั้ง 3 ตอบแบบ defer + ephemeral
- `app/api/dashboard/cases/route.ts` + `components/dashboard/cases-panel.tsx`: สวิตช์ Moderation slash commands (PUT เฉพาะ Manage Server, Prism Manager ดูได้แต่เปลี่ยนไม่ได้)
- Activity log: `lib/dashboard/resource-audit.ts` แปลงการแก้ยศ/ห้องเป็น `role.*` / `channel.*`, AutoMod เป็น `automod.updated` (เพิ่มในกลุ่ม Moderation & safety) และป้ายภาษาใน `guild-details.tsx` ถ้าบันทึกไม่ได้ การเปลี่ยนใน Discord ยังสำเร็จตามเดิม
- `components/commands/catalog.ts`: 3 คำสั่งเป็น Beta พร้อมบอกให้เปิดที่ Cases · `/warn` ยัง Planned
- ชื่อ timeout/kick/ban เป็นชื่อสงวน: ตัวอ่าน custom commands ปฏิเสธทั้งรายการถ้ามีชื่อสงวน จึงตรวจฐานจริงก่อน (อ่านอย่างเดียว) ว่าไม่มีเซิร์ฟเวอร์ใดใช้ชื่อเหล่านี้ (0)
- เทสต์: `tests/mod-commands.test.ts` 6 ข้อ, `tests/mod-commands.integration.ts` 1 ข้อ

| รายการ | ตรวจแบบ | ผล |
| --- | --- | --- |
| lint, typecheck, unit 177, integration 86 (+1 ข้าม), build | local | PASS |
| ไม่มีเซิร์ฟเวอร์ใช้ชื่อ custom command ชนกัน | live (อ่านอย่างเดียว) | PASS |
| ลงทะเบียนและใช้คำสั่งใน Discord จริง | — | NOT CONFIGURED: ยังไม่ได้ทดสอบ live |
| หน้า Cases ในเบราว์เซอร์ | — | ยังไม่ได้เปิดดูจริง |

งานต่อ: ในเซิร์ฟเวอร์ทดสอบ เปิดสวิตช์ใน Cases แล้วลอง `/timeout` กับสมาชิกยศต่ำกว่า, ยศสูงกว่า, เจ้าของ และสมาชิกที่มี Protected role ตรวจว่าเคสขึ้นในหน้า Cases และ Audit Log ของ Discord มีเหตุผล ทำ `/warn` และ `/warnings` ในรอบถัดไปถ้าต้องการ

## 5 ธันวาคม 2026 · บอท Discord ส่วน B: Welcome / Goodbye / DM

ผลตรวจก่อนเริ่ม (ฟีเจอร์ตาม brief ส่วน B):

| ข้อ | สถานะก่อนรอบนี้ | ที่อยู่ |
| --- | --- | --- |
| รับ GuildMemberAdd/Remove | มีแล้ว | `apps/voice-worker/src/member-events.ts` (`memberEvent`) → `apps/web/app/api/webhooks/member-events/route.ts` |
| ส่ง welcome / goodbye / DM ตาม config | มีแล้ว | route เดียวกัน อ่าน `prism_greetings.rules` (`lib/greetings/database.ts`) |
| ตัวแปรข้อความ | มีแล้ว | `lib/greetings/template.ts` (`render`) escape markdown, mention เฉพาะเมื่อเปิด ping |
| embed | มีแบบในตัว (หัวข้อ ข้อความ สี แบนเนอร์ footer การ์ด) | **ไม่มี**: ใช้ embed ที่บันทึกจาก Embed editor |
| กันส่งซ้ำ | มีแล้ว | `nonce` จาก hash(guild, kind, event id) + `enforce_nonce`, worker retry 1 ครั้งเมื่อได้ 502 |
| DM ปิดให้ข้าม | มีแล้ว | 403 ไม่ถูกนับเป็น retryable |
| member_activity | มีแล้ว | `lib/dashboard/member-activity.ts` เก็บ kind, member_count, hash ของ event · ลบหลัง 45 วัน |
| ล้มแล้วบอกเหตุผล | **ไม่มี**: ส่งไม่ผ่านแล้วเงียบ แอดมินไม่รู้สาเหตุ | — |

ทำในรอบนี้:

- `lib/greetings/template.ts`: `deliveryOutcome(status, code)` แปลงผลจาก Discord เป็น `sent` / `dm-closed` (50007) / `missing-access` (403, 50001, 50013) / `channel-missing` (404, 10003) / `rate-limited` / `failed`; `parseDelivery`; `greetingFromEmbed` คัดลอก embed ที่บันทึกไว้ (ตัดให้อยู่ในขีดจำกัด title 120, ข้อความ 1,000)
- `lib/greetings/database.ts`: `recordGreetingDelivery` เขียน `{ at, outcome }` ลง `prism_greetings.rules.last_delivery`, `readGreetingDeliveries`
- `app/api/webhooks/member-events/route.ts`: บันทึกผลทุกครั้งที่ส่ง (รวมตอนเปิด DM ไม่ได้) ถ้าบันทึกไม่ได้แค่ log ไม่ทำให้การส่งล้ม
- `app/api/dashboard/greetings/route.ts`: GET ส่ง `deliveries` และ `presets` เพิ่ม ถ้าอ่านไม่ได้จะได้ค่าว่าง editor ยังเปิดได้
- `components/dashboard/greeting-editor.tsx`: แสดง "Last delivery: ..." พร้อมเวลา และ select "Copy from a saved embed"
- migration ใหม่ `supabase/migrations/20261205000200_prism_greetings_last_delivery.sql` (เพิ่มคอลัมน์ nullable ไม่สร้างสคีมาใหม่ ไม่เปลี่ยนสิทธิ์)
- เทสต์ใน `tests/greetings.test.ts` 3 ข้อ (แยกผลส่ง, ตรวจค่าที่เก็บ, คัดลอก embed และตัดความยาว)

ไม่ได้ทำ (ตั้งใจ): ไม่ผูก greeting กับ embed preset แบบอ้างอิง เพราะลบ preset แล้วข้อความต้อนรับจะพัง ไม่เพิ่มตารางกันส่งซ้ำแบบถาวร เพราะ worker retry ทันทีครั้งเดียวและ `enforce_nonce` ครอบคลุมช่วงนั้นแล้ว

| รายการ | ตรวจแบบ | ผล |
| --- | --- | --- |
| web lint, typecheck, unit 171, integration 85 (+1 ข้าม), build | local | PASS |
| voice-worker typecheck, test 31, build | local | PASS |
| migration `last_delivery` บน Production | — | NOT CONFIGURED: ระบบสิทธิ์ของ session บล็อกการรัน เจ้าของต้องรันเองหรืออนุญาต |
| ส่งข้อความจริงใน Discord | — | NOT CONFIGURED: ยังไม่ได้ทดสอบ live |
| หน้า Greeting editor ในเบราว์เซอร์ | — | ยังไม่ได้เปิดดูจริง |

งานต่อ: รัน migration `20261205000200_prism_greetings_last_delivery.sql` (ก่อนรัน webhook จะ log "could not record a greeting delivery result" ทุกครั้งที่ส่ง) แล้วทดสอบด้วยการเข้าออกเซิร์ฟเวอร์ทดสอบ: ปิด DM, เอาสิทธิ์ Send Messages ออกจากห้อง และดูว่า editor แสดงเหตุผลถูก

## 5 ธันวาคม 2026 · แดชบอร์ด: ทำตามการตัดสินใจหลังงาน C

เจ้าของตอบ 4 ข้อ: 1 เอา DJ role ออก, 2 เอา schema ชื่อเดิม ออก, 3 ซ่อน Owned cards, 4 ห้ามแตะ `yod_*` (เป็นอีกโปรเจกต์)

| ข้อ | ทำแล้ว | ตรวจแบบ | ผล |
| --- | --- | --- | --- |
| DJ role | ลบช่องจาก `guild-settings.tsx` (live และ preview), `djRoleId` ออกจาก `types/dashboard.ts`, `settings.ts` (API ไม่รับคีย์นี้แล้ว, `readSettings` ข้ามค่าเดิมที่ค้างใน `settings_json`), `preview.ts`; แก้ข้อความใน dashboard page, showcase, feature library, quick setup, navigation, features catalog, FAQ, หน้า features/music และ commands catalog | local | PASS |
| schema ชื่อเดิม | migration ใหม่ `supabase/migrations/20261205000100_prism_drop_legacy_views.sql` ลบ view 9 ตัว, domain snowflake เดิม, schema ชื่อเดิม (restrict) · ก่อนหน้านี้ตรวจแล้วว่าไม่มี view/คอลัมน์/ฟังก์ชันอื่นพึ่งพา และไม่มีโค้ดในรีโปใช้ | live | PASS: ครั้งแรก Supabase MCP ถามยืนยันแล้วหมดเวลา เจ้าของสั่งรันใหม่ รันสำเร็จ ตรวจแล้วว่า schema ชื่อเดิม ไม่มีแล้ว, ตาราง `prism.*` 9 ตารางอยู่ครบ, EXPLAIN คำสั่ง Overview ผ่าน |
| Owned cards | เอาออกจากแถวตัวเลขใน `activity-chart.tsx` (เหลือ 3 ช่อง) ค่า `ownedCards` ยังคำนวณในข้อมูลเพื่อเปิดกลับเมื่อ card packs ทำเสร็จ | local | PASS |
| `yod_*` | ไม่แตะ | live (นับ schema) | ยังอยู่ 3 schema |

งานต่อ: ไม่มีสำหรับรอบนี้ (ถ้ามีระบบนอกรีโปเคยอ่าน view ชื่อเดิม ต้องเปลี่ยนไปอ่าน `prism.*`)

ผลตรวจ local: lint, typecheck, unit 168, integration 85 (+1 ข้าม), build ผ่าน

## 5 ธันวาคม 2026 · แดชบอร์ด งาน C: ตรวจแผงกับหลังบ้าน

วิธีตรวจ: จับคู่ทุกแผงใน `components/dashboard` กับ API ที่เรียก, อ่าน route และ lib ที่ใช้, เทียบตารางที่อ้างกับ `create table` ใน `supabase/migrations`, และอ่าน metadata ของ Supabase project จริง (`list_tables`, `information_schema.views`, `EXPLAIN` ไม่มี ANALYZE จึงไม่อ่านหรือเขียนข้อมูล)

| แผง | บันทึกได้จริง? | ข้อมูลมาจากไหน | ปัญหา | แก้แล้ว/ต้องตัดสินใจ |
|---|---|---|---|---|
| Overview / Analytics | อ่านอย่างเดียว | `prism.*` (เดิมผ่าน view ชื่อเดิม), `prism_notifications.*` | Games นับ `game_start` ที่ไม่มีใครเขียน, Open tickets นับ `closing` ที่ไม่มีจริง, Music (tracks) ไม่มีแหล่งข้อมูล (แสดง "ยังไม่มีข้อมูล" ถูกแล้ว), Owned cards เป็น 0 เสมอเพราะ card packs ยัง Planned | แก้ Games/Open tickets · ตัดสินใจ: Owned cards |
| Settings → Music | ได้ (`prism.guilds.settings_json`) | — | บันทึกไม่ได้ถ้ายังไม่มีแถวกิลด์ (UPDATE เปล่า) · `musicEnabled` ใช้แค่หน้า readiness · DJ role ไม่มีใครอ่าน แต่ข้อความบอกว่าบังคับใช้ | แก้: upsert, อธิบายสวิตช์ตามจริง, ปิดช่อง DJ role ในโหมด live · ตัดสินใจ: DJ role |
| Live alerts | ได้ | `prism_notifications.*` | — | — |
| Embeds, Embed presets | ได้ | `prism_embeds.*` | — | — |
| Welcome / Goodbye | ได้ | `prism_greetings.rules` | ส่งจริงต้องมี Member Worker (มีป้ายแล้ว) | — |
| Server logs, Join roles, Protected roles, Raid | ได้ | `prism.guilds.settings_json`, `prism.audit_logs` | ต้องมี Member Worker (มีป้ายแล้ว) | — |
| Cases, Member actions, Channels/Roles | ได้ | Discord REST + `prism.audit_logs`, `prism_greetings.member_activity` | — | — |
| Spam protection (AutoMod) | ได้ | Discord AutoMod API | — | — |
| Button roles | ได้ | ข้อความใน Discord (ไม่มีตาราง) | — | — |
| Levels, Tickets, Automation, Staff, Anti-nuke, Chambers, Shards, Starboard, Scheduled, Auto-delete, Profiles | ได้ | `prism.guilds.settings_json` + `prism_community.*` | — | — |
| Sticky, FAQ, Suggestions, Honeypot, Auto-reacts, Counters, Shop status, Reaction roles, Invite tracking | ได้ | `prism_community.*` | — | — |
| Server setup | ได้ | `prism_dashboard.server_setup_*` | — | — |
| Bot profile | ได้ | Discord API เท่านั้น | — | — |
| Ticket / Invite insights | อ่านอย่างเดียว | `prism.tickets`, Discord invites | — | — |
| Feature library | — | `feature-library-data.ts` | Planned 7 รายการตรวจแล้วว่ายังไม่มีโค้ด · คำอธิบาย Music & DJ role เกินจริง | แก้คำอธิบาย |

สคีมา: ทุกตาราง `prism_*` ที่โค้ดใช้มี migration · ตารางหลัก `prism.*` (guilds, wallets, member_levels, transactions, tickets, cards, user_cards, social_alerts, audit_logs) ไม่มี `create table` ในรีโป (มีแค่ `alter`) และ view ชื่อเดิม เป็น view `select ... from prism.<table>` ที่ไม่มี migration ในรีโป ไม่ได้สร้างหรือลบสคีมาใด ๆ

แก้ในโค้ด: `lib/dashboard/database.ts`, `overview-insights.ts`, `lib/leaderboard/database.ts` อ่าน `prism.*` ตรง (`::text` แทน `::` แบบเดิม), `updateGuildDashboardSettings` เป็น upsert พร้อมชื่อกิลด์, `tests/schema-references.test.ts` กันโค้ดกลับไปพึ่ง view ชื่อเดิม, `guild-settings.tsx` ปิด DJ role ในโหมด live และไม่ส่งค่า DJ role ตอนบันทึก, `feature-library-data.ts` แก้คำอธิบาย Music

ต้องให้เจ้าของตัดสินใจ:

1. DJ role: เพิ่มให้ Music Worker อ่าน `djRoleId` จากฐานข้อมูล หรือเอาช่องออก
2. View view ชื่อเดิม: หลังรอบนี้ไม่มีโค้ดในรีโปใช้แล้ว จะคงไว้หรือลบด้วย migration ใหม่ (ถ้ามีระบบนอกรีโปใช้อยู่ อย่าลบ)
3. Owned cards ใน Overview เป็น 0 จนกว่า card packs จะทำ จะซ่อนไว้ก่อนหรือแสดง 0 ต่อ
4. Supabase project เดียวกันมีตาราง 21 ตารางในสคีมา `yod_*` (ไม่ใช่ Prism) ที่ปิด RLS ซึ่ง anon key อ่านเขียนได้ ไม่ได้แก้เพราะไม่ใช่งานนี้และเปิด RLS โดยไม่มี policy จะทำให้แอปนั้นใช้ไม่ได้

ผลตรวจ: local lint, typecheck, unit 168, integration 85 (+1 ข้าม), build ผ่าน · live (Supabase แบบไม่เขียนข้อมูล): EXPLAIN คำสั่ง Overview ใหม่และ upsert ผ่าน · Vercel runtime log เก็บแค่ 1 ชั่วโมงและไม่มี request จึงไม่ได้ยืนยันจาก log

## 5 ธันวาคม 2026 · แดชบอร์ด งาน B: ฟอร์มและตัวอย่าง

- `form-kit.tsx` เป็นชุดฟิลด์กลาง: label ผูกด้วย `htmlFor`, hint ใช้ `aria-describedby` (ไม่ปนกับชื่อช่อง), `NumberField` แสดง “Allowed: a–b” เสมอ จึงตัดช่วงค่าออกจาก `suffix` ของทุกแผง, ช่อง optional มีคำว่า (optional)
- ใหม่: `IdField`, `discordIdHint`, `ChannelPicker`, `EmptyState`, `SampleBadge`, `failureText` (`send` และ `useDashboardData` ใช้ตัวนี้เมื่อ API ไม่ส่งข้อความ)
- Live alerts (`notification-editor.tsx`): dropdown ห้องเป็นหลัก กรอก ID เองได้ใน details ที่ซ่อนไว้ (หรือแสดงเลยถ้า Prism ดึงรายการห้องไม่ได้), ตัวอย่างและวิธีหา ID ต่อแพลตฟอร์ม, ตารางความหมายตัวแปร, EmptyState เมื่อยังไม่มีบัญชี, ข้อความหลังบันทึกบอกว่าเปิดหรือพักแจ้งเตือน
- Bot profile (`bot-profile-editor.tsx`): ฟอร์มชื่อและ bio เป็นแบบ controlled, ปุ่ม “Save nickname and bio” / “Clear bio” (ถามยืนยัน) / “Upload avatar|banner” / “Use default …”, ตรวจขนาดและสัดส่วนรูปก่อนอัปโหลด (avatar สี่เหลี่ยม ≥128px, banner 5:2 ≥600×240, ≤1 MB), การ์ดพรีวิวที่ใช้รูปที่เลือก Discord ไม่ส่ง bio เดิมกลับ (`bio: null`) จึงอธิบายใต้ช่อง
- EmptyState ใช้ใน automation, community (poll/giveaway), levels, profiles, scheduled messages, shards, anti-nuke และรายการล่าสุดของ safety ป้าย Sample อยู่บนพรีวิวของ live alerts, embeds, greetings, button roles
- หน้าโหลด: script inline ใน `app/(web)/layout.tsx` ตั้ง `data-splash-seen` ก่อน paint ถ้า sessionStorage มี `prism-splash` แล้ว CSS ซ่อน splash
- ไม่แตะ API, validator หรือ migration การแก้ทั้งหมดอยู่ฝั่ง UI
- ผลตรวจ local: lint, typecheck, unit 167, integration 85 (+1 ข้าม), build ผ่าน ตรวจภาพจากหน้าทดสอบชั่วคราวด้วย `next dev` (ลบแล้ว) ที่ 1440 และ 390px ไม่มี error ใน console, splash ขึ้นครั้งแรกและไม่ขึ้นเมื่อเปลี่ยนหน้า ยังไม่ได้ตรวจแผงจริงที่ล็อกอิน

## 5 ธันวาคม 2026 · แดชบอร์ด งาน A: cache สิทธิ์ Discord

- อาการ: หน้าแดชบอร์ดขึ้น "Couldn't load server data" + "We couldn't verify your Discord permissions" เมื่อสลับแท็บถี่ สาเหตุคือ `readDiscordIdentity` (`apps/web/lib/dashboard/discord.ts`) เรียก Discord สองครั้งทุก request ทั้ง `getDashboard` และ API route (settings, automod, greetings, notifications, button-roles, resources, embeds, safety และทุก route ที่ผ่าน `lib/safety/request.ts`) จึงโดน per-user rate limit หรือ timeout 5 วินาที แล้วถูกรวมเป็นข้อความเดียว
- `lib/dashboard/identity-cache.ts` (ไม่มี `server-only` เพื่อให้ unit test ได้): คีย์ = SHA-256 ของ access token, สด 120 วินาที, ใช้ของเก่าได้ถึง 15 นาทีเฉพาะเมื่อ Discord ตอบ 429/5xx/timeout, 401 ลบรายการทิ้ง, จำกัด 500 รายการ ลบรายการหมดอายุและเก่าสุดก่อนเขียน, request ซ้อนของผู้ใช้เดียวกันใช้ promise เดียว `retryAfterSeconds` อ่าน `Retry-After` (วินาทีหรือวันที่) และ `X-RateLimit-Reset-After` จำกัดไม่เกิน 900 วินาที
- `discord.ts`: `DiscordRequestError(status, retryAfter)` โดย status 0 = timeout/เครือข่าย, `discordFailure()` แยก session / rate-limited / unavailable, `discordFailureResponse()` ให้ route ที่ตอบเป็นข้อความใช้ร่วมกัน, `forgetDiscordIdentity()` เรียกตอน logout
- `getDashboard` ตั้ง `errorKind` (`rate-limited`, `discord-unavailable`, `database`, `unknown`) และ `retryAfter` หน้า `/dashboard` และ `/dashboard/[guildId]` ใช้หัวข้อตามชนิด และ `components/dashboard/retry-button.tsx` (router.refresh, ปิดปุ่มระหว่างโหลด, นับถอยหลังตาม Retry-After และตั้งใหม่ทุกครั้งที่โหลดแล้วยังโดนจำกัด)
- Route ที่ใช้รหัส (settings, notifications, embeds) ใช้รหัส `discord_rate_limited`/`discord_down` (settings) หรือ `rate_limited` เดิม (notifications, embeds) พร้อม `Retry-After` เพื่อให้ editor ฝั่ง client แสดงข้อความที่มีอยู่แล้ว
- ข้อแลกเปลี่ยน: ถ้าเจ้าของถอนสิทธิ์ Manage Server ใน Discord แดชบอร์ดอาจยังเปิดได้อีกไม่เกิน 2 นาที (หรือไม่เกิน 15 นาทีถ้า Discord ล่มพอดี) cache อยู่ในหน่วยความจำของแต่ละ instance ไม่แชร์กัน
- เทสต์: `tests/identity-cache.test.ts` (hit/miss, dedupe, stale-on-error, 401 ไม่ใช้ของเก่า, ขนาดจำกัด, คีย์ไม่มี token ดิบ, Retry-After) และ `tests/discord-identity.integration.ts` (fetch mock ทั้งหมด) แก้ `security-routes.integration.ts` ให้คาดว่าเรียก Discord 2 ครั้งแทน 40 และ `community.integration.ts` ล้าง cache หลังเปลี่ยนสิทธิ์ในเทสต์
- ผลตรวจ local: lint, typecheck, unit 167, integration 85 (+1 ข้าม), build ผ่าน ยังไม่ได้เปิดหน้าจริงกับ Discord (ทดสอบ 429 จริงไม่ได้โดยไม่ยิง Discord)

## 5 ธันวาคม 2026 · ลบ Rust worker

- เจ้าของสั่งเลิกใช้ Rust: ลบ `apps/discord-bot` (Serenity) ทั้งหมด ส่วน "Discord Gateway ด้วย Rust" ด้านล่างเป็นประวัติ ใช้ไม่ได้แล้ว
- Member Worker ไม่อ่าน `PRISM_RUST_MEMBER_GUILD_IDS` อีก จึงส่งเหตุการณ์เข้า–ออกของทุกกิลด์ ลบตัวแปรนี้ออกจาก compose, `.env.example` และคู่มือ Worker
- ผลตรวจ local: voice-worker typecheck, build, test 31 ผ่าน ยังไม่ได้ทดสอบ live
- เจ้าของต้องหยุดโปรเซส Rust บนโฮสต์ ลบตัวแปรออกจาก env ของ Member Worker และ deploy Worker รุ่นนี้

## 5 ธันวาคม 2026 · บอท Discord ส่วน A: ฐานรากของ Worker

ผลตรวจก่อนเริ่ม (อ่านจากโค้ดบน main `a0f4e12`):

- รีโปมี Rust อยู่แล้วที่ `apps/discord-bot` (ตอบ `@Prism ping` และส่งเหตุการณ์เข้า–ออกของกิลด์ใน `PRISM_RUST_MEMBER_GUILD_IDS`) Node ข้ามกิลด์เหล่านั้นเพื่อกันส่งซ้ำ รอบนี้ไม่แตะ Rust ต้องให้เจ้าของตัดสินใจว่าจะเลิกใช้หรือไม่
- สถาปัตยกรรมจริง: Member Worker (`apps/voice-worker/src/member-events.ts`) ส่งเหตุการณ์ Gateway ไปที่ `/api/webhooks/member-events` เว็บเป็นคนเรียก Discord REST พร้อม `X-Audit-Log-Reason` คำสั่ง slash และปุ่มเข้า `/api/discord/interactions` (ตรวจ Ed25519 ที่ `lib/discord/handler.ts`) ลงทะเบียนคำสั่งต่อกิลด์ด้วย `syncGuildCommands` (`lib/community/commands.ts`) ตรวจความพร้อมด้วย `lib/dashboard/readiness.ts`
- ส่วน B–E และงานในส่วน G ส่วนใหญ่ (Levels, Tickets, Chambers, Shards, Giveaways ฯลฯ) มีโค้ดทั้งสองฝั่งแล้ว ป้ายในแดชบอร์ดเป็น Requires setup ไม่ใช่ Planned ยังไม่ได้ทดสอบกับกิลด์จริง
- Music มีเฉพาะคำสั่ง prefix (`!prism`) ไม่มี slash และก่อนรอบนี้ไม่มีการรายงานสถานะให้แดชบอร์ด

ทำในรอบนี้:

- `src/config.ts` `readMemberConfig` ตรวจ env ของ Member Worker ตอนเริ่ม (token, relay token ≥ 32 ตัว, origin HTTPS ไม่มี credential, รายชื่อกิลด์ Rust เป็น snowflake, `PRISM_MEMBER_MESSAGE_CONTENT` รับแค่ true/false) ข้อความ error ไม่พิมพ์ค่าลับ
- `src/log.ts` logger กลางที่ลบ Discord token, `Bearer ...`, hex ยาว และ `password=/secret=/token=` ก่อนพิมพ์ ทุกไฟล์ใน worker ใช้ตัวนี้แทน `console`
- Music Worker ส่ง `music.lavalink` (`ready` เมื่อ Lavalink ต่อและตรวจเวอร์ชันผ่านแล้ว ไม่งั้น `connecting`) ไปกับรายงาน shard เดิม เว็บรับค่าใน `parseShardSnapshot` (ค่าอื่นถูกปฏิเสธ) และหน้า Setup & permissions มีโมดูล **Music** เป็นโมดูลที่ 20: เปิดเมื่อ Settings → Music เปิด, ready เมื่อรายงานสดไม่เกิน 90 วินาทีและ Lavalink ready, Message Content Intent เปิด, Prism มี Connect และ Speak
- ไม่มี migration ใหม่ (ใช้ `prism_status.gateway_snapshot` เดิม เก็บ JSON) ไม่เปลี่ยนป้ายในแดชบอร์ด Music ยังเป็น Requires setup

ไม่ได้ทำ (ตั้งใจ): ไม่แยก `member-events.ts` เป็น handlers/ เพราะไม่มีพฤติกรรมใหม่ให้ย้าย และไม่มีเทสต์ live ป้องกันการแตก จะแยกเมื่อส่วนถัดไปเพิ่ม handler จริง ไม่สร้างตัวลงทะเบียน slash หรือตัวช่วยสิทธิ์ซ้ำใน worker เพราะมีบนเว็บแล้ว

ผลตรวจ (local): voice-worker typecheck, build, test 31 ผ่าน · web lint, typecheck, unit 160, integration 82 (+1 ข้าม), build ผ่าน · Docker daemon ไม่มีใน session จึงจำลองขั้นตอน Dockerfile (npm ci, build, prune) ในโฟลเดอร์แยก ผ่าน และเรียก Member Worker ด้วย env ผิดได้ข้อความ error ที่ถูกต้อง · ยังไม่ได้ทดสอบกับ Discord หรือ Lavalink จริง

ต้องให้เจ้าของทำ: ตั้ง `PRISM_SHARD_STATUS_ORIGIN` และ `PRISM_SHARD_STATUS_TOKEN` บน Music Worker (ค่าเดียวกับเว็บ) แล้ว deploy Worker รุ่นนี้ ถ้าตั้ง `PRISM_MEMBER_MESSAGE_CONTENT` เป็นค่าอื่นที่ไม่ใช่ true/false ตอนนี้ Worker จะไม่ยอมเริ่ม ตัดสินใจเรื่อง Rust worker

## 4 ธันวาคม 2026 · แค็ตตาล็อกแดชบอร์ดในหน้า Features

- หน้า `/features` ใช้ข้อมูลจาก Dashboard Feature Library แสดงครบ 51 เมนูและรายการเสริมเดิม รวม 59 รายการใน 6 หมวด มีลิงก์ข้ามหมวดและป้ายสถานะ Available, Requires setup, Planned ลบปุ่ม Explore the dashboard preview
- เพิ่มการตรวจว่าทุกเมนูแดชบอร์ดมีในแค็ตตาล็อก Build, TypeScript, ESLint, unit 157 และ integration 82 ผ่าน ข้าม 1 รายการที่ต้องใช้ฐานข้อมูลทดสอบ ตรวจลิงก์ข้ามหมวด ลิงก์สาธารณะ และปุ่มที่ลบใน HTML หลัง build Vercel Production รุ่น dc06ce8 อยู่สถานะ READY ตรวจ HTML จากโดเมนจริงแล้วพบครบ 59 รายการใน 6 หมวด ตรวจลิงก์ข้ามหมวด ลิงก์สาธารณะ และยืนยันว่าปุ่มพรีวิวถูกลบ

<a id="prism-og-banner"></a>

## 4 ธันวาคม 2026 · แบนเนอร์ Open Graph ของ Prism

- ใช้แบนเนอร์จากผู้ใช้เป็น `apps/web/public/og-image.png` ขนาด 1200 × 630 พิกเซล ย่อแบบรักษาสัดส่วนและครอปขอบเล็กน้อย ทั้ง Open Graph และ Twitter Card ใช้ URL `/og-image.png` การ์ดหน้าแรกใช้ชื่อ Prism และคำอธิบาย Elevate your Discord community. หน้าย่อยใช้ชื่อและคำอธิบายเฉพาะหน้า
- ตรวจ Build, TypeScript, ESLint, unit และ integration ผ่าน ข้าม 1 integration ที่ต้องใช้ฐานข้อมูลทดสอบ ตรวจชื่อ คำอธิบาย ลิงก์ภาพ และชนิดการ์ดจาก HTML หลัง build พร้อมตรวจขนาด PNG Vercel Production รุ่น ba9aa97 อยู่สถานะ READY ตรวจ metadata ของหน้าแรกด้วย user agent ของ Discord, X และ Facebook แล้ว ไฟล์ภาพตอบ HTTP 200 แบบ image/png ขนาด 1200 × 630 และตรงกับไฟล์ในรีโปทุกไบต์ หาก Discord ยังแสดงภาพจากแคชของลิงก์เก่า ให้ใช้ URL ที่มี query ใหม่ตอนแชร์

<a id="social-preview-and-sticky-expiry"></a>

## 4 ธันวาคม 2026 · การ์ดแชร์ Prism และ Sticky Messages

- เปลี่ยน Open Graph และ Twitter card เป็นภาพ 1200×630 พร้อมโลโก้ Prism และหมวด Moderation, Roles & onboarding และ Live alerts & tickets รูปอยู่ที่ `/social-card?v=2` หน้าแรกใช้ชื่อแชร์ Prism — Discord Server Dashboard
- ใน Dashboard → Sticky Messages เลือกเวลาหยุดโพสต์ซ้ำตามโซนเวลาของเบราว์เซอร์ เคลียร์เวลาเพื่อให้โพสต์ต่อได้ โพสต์ล่าสุดยังอยู่ใน Discord ฐานข้อมูลตรวจหมดอายุขณะ claim จึงกัน Worker ที่ยังมีค่าตั้งเก่าได้ เหตุการณ์ที่ claim และเริ่มส่งไปแล้วอาจส่งสำเร็จ
- ตรวจ Build, TypeScript, ESLint, unit 157 และ integration 82 ผ่าน ข้าม 1 ตามสภาพแวดล้อม เปิดดู PNG ที่ได้จาก production build และตรวจ metadata ใน HTML ทดสอบคำสั่ง SQL ใน PostgreSQL จำลองครอบคลุมกฎเก่า วันหมดอายุ การเคลียร์ค่า และเหตุการณ์ซ้ำ รัน migration `20261204105129_prism_sticky_expiration.sql` บน Supabase แล้ว ตรวจว่า RLS เปิดและ Data API ยังอ่านตารางไม่ได้
- Vercel Production รุ่น 04a99a7 อยู่สถานะ READY ตรวจด้วย Discordbot user agent แล้วพบ metadata ใหม่และ PNG ตอบ 200 มีขนาด 1200×630 และแฮชตรงกับภาพที่ตรวจจาก build ส่วน Sticky API ตอบ 401 เมื่อไม่มีเซสชัน Member Worker relay ตอบ 503 จึงยังทดสอบการโพสต์จริงไม่ได้ เชื่อม Worker บนโฮสต์ที่เปิดไว้และตั้งชื่อคีย์ `PRISM_MEMBER_EVENTS_TOKEN` ใน Vercel กับ Worker ตาม [คู่มือ Worker](../apps/voice-worker/README.md#verify-verification-and-sticky-messages-in-the-same-guild) แล้วตรวจการแชร์และการโพสต์ก่อนและหลังวันหมดอายุใน Discord จริง งานเทียบ Carl-bot ที่ยังค้าง ได้แก่ Sticky templates, Sticky Roles, Voice Link, Server Discovery, Game Alerts, Global Command Permissions และรายละเอียด Autofeeds ตรวจ [ผลสำรวจ Carl-bot](#carl-bot-dashboard-review) และนำระบบที่มีอยู่แล้วมาใช้ก่อนเพิ่มส่วนใหม่

<a id="rays-command-access"></a>

## 4 ธันวาคม 2026 · สิทธิ์ของ Rays Custom Commands

เปิด Dashboard → Community → Rays · Custom commands แล้วขยาย Command access เพื่อเลือกห้องและยศที่อนุญาต สูงสุดสิบรายการต่อประเภท ค่าว่างหมายถึงทุกห้องหรือทุกยศ เมื่อกำหนดทั้งสองประเภทต้องผ่านทั้งคู่ ใช้รหัสห้องจริงที่เรียกคำสั่งและยศจาก Discord Interaction ระบบปฏิเสธแบบส่วนตัวก่อนตอบตามเทมเพลตหรือแจกยศ ตรวจว่าห้องมองเห็นได้ทั้งผู้ดูแลและ Prism และว่ายศอยู่ในกิลด์ตอนบันทึก ค่าตั้งเดิมยังอ่านได้และเก็บฟิลด์เพิ่มในโมดูล Rays เดิม

ผลตรวจ build, TypeScript, lint, unit 156, integration 82 ผ่าน มี 1 รายการข้ามตามเงื่อนไขสภาพแวดล้อม ทดสอบการตรวจรายการย้อนหลัง การอนุญาตร่วมกัน และการปฏิเสธห้องหรือยศผิดกิลด์ Vercel Production รุ่น 83e4e4a พร้อมใช้งาน ตรวจ URL เข้า Dashboard แล้วรักษาหมวดคำสั่งหลังล็อกอิน และ API ตอบ 401 เมื่อไม่มีเซสชัน งานถัดไปคือทดสอบด้วยบัญชีที่มียศและไม่มีในห้องที่อนุญาตและห้องอื่นบน Discord จริง

เมื่อเทียบ Carl-bot แล้ว Prism มี Starboard, Sticky Messages, Voice XP, ข้อเสนอแนะ, Reaction Roles, Twitch/YouTube และ Auto delete อยู่ในโค้ด ให้เทียบพฤติกรรมและตรวจ Worker ของฟีเจอร์เหล่านี้ก่อนขยาย งานที่ยังต้องทำ ได้แก่ สิทธิ์รวมและสิทธิ์คำสั่งมาตรฐาน, คิว Autofeeds แบบส่งซ้ำ, การคืนยศหลังกลับเข้า, Voice link, Server Discovery และ Game Alerts ดูตารางฉบับเต็มด้านล่าง

<a id="carl-bot-dashboard-review"></a>

## 4 ธันวาคม 2026 · ตรวจ Carl-bot Dashboard

ตรวจจาก Chrome ที่ล็อกอินในเซิร์ฟเวอร์ตัวอย่าง เปิดครบ **25 เมนูใน 8 หมวด** และรอหน้าโหลดจนเห็นแบบฟอร์มหรือผลจำกัดสิทธิ์ สำรวจแบบอ่านอย่างเดียว ครอบคลุมหน้าหลักของแต่ละเมนู การบันทึก การสร้างรายการ และผลที่บอททำใน Discord ยังไม่ได้ทดสอบ

| หมวด | เมนู | สิ่งที่เห็น |
| --- | --- | --- |
| Settings | Quick setup | หน้าเริ่มต้นมี Get started และ Skip |
| Settings | Bot settings | เปลี่ยนชื่อเล่น จัดการ prefix และดู Recent actions หน้าเว็บแจ้งว่าย้ายมาใช้ slash commands |
| Settings | Commands | ตัวจัดการคำสั่งแบ่งตามกลุ่ม มี Global Settings และข้อยกเว้นตามห้องหรือยศ |
| Settings | Weblogs | Audit log ของกิจกรรมเว็บ กรองตามผู้ใช้และประเภทการทำงาน |
| Server Discovery | Publish | รายการสาธารณะพร้อมคำอธิบาย หมวด แท็ก NSFW ห้องลงรายการ ยศสำหรับ bump และ Server Perks |
| Premium | Personalize | พรีวิวโปรไฟล์และตัวแก้แบนเนอร์ หน้าระบุชัดว่าต้องใช้ Premium |
| Premium | Levels | Level-up embed, ห้องประกาศ, ยศรางวัลและการแทนยศเดิม, Voice XP, rate limit, XP รายข้อความ, ข้อยกเว้นรายห้องและยศ มีหน้าขอ Premium |
| Premium | Voice link | ตารางเชื่อมห้องเสียงกับยศ มีตัวกรองและปุ่มสร้าง มีป้าย Premium ที่เมนู |
| Premium | Sticky Messages | แท็บ Messages และ Templates ตารางห้อง ข้อความ และวันหมดอายุ มีหน้าขอ Premium |
| Premium | Auto Purge | เลือกห้อง ตั้งค่าล้างข้อความอัตโนมัติ และดูรายการกฎ มีป้าย Premium ที่เมนู |
| Moderation | Automod | ห้องบันทึก ข้อยกเว้นรายยศ/ห้อง ห้อง media-only, invite/mention/attachment/link spam, caps, คำต้องห้าม, honeypot และ slowmode |
| Moderation | Moderation | เลือกห้อง modlogs และ reports กำหนดชนิดเหตุการณ์ และตั้งค่ารายการลงโทษ เช่น timeout, kick, ban, warn และ tempban |
| Moderation | Logging | ตั้งห้องแยกสำหรับข้อความ สมาชิก เข้าออก เซิร์ฟเวอร์ และเสียง เลือกเหตุการณ์ย่อย และยกเว้นบางห้องได้ |
| Roles | Reaction roles | ตารางแผงตามห้อง ยศ และประเภท มีทางสร้างและแก้ไข |
| Roles | Autoroles | แจกยศอัตโนมัติ และ Sticky roles สำหรับคืนยศเมื่อกลับเข้าเซิร์ฟเวอร์พร้อม blacklist |
| Custom Commands | Tags | ตารางชื่อ เนื้อหา และยอดใช้ มีการค้นและสร้าง |
| Custom Commands | Triggers | ตาราง trigger, response และประเภท พร้อมค้นและสร้าง |
| Custom Commands | Autofeeds | ตารางข้อความ ห้อง ยศ และเวลาประกาศครั้งถัดไป |
| Notifications | Game Alert | เลือกห้องแจ้งเตือน แยกเกมฟรีออกจากเกมลดราคา |
| Notifications | Twitch | รายการสตรีมเมอร์ ห้องปลายทาง และ Options พร้อมค้นและเพิ่ม |
| Notifications | Youtube | รายการช่อง YouTube ห้องปลายทาง และ Options พร้อมค้นและเพิ่ม |
| Utility | Greetings | ตั้ง welcome, goodbye, ban และ DM แยกกัน พร้อม embed builder หน้าแสดงตัวเลือก Premium สำหรับห้องลาแยก และการปรับประกาศวันเกิด |
| Utility | Starboard | หน้าตั้งค่าแสดงว่าเซิร์ฟเวอร์ตัวอย่างยังไม่มี Starboard และมีปุ่ม Create |
| Utility | Embeds | Create/Edit, พรีวิว, ฟิลด์ embed, หลาย embed, ห้องปลายทาง และ Raw JSON |
| Utility | Suggestions | หน้าตั้งค่าแสดงว่าเซิร์ฟเวอร์ตัวอย่างยังไม่มีห้องข้อเสนอแนะ พร้อมตัวเลือกสร้างหรือเลือกห้องเดิม |

รอบถัดไปให้ตรวจการทำงานในเซิร์ฟเวอร์ทดสอบก่อนเทียบผล เช่น ผลของข้อยกเว้นใน Global Settings, การคืนยศเมื่อ rejoin, การตั้งเวลา Autofeeds และขั้นตอนโหวต Suggestions ตารางนี้ใช้ยืนยันเฉพาะหน้าที่เห็นในบัญชีตัวอย่าง

<a id="prism-feature-guides-and-requests"></a>

<a id="member-card-images"></a>

<a id="installed-server-picker"></a>

## 4 ธันวาคม 2026 · เรียงเซิร์ฟเวอร์ที่ติดตั้ง Prism ก่อน

- หน้าเลือกเซิร์ฟเวอร์เทียบรายการกิลด์จาก Discord REST ของบัญชี Prism กับรายการที่ผู้ใช้มีสิทธิ์ผ่าน Manage Server หรือ Prism Manager เซิร์ฟเวอร์ที่ยืนยันว่าติดตั้งแล้วอยู่ด้านบนและเปิดหน้าจัดการได้ ลิงก์เชิญของเซิร์ฟเวอร์ที่ยืนยันว่าไม่มีบอทระบุเซิร์ฟเวอร์ไว้ล่วงหน้า
- ถ้าตรวจไม่ครบ แสดงสถานะยังยืนยันไม่ได้และยังเปิดแดชบอร์ดได้ตามสิทธิ์เดิม การยืนยันการเชิญจาก OAuth เพียงอย่างเดียวจะไม่แสดงข้อความว่า Prism อยู่ในเซิร์ฟเวอร์แล้ว ตัวตรวจใช้ Discord Bot Token เดิมและอ่านได้สูงสุด 3 หน้าต่อคำขอ
- แยกรายการเป็น Choose a server, Add Prism และ Status unverified เมื่อมีกิลด์ในกลุ่มนั้น แสดง Manage หรือ Invite ในแต่ละแถว และให้ค้นชื่อกิลด์ที่โหลดมาแล้วพร้อมอัปเดตจำนวนผลลัพธ์ในหน้า
- ตรวจหน้ากลุ่มใหม่ใน Chromium ที่ 320, 390 และ 1440 px ด้วย Discord fixture ครอบคลุมการเรียงกลุ่ม ผลค้นหาและสถานะไม่พบ การกด Manage ด้วยคีย์บอร์ด และปลายทาง Invite
- TypeScript, ESLint, Build, unit 155 และ integration 82 ผ่าน ข้าม 1 integration ที่ต้องมีฐานข้อมูลทดสอบแยก ตรวจ Chromium 320, 390 และ 1440 px กับ Discord fixture แล้วว่าการ์ดเรียงถูก กดเปิดแดชบอร์ดได้ และลิงก์เชิญระบุกิลด์ งานถัดไปเปิดหน้า /dashboard ด้วยบัญชี Discord จริงที่มีทั้งเซิร์ฟเวอร์ที่ติดตั้ง Prism และเซิร์ฟเวอร์ที่ยังไม่ได้ติดตั้ง

## 4 ธันวาคม 2026 · Discord Gateway ด้วย Rust

- `apps/discord-bot` ใช้ Serenity และ Tokio เชื่อม Discord Gateway แบบหนึ่ง shard และตอบ `@Prism ping` เฉพาะกิลด์ที่อยู่ใน `PRISM_RUST_GUILD_IDS` ใช้ Guild Messages โดยปิด privileged intents ข้ามข้อความจากบอทและ webhook และปิด mentions ในข้อความตอบ
- คำสั่ง Slash และ Components ใช้ HTTP Interactions บน Vercel ตามเดิม ระบบสมาชิกใช้ Member Worker เดิม เพลงใช้ Voice Worker และ Lavalink เดิม
- ตรวจด้วย Rust 1.100.1 ผ่าน `cargo fmt --check`, Clippy แบบปฏิเสธคำเตือน, `cargo build --locked` และเทสต์ 2 รายการ ตรวจไบนารีว่าหยุดเมื่อไม่มี token หรือรหัสกิลด์ผิด โดยยังไม่ได้ล็อกอิน Discord จริง
- รัน Rust Worker บนโฮสต์ที่เชื่อม Discord Gateway ได้ ตั้ง `DISCORD_BOT_TOKEN` กับ `PRISM_RUST_GUILD_IDS` แล้วลองแท็กบอทและพิมพ์ `ping` ในกิลด์ทดสอบ [คู่มือรันบอท Rust](../apps/discord-bot/README.md)

### เหตุการณ์สมาชิกเข้า–ออกผ่าน Rust

- เปิดเฉพาะกิลด์ใน `PRISM_RUST_MEMBER_GUILD_IDS` แล้วให้ Node ข้ามเหตุการณ์เข้า–ออกของกิลด์เหล่านั้น งานจาก Gateway ประเภทอื่นและงานตามเวลายังคงรันที่ Node การลงทะเบียนคำสั่งและ schema ฐานข้อมูลใช้ของเดิม
- Rust ส่งเหตุการณ์ผ่าน HTTPS พร้อม relay token เดิม และตรวจเวลาเข้ากิลด์ปัจจุบันกับ Discord ก่อนส่ง Auto Role แบบหน่วงเวลา จำกัดคำขอ 12 เหตุการณ์ต่อนาทีต่อกิลด์และ 24 คำขอพร้อมกัน คิวหน่วงเวลาอยู่ในหน่วยความจำ การส่งแต่ละเหตุการณ์พยายามครั้งเดียว
- Rust format, Clippy, build และเทสต์ 5 รายการผ่าน รวมรูปแบบ JSON ของ relay และเวลาหน่วง เทสต์ Node Worker 28 และเว็บเฉพาะ Invite กับ Safety 6 ผ่าน ตรวจ Compose ว่าส่งค่ารหัสกิลด์ให้ Node และตรวจว่าไบนารีหยุดก่อนเชื่อม Discord เมื่อเปิด relay โดยไม่มี token
- การเปิดใช้งานจริงยังรอ Server Members Intent, โฮสต์ที่รันต่อเนื่อง, relay token และการทดสอบกิลด์ด้วยบัญชีสมาชิกจริง ตั้งรหัสกิลด์ให้ตรงกันทั้งสอง Worker ก่อนทดสอบ [ขั้นตอนเปิดใช้](../apps/discord-bot/README.md#enable-member-events-for-test-servers)

<a id="invites-and-activity"></a>

## 4 ธันวาคม 2026 · Invites และ Activity Log บน main

- รวม Invite insights และ Invite tracking เป็นเมนู Invites มี Link usage กับ Join history คนละแท็บ ลิงก์เดิม `?view=invite-insights` พาไปแท็บ Link usage โดยตรง รักษา endpoint และสิทธิ์เดิม ประวัติการเข้ายังต้องใช้ Member Worker และ Discord รายงานยอดใช้เฉพาะลิงก์ที่ยังเปิดอยู่
- Activity Log ใช้ตัวกรองประเภทเหตุการณ์ ช่วงย้อนหลัง 7, 30 หรือ 90 วัน และ Discord ID ของผู้ดำเนินการ แสดงครั้งละ 25 รายการและไปดูรายการเก่าตามเวลาและ ID ใช้สิทธิ์ Manage Server และจำกัดกิลด์ก่อนอ่านข้อมูล ไม่แสดง JSON รายละเอียดเหตุการณ์ ไม่เพิ่ม migration และรวมการ์ด Audit filters ไว้กับ Activity Log
- TypeScript, ESLint และ Production Build ผ่าน เว็บ unit 155 และ integration 78 ผ่าน ข้าม 1 integration ที่ต้องใช้ฐานทดสอบเฉพาะ ตรวจคิวรีกับ PostgreSQL fixture ครอบคลุมตัวกรอง การแบ่งหน้า รายละเอียดที่ไม่ส่งออก และการแยกกิลด์
- เปลี่ยนกติกาใน AGENTS ให้ทำและ commit บน main เท่านั้น

<a id="backlog-and-duplicates"></a>

## 4 ธันวาคม 2026 · Dashboard backlog และเมนูซ้ำ

- **Reactions & roles** ใช้เมนูเดิมและแยกตัวเลือก Reaction roles กับ Auto Reacts การเติมปฏิกิริยาอัตโนมัติไม่แจกยศและไม่ทำให้ Starboard เริ่มนับจากปฏิกิริยาของบอท
- **Discord counters** อัปเดตชื่อห้องจากจำนวนสมาชิกโดยประมาณ จำนวนห้อง หรือจำนวนยศ แชร์คูลดาวน์เปลี่ยนชื่อ 10 นาทีกับ Shop Status และใช้ lock กันสองระบบตั้งชื่อห้องเดียวกัน
- **Honeypot alerts** แจ้งเตือนทีมงานในห้องส่วนตัวเมื่อมีการโพสต์ในห้องที่กำหนด ตรวจสอบสิทธิ์ห้องรับแจ้งอีกครั้งตอนส่ง ไม่คัดลอกข้อความและไม่มีการลงโทษอัตโนมัติ
- **Suggestions** เผยแพร่แผงพร้อม Discord modal ให้สมาชิกเสนอเรื่องและดูผลของตัวเอง ผู้ดูแลรีวิวในคิวส่วนตัว แยกจาก Polls และ Request Composer
- **Panel templates** เปิดใน Announcement embeds มีแบบเริ่มต้นและบันทึกแบบร่างใช้ซ้ำได้ 20 แบบต่อเซิร์ฟเวอร์ จำกัดชื่อไม่ให้ซ้ำ ใช้การพรีวิวและส่ง Embed เดิม
- **จุดซ้ำที่แก้** รวมการ์ด Live Alerts และ Tickets ที่ไปปลายทางเดียวกัน รวม Member card ไว้ใน Welcome และ Goodbye ย้ายการปรับ Slowmode เหลือจุดเดียว ลิงก์ economy และ decorator เดิมไป Shards กับ Server setup ตามลำดับ การตั้งระดับ XP อยู่ที่ Light · Levels
- **ฐานข้อมูลและสถานะ** ลง migration ของห้าฟีเจอร์ใหม่ใน Supabase แล้วและยืนยันว่า RLS เปิด ตารางใหม่ทั้งหกตารางอ่านไม่ได้ด้วย anon หรือ authenticated ทดสอบ PostgreSQL fixture สำหรับการแยกกิลด์และป้องกันรายการซ้ำ TypeScript, ESLint และ Production Build ผ่าน ชุดทดสอบผ่าน 260 รายการ และข้าม 1 รายการจาก Wave 4 ที่ต้องมีฐานข้อมูลทดสอบแยกผ่าน `PRISM_TEST_DATABASE_URL` ระบบอัตโนมัติยังรอ Member Worker ส่วน Suggestions และ Panel templates ใช้เว็บและ Discord Interactions เดิม Check Slip ยังพักตามขอบเขต [คู่มือ Worker](../apps/voice-worker/README.md#owner-setup-checklist)


## 4 ธันวาคม 2026 · รีดีไซน์ทั้งเว็บ (ยกเว้นหน้าแรก)

- **ขอบเขต:** ทุกหน้าใน `app/(web)/(site)/(pages)/` (route group ใหม่ URL ไม่เปลี่ยน) + 404 + error หน้าแรก `app/(web)/(site)/page.tsx` อยู่นอก group และไม่เปลี่ยน
- **กลไก:** `(pages)/layout.tsx` ครอบ `.site-v2` ส่วน `app/site.css` ใช้ selector `body:has(.site-v2)` สำหรับ token และ header/footer/command dialog และ `.site-v2 …` สำหรับ pattern ในหน้า หน้าใหม่ที่วางใน `(pages)/` ได้สไตล์นี้อัตโนมัติ
- **Token:** `--bg #09090c`, `--surface #111216`, `--raised #16171c`, `--text #ececef`, `--muted #9d9ea8`, `--faint #85868f`, `--border oklch(1 0 0/.07)`, `--ring`/`--ring-hover` (ขาว 8%/13%), `--accent #a5b4fc` ตรงกับ `dashboard.module.css`
- **Pattern ใหม่:** `.page-head` (ใช้ `h1 + p` เป็นคำอธิบาย), `.text-link`
- **ไม่ได้แก้โดยตั้งใจ:** `globals.css`, `landing.css`, `components/home/*`, `components/product/*` และเดโมที่หน้าแรกใช้ร่วม (`components/demo/music-player.tsx`, `decorator.tsx`, `tab-bar.tsx`, `components/dashboard/transcript-demo.tsx`)
- **ตรวจแล้ว:** lint, typecheck, unit 142, build และภาพ Chromium 1440/390px บน `next dev` merge เป็น PR #27 (`310414e`) และ Vercel รายงานว่า deploy Production สำเร็จ ยังไม่ได้ตรวจหน้า Production จริงเพราะเครือข่าย session บล็อก `*.vercel.app`

## 4 ธันวาคม 2026 · รีดีไซน์แดชบอร์ดรอบใหญ่

- Branch `claude/dashboard-polish-1796371288` (push แล้ว ยังไม่มี PR ยังไม่ได้ตรวจ Preview)
- โทเคน `--d-*` อยู่ใน `components/dashboard/dashboard.module.css` บน `.workspace` และ `.chooser` ลิ้นชักมือถือประกาศโทเคนซ้ำเอง เพราะ `<dialog>` อยู่ใน top layer
- `GuildSection primary` = ส่วนหลักของหน้า (ไม่มีกล่อง ไม่มีหัวซ้ำ) ถ้าไม่ใส่ = การ์ดรองบน Overview ส่วน prop `icon` ยังต้องส่ง แต่ไม่แสดงผลแล้ว
- คลาสที่ลบไปแล้ว: `statusPair`, `metricRow`, `setupCard`, `integrationPanel` คลาสใหม่: `statGrid`, `rowList`, `rowLink`, `dot`, `callout`, `pageHeader`, `pageLead`, `placeholder`
- ส่วน Quick actions บน Overview ถูกตัดออก
- ตรวจแล้ว: lint, typecheck, test 142, build และภาพหน้าจอจากข้อมูลตัวอย่าง ยังไม่ได้ตรวจ: หน้าฟอร์มที่ต้องล็อกอิน

## 4 ธันวาคม 2026 · ส่วน B Wave 0–1: การ์ดต้อนรับรายสมาชิก

สถานะ: merge เข้า main (PR #20, `bbfe4bc`) และ deploy Production แล้ว ยังไม่ส่งจริงในกิลด์ ตรวจบน Production หลัง deploy: หน้าแรก 200, `/api/dashboard/server-setup` ไม่ล็อกอินได้ 401, `/api/cards/greeting` URL ไม่เซ็นได้ 404

Wave 0: เช็กลิสต์อยู่บน main แล้ว (PR #12, [Owner setup checklist](../apps/voice-worker/README.md#owner-setup-checklist)) งานที่เหลือเป็นของเจ้าของ: เปิด Server Members Intent ใน Discord Developer Portal และตั้ง `PRISM_MEMBER_EVENTS_TOKEN` ให้ตรงกันทั้ง Vercel Production และ Worker (ตรวจชื่อตัวแปรบน Vercel แล้วยังไม่มี ไม่ได้อ่านค่าใด ๆ)

Wave 1: Server logs, Auto roles (Refract), Protected roles, Raid protection, Verification และ Moderation cases มีบน main แล้ว จึงไม่สร้างใหม่ งานรอบนี้คือการ์ดรูปต่อยอด Welcome & Goodbye

| ส่วน | ไฟล์ | หมายเหตุ |
| --- | --- | --- |
| เซ็น URL | `apps/web/lib/greetings/card.ts` | ข้อมูลการ์ด (ชนิด, ชื่อ ≤32, เซิร์ฟเวอร์ ≤60, ลำดับ, อวตาร, สี) เข้ารหัส base64url + HMAC-SHA256 จากคีย์ที่ derive จาก `DASHBOARD_SESSION_SECRET`; ตัดอักขระควบคุม/bidi; อวตารนอก `cdn.discordapp.com` ใช้อวตารเริ่มต้น |
| เรนเดอร์ | `apps/web/app/api/cards/greeting/route.tsx` | `next/og` 1100×380 PNG, ฟอนต์ IBM Plex Sans Thai (woff ใน bundle ผ่าน `outputFileTracingIncludes`) แยก family ไทย/ละตินเพื่อไม่ให้ไปโหลด Google Fonts, ชื่อยาวตัดด้วย … , URL ผิดหรือไม่เซ็นได้ 404, cache immutable |
| ข้อความ | `lib/greetings/template.ts`, `app/api/webhooks/member-events/route.ts` | ฟิลด์ `card` (ค่าเริ่มต้นปิด, กฎเก่าที่ไม่มีฟิลด์อ่านได้, DM บังคับปิด) เมื่อเปิดใช้การ์ดเป็นรูป embed แทน banner และไม่ใส่ thumbnail ซ้ำ |
| Dashboard | `app/api/dashboard/greetings/route.ts`, `components/dashboard/greeting-editor.tsx`, `feature-library-data.ts` | GET/PATCH คืน URL การ์ดตัวอย่าง (ชื่อและอวตารผู้ดู, ลำดับตัวอย่าง 128 ระบุในหน้าว่าเป็นตัวอย่าง) ช่องติ๊กอยู่ในส่วน embed; รายการ "Member card images" เป็น Requires setup |

ผลตรวจบน Node 24.23: typecheck, lint, `npm test` 142 ผ่าน, `npm run test:integration` 71 ผ่าน 1 ข้าม (ฐานข้อมูลจริงของส่วน A), build ผ่าน (ตรวจว่าฟอนต์อยู่ใน trace ของ route), Worker 27 ผ่าน ตรวจ editor ด้วย Playwright ที่ 390px และ 1280px ผ่าน harness ชั่วคราว (ไม่ commit) การ์ดโหลดได้ ไม่ล้นแนวนอน ไม่มี error

| รายการ | ผล |
| --- | --- |
| lint / typecheck / unit / integration / build / Worker | PASS |
| เซ็นและตรวจ URL, แก้ค่าแล้ว 404, อวตารนอก CDN, ข้อความไทยยาว, กฎเก่าไม่มีฟิลด์ `card` | PASS |
| เรนเดอร์ PNG จริง (ไทย/ละติน, ชื่อยาว) | PASS (ภาพ fallback เมื่อโหลดอวตารไม่ได้แสดงเป็นวงแหวนสเปกตรัม) |
| หน้า 390px / 1280px | PASS (harness + API จำลอง) |
| อีโมจิในชื่อ | NOT CONFIGURED (โหลดจาก Twemoji CDN ตอนเรนเดอร์ ในเครื่องนี้เข้าไม่ได้ จึงเว้นว่าง) |
| Member Worker ส่งการ์ดจริงในกิลด์ทดสอบ | NOT CONFIGURED (ต้องมี Intent และ `PRISM_MEMBER_EVENTS_TOKEN`) |

ข้อสังเกตจาก Production: Supabase มี migration `auto_reacts`, `discord_counters`, `honeypot`, `suggestions`, `embed_presets` ที่ไม่มีใน branch ใดบน GitHub น่าจะมาจาก session อื่น ไม่ได้แตะ ควรให้เจ้าของยืนยันที่มา

ขั้นถัดไป: เจ้าของทำ Wave 0 ให้เสร็จ แล้วทดสอบ join/leave ในกิลด์ทดสอบ ดูการ์ดใน Discord บนมือถือและเดสก์ท็อป จากนั้นเปลี่ยนป้ายเป็น available ส่วน Wave 2 รอคำสั่ง

<a id="server-setup-wizard"></a>

## 4 ธันวาคม 2026 · ส่วน A: Server setup wizard

สถานะ: merge เข้า main (PR #20, `bbfe4bc`) และ deploy Production แล้ว (`dpl_FbVuvjkU84x6FmFrhH5rukt7Yx6o` READY), migration ลง Supabase Production แล้ว (ตรวจ RLS และสิทธิ์ anon/authenticated แล้ว) preview deployment สร้างได้แต่ API ตอบ 503 เพราะ preview ไม่มีตัวแปร Discord/ฐานข้อมูล ยังไม่ทดสอบในกิลด์จริง (session นี้เข้า discord.com และ docs.discord.com ไม่ได้)

ตรวจก่อนเริ่ม: main ตรงกับ `7e13e6f` (Wave 4) PR ที่เปิดอยู่ #1, #2, #4, #7, #8 ทุกอันเป็น `mergeable=false` (dirty) PR #1 (`codex/prism-discord-starter`) มีตัวจัดห้องแบบ discord.js (`apps/bot/src/themes.mjs`, `room-themes.json`) ซึ่ง main ไม่มี `apps/bot` จึงย้ายแนวคิดมาเท่านั้น: จับคู่ห้องตามชื่อ/ประเภท/หมวด, สถานะ reuse/create/blocked, fingerprint กันพรีวิวเก่า และสร้างทีละรายการ PR อื่นไม่ทับไฟล์ของงานนี้

| ส่วน | ไฟล์ | หมายเหตุ |
| --- | --- | --- |
| ข้อมูล | `apps/web/lib/server-setup/templates.json`, `styles.json`, `glyphs.json` | 4 เทมเพลต 3–5 ห้องต่อหมวด ห้องแรกเป็น welcome; rules/announcements อ่านอย่างเดียว; announcement/forum ใช้เฉพาะเซิร์ฟเวอร์ Community ไม่งั้นเป็นห้องข้อความ; Creator ระบุห้องสำหรับ Live alerts เดิม |
| กฎชื่อ | `lib/server-setup/names.ts` | normalize ห้องข้อความ (ตัวเล็ก, ช่องว่าง→ขีด), ห้าม ZWJ/ธง/VS/skin tone/custom emoji/control, อักษรนอก whitelist ที่ผู้ใช้พิมพ์เองขึ้นเตือน, >25 ตัวเตือน, ผิดกฎ→ชื่อเรียบ |
| Dry-run | `lib/server-setup/plan.ts` | ฟังก์ชัน pure ใช้ทั้งพรีวิวในเบราว์เซอร์และ API; ตรวจ Manage Channels/Manage Roles และทุก permission ของยศกับสิทธิ์ร่วม (ผู้ใช้ AND Prism), ลิมิต, ชื่อคล้าย/ซ้ำต้องเลือก; ตัวเลือก "create" ที่ค้างไม่ทำให้รันซ้ำสร้างซ้ำ |
| เขียน Discord | `lib/server-setup/discord.ts` | สร้างยศก่อน (Member→Mod→Admin เพื่อให้ Admin สูงสุดแต่ต่ำกว่า Prism) แล้วหมวดและห้อง, ห้องอ่านอย่างเดียวใส่ overwrite ให้ @everyone/Prism/Admin/Mod, 429 ≤2 วิ รอเอง มากกว่านั้นคืน Retry-After ให้เบราว์เซอร์, 400 ลองชื่อเรียบหนึ่งครั้ง, 403 หยุดและรายงาน, คำขอที่หายกลางทางรับห้องที่สร้างแล้วมาใช้แทนการสร้างซ้ำ |
| ฐานข้อมูล | `supabase/migrations/20261204000100_prism_server_setup_runs.sql`, `lib/server-setup/database.ts` | `prism_dashboard.server_setup_runs/items`, run ค้างได้ 1 อันต่อกิลด์, lease 45 วินาทีกันสองแท็บ, ยกเลิกแล้วไม่ลบของที่สร้าง, บันทึก `server_setup.*` ใน `prism.audit_logs` |
| API | `app/api/dashboard/server-setup/route.ts` | ใช้ `authorize` เดิม (session, origin, Manage Server, rate limit, body ≤16 KB) GET สถานะ, POST `plan` / `start` (ต้อง `confirm` และ fingerprint ตรง) / `continue` / `cancel` |
| UI | `components/dashboard/server-setup-wizard.tsx`, หน้า Dashboard, `quick-setup.tsx`, `feature-library-data.ts` | 6 ขั้น เทมเพลต→สไตล์→พรีวิว/แก้ชื่อ→ตรวจ→ยืนยัน→ความคืบหน้า มีคำเตือนเช็กมือถือและปุ่มสลับ Safe; ไอคอน lucide |

ผลตรวจบน Node 24.23: `npm run typecheck`, `npm run lint`, `npm test` 138 ผ่าน, `npm run test:integration` 70 ผ่าน 1 ข้าม (ทดสอบฐานข้อมูลจริง รันด้วย `PRISM_TEST_DATABASE_URL` กับ Postgres 16 ในเครื่องผ่าน 5/5 รวม migration และการปฏิเสธ anon/authenticated), `npm run build` ผ่าน, Worker 27 ผ่าน ตรวจ UI ด้วย Playwright ที่ 390px และ 1280px ผ่าน harness ชั่วคราว (ไม่ commit) ไม่มีล้นแนวนอนและไม่มี error

| รายการ | ผล |
| --- | --- |
| lint / typecheck / unit / integration / build | PASS |
| ทดสอบกับ Postgres ในเครื่อง (start, resume, cancel, run เดียวต่อกิลด์, fingerprint เก่า) | PASS |
| ไม่มีสิทธิ์, ข้อมูลว่าง, ชื่อซ้ำ/คล้าย, rate limit, ล้มกลางทาง, รันซ้ำ | PASS (fake Discord) |
| หน้า 390px / 1280px | PASS (harness + API จำลอง) |
| Supabase Production migration | PASS (ลงแล้ว, advisor มีแค่ INFO rls_enabled_no_policy เหมือนตารางอื่น) |
| สร้างจริงในกิลด์ทดสอบ, ชื่อที่ Discord ส่งกลับ, การแสดงผล iOS/Android/เดสก์ท็อป | NOT CONFIGURED |
| ลิมิต Discord กับเอกสารทางการ | NOT CONFIGURED (เข้าเอกสารไม่ได้ ใช้ 500/50/250/100 ตามที่ทราบ) |

ขั้นถัดไป: รันทุกเทมเพลตใน Safe และ Extended ในกิลด์ทดสอบ (ทั้งแบบมี/ไม่มี Community และแบบ Prism ไม่มี Manage Roles), จดชื่อที่ Discord เปลี่ยน, ตรวจอักษรบนมือถือแล้วตัดตัวที่เป็นกล่องออกจาก `glyphs.json` จากนั้นเปลี่ยนป้าย "Apply room templates" เป็น available แล้วค่อยเริ่มส่วน B Wave 0

## 4 ธันวาคม 2026 · Request Composer และคู่มือตามผลตรวจ Blockd

- **Tools → Request composer** · ทางเลือกสำหรับรอบนี้ เลือก Order, Support หรือ Payment request ใส่รหัสอ้างอิง ตรวจพรีวิว และคัดลอกไปโพสต์เองใน Discord คำขอชำระเงินเป็น THB รอยืนยันด้วยคน แบบร่างอยู่ในเบราว์เซอร์และไม่มีการส่งข้อมูลธนาคาร ไม่มีการตรวจสลิปหรือเชื่อม SlipOK
- **Prism Docs** · เพิ่ม /docs/tickets, /docs/moderation และ /docs/community-tools ค้นหาจากเนื้อหาได้และกรองหมวดได้ ตารางอ้างอิงแยกคำสั่ง ตัวแปร หรือการตั้งค่าตามคู่มือ ใช้ชื่อและสิทธิ์จากระบบ Prism
- **Ticket analytics** · ดาวน์โหลด CSV ของวันในช่วงที่เลือกเป็น UTC โดยส่งออกเฉพาะวันที่กับจำนวนเปิด/ปิด ใช้สิทธิ์จากรายงานเดิม ไฟล์ไม่มีชื่อสมาชิก รหัสทิกเก็ต หรือ Transcript
- **การตรวจ** · TypeScript, ESLint, Production Build, เว็บ unit 117 และ integration 63 ผ่าน ทดสอบ Chromium ที่ 320, 390 และ 1,440 px ผ่านสำหรับการค้นหา ตัวกรอง ตารางอ้างอิง คัดลอก และดาวน์โหลด CSV ด้วยข้อมูล fixture
- **ค้าง** · ฟอร์มเชื่อม SlipOK, คำสั่งตรวจสลิป และการรอรับสลิปเก็บไว้ทำทีหลัง ส่วน Moderation Settings และ Ticket Settings ของ Blockd ยังไม่มีรายละเอียดที่ตรวจยืนยันได้ และ Ticket Analytics ของ Blockd ถูกจำกัดไว้ใน Premium คู่มือใหม่จึงอธิบายฟังก์ชันที่ Prism ใช้จริง [ผลตรวจ Blockd](#blockd-dashboard-review)

<a id="community-automation"></a>

## 4 ธันวาคม 2026 · Community automation

| Dashboard | ขอบเขตและเงื่อนไข |
| --- | --- |
| Welcome & Goodbye → Invite tracking | เปิดเก็บข้อมูลรายเซิร์ฟเวอร์โดยสมัครใจ ใช้ยอดลิงก์จาก Discord เพื่อประมาณแหล่งเชิญ แสดง Unknown เมื่อหลักฐานคลุมเครือ เก็บประวัติ 30 วันและไม่เก็บรหัสเชิญแบบอ่านได้ Prism ต้องมี Manage Server |
| Community → Light · Levels | เปิดหรือปิด XP จากเสียงแยกจากข้อความ ตั้ง 1–30 Light ต่อหนึ่งนาทีเต็มในห้องเสียงที่มีสมาชิกที่เข้าเงื่อนไขอย่างน้อยสองคน ไม่นับบอท ห้อง AFK หรือสมาชิกที่ mute/deafen และกัน replay ในฐานข้อมูล |
| Server → Reaction roles | ผูกปฏิกิริยาปกติบนข้อความที่มีอยู่กับยศธรรมดา ตรวจสิทธิ์ห้องและลำดับยศ ผู้ดูแลลบกฎได้โดยเก็บยศที่สมาชิกมีอยู่ การถอดปฏิกิริยาถอดเฉพาะยศที่ Prism บันทึกว่าแจกเอง |
| Live → Scheduled messages & reminders | ใช้คิวจาก Wave 3 ส่งครั้งเดียว รายวัน หรือรายสัปดาห์ และรองรับคำสั่ง /remind |
| Live → Shop status | สลับชื่อห้องตามเวลาเปิดปิดรายสัปดาห์และโซนเวลา รองรับเวลาข้ามเที่ยงคืน ใช้คูลดาวน์เปลี่ยนชื่อห้อง 10 นาทีร่วมกับหน้า Discord Channels |
| Tools → Discord FAQ | สร้างและอัปเดตโพสต์ Components V2 โดยตรงจากเว็บ ใช้ห้องที่ผู้ดูแลและ Prism ส่งข้อความได้และปิด Mention ย้ายห้องแล้วโพสต์เดิมยังอยู่ |

ลง migration ของ Invite Tracking, Voice XP, Reaction Roles, Shop Status และ FAQ ใน Supabase Production แล้ว ตรวจ RLS และสิทธิ์ anon และ authenticated ทดสอบคิวรีและการส่งซ้ำด้วย PostgreSQL และ Discord fixture แยกสำหรับแต่ละระบบ

ชุดหลังรวม Wave 3 ผ่าน TypeScript, ESLint, Production Build, เว็บ unit 115 และ integration 63 และ Worker 27 รวม 205 รายการ ทดสอบหน้า Dashboard ทั้งหกรายการด้วย Chromium และ API fixture ที่ 320, 390, 768 และ 1,440 px

Wave 3 ใช้ตาราง `scheduled_messages` สำหรับประกาศและ Reminder ตาราง private `scheduled_announcements` ถูกสร้างตอนเตรียมฟีเจอร์ก่อนรวม Wave 3 และไม่มีเส้นทางในเว็บที่เขียนหรืออ่านตารางนี้

ยังไม่ได้ทดสอบเข้าห้องเสียง กด reaction หรือส่งประกาศใน Discord จริง ให้ตั้ง relay token และเปิด Member Worker รุ่นนี้บนโฮสต์ถาวรก่อนทดสอบ ระบบ FAQ ใช้ Discord REST จากเว็บโดยตรง ตัวเลือกที่เหลือจากการสำรวจ Blockd ได้แก่ Discord counters, Auto Reacts, Custom Panel templates, Honeypot และ Suggestions ดูคู่มือเปิด Worker และ policy ของโฮสต์ก่อนเริ่ม [คู่มือ Member Worker](../apps/voice-worker/README.md#owner-setup-checklist)

<a id="dashboard-ticket-invite-insights"></a>

## 3 ธันวาคม 2026 · Ticket Analytics และ Invite Insights

- **Community → Ticket analytics** แสดงยอดเปิดและปิดรายวันเป็น UTC ช่วง 7, 30 และ 90 วัน คิวที่รอรับหรือมีผู้รับแล้ว และค่ามัธยฐานเวลาปิดของทิกเก็ตที่ปิดในช่วงนั้น อ่านจาก `prism.tickets` ด้วยคิวรีที่กำหนดกิลด์ตามสิทธิ์ ไม่อ่านเนื้อหา Transcript และไม่มี migration ใหม่
- **Welcome & Goodbye → Invite insights** อ่านลิงก์ปัจจุบันจาก Discord และสรุปยอดใช้ตามผู้สร้าง เก็บกลุ่มผู้สร้างที่ไม่ทราบ และตัดลิงก์หมดอายุหรือใช้ครบออก ไม่ส่งรหัสเชิญไปเบราว์เซอร์ ต้องให้ Prism มี Manage Server เพื่อให้ Discord ส่งข้อมูลจำนวนครั้งที่ใช้ รายงานไม่มีประวัติลิงก์ที่ถูกลบ และไม่เก็บเหตุการณ์ว่าแต่ละสมาชิกมาจากลิงก์ไหน [Discord Get Guild Invites](https://discord.com/developers/docs/resources/guild#get-guild-invites)
- **ผลตรวจ** · TypeScript, ESLint, Production Build, 94 unit tests และ 53 integration tests ผ่าน ตรวจชนิดคอลัมน์ Production แบบอ่านอย่างเดียว และทดสอบคิวรีกับข้อมูล fixture ใน PostgreSQL สำหรับ timezone, backlog, median, ช่วงเวลา, ข้อมูลว่าง และการแยกกิลด์ ตรวจ Chromium ด้วยข้อมูลทดสอบที่ 320, 390, 768 และ 1,440 px ครอบคลุมการเปลี่ยนช่วงเวลา การแสดงข้อมูลว่าง การลองใหม่เมื่อสิทธิ์ไม่พอ และการล้นหน้าจอ
- **ทดสอบจริงและงานค้าง** · ในกิลด์ทดสอบ ให้ผู้มี Manage Server เปิดรายงานทิกเก็ตและเทียบกับทิกเก็ตที่ปิดแล้ว จากนั้นให้ Prism มี Manage Server แล้วเทียบยอด Invite Insights กับ Server Settings → Invites ฟีเจอร์เพิ่มเติมและเงื่อนไข Member Worker อยู่ใน [Community automation](#community-automation)

<a id="member-worker-rollout"></a>

## 3 ธันวาคม 2026 · เตรียมเปิด Member Worker

- เพิ่ม `apps/voice-worker/compose.members.yaml` เพื่อเริ่ม Worker แยกจาก Music Worker และ Lavalink ใช้ Dockerfile เดิมและรับเฉพาะตัวแปรที่ Member Worker ใช้
- ตรวจ Compose ด้วยค่าทดสอบแล้ว มีเฉพาะ service `members` และปฏิเสธเมื่อขาด token อย่างใดอย่างหนึ่ง ทดสอบ Worker 19 รายการ ผ่านเว็บ integration ของ Verification และ Community 11 รายการ และ unit ของ Sticky และไอคอน 3 รายการ ตรวจ Node ว่าหยุดก่อนเชื่อม Discord เมื่อขาด token หรือ origin เป็น HTTP ส่วน Docker image build ใน Cloud หยุดเพราะพื้นที่ดิสก์ไม่พอ ให้ build ซ้ำบนโฮสต์จริง
- ตรวจ Production แล้ว `/api/webhooks/member-events` ยังตอบ 503 และ Vercel ไม่มี `PRISM_MEMBER_EVENTS_TOKEN` จากการตรวจชื่อคีย์ สภาพแวดล้อมที่เข้าถึงได้ไม่มี Worker ที่รันอยู่หรือโฮสต์ถาวรที่เชื่อมไว้ ยังไม่ได้เปิด Gateway หรือทดสอบกดรับยศและโพสต์ Sticky ใน Discord จริง
- รับชื่อโฮสต์และสิทธิ์เข้าถึงจากเจ้าของ แล้วตั้ง secret ให้ตรงกันบนโฮสต์กับ Vercel ตรวจ Server Members Intent เริ่ม Compose และ redeploy Vercel รอรายงาน Member Worker ใน Overview แล้วทดสอบกดรับยศและโพสต์ซ้ำตามคูลดาวน์ในห้องทดสอบ [คู่มือเปิดและทดสอบ Worker](../apps/voice-worker/README.md#verify-verification-and-sticky-messages-in-the-same-guild)

<a id="verification-panel"></a>

<a id="blockd-dashboard-additions"></a>

## 3 ธันวาคม 2026 · Blockd Dashboard additions

- **Bot Profile** · เปิดจากเมนูจัดการเซิร์ฟเวอร์เพื่อแก้ชื่อเล่น ประวัติ รูปโปรไฟล์และแบนเนอร์รายเซิร์ฟเวอร์ ใช้ Discord REST API และตรวจ Manage Server จาก OAuth และสิทธิ์ล่าสุดของกิลด์ การแก้ชื่อเล่นต้องให้ Prism มี Change Nickname การอัปโหลดรับ PNG หรือ JPEG ไม่เกิน 1 MB และตรวจรูปแบบและขนาดที่ API ด้วย ฟิลด์ว่างคืนค่าเริ่มต้น ถ้า Discord ไม่ส่ง bio ปัจจุบันกลับมา มีปุ่ม Reset bio แยก ภาพและข้อความถูกส่งไป Discord โดยตรง บริการนี้ใช้การเชื่อมต่อเดิมและไม่ต้องลง Member Worker [Discord API](https://discord.com/developers/docs/resources/guild#modify-current-member)
- **Sticky Messages** · ตั้งหนึ่งข้อความต่อห้อง และช่วงพักระหว่าง 60–3,600 วินาที Worker ส่งเฉพาะกิจกรรมแชทจากสมาชิก ไม่ต้องเปิด Message Content Intent สำหรับ Sticky อย่างเดียว ฐานข้อมูล claim แบบ atomic ข้าม Worker กันเหตุการณ์ซ้ำและข้ามกิลด์ แล้วส่ง Discord ด้วย nonce และปิด mentions ลบข้อความเดิมของ Prism หลัง Discord ยืนยันข้อความใหม่เท่านั้น การปิดจะเก็บโพสต์ล่าสุดไว้ ข้อความที่ส่งอยู่ขณะกดปิดอาจส่งสำเร็จได้ ถ้า Discord ปฏิเสธการลบ ผู้ดูแลลบโพสต์เดิมใน Discord ได้
- **Navigation** · Button roles ใช้รูปเคอร์เซอร์ Member actions ใช้รูปผู้ใช้พร้อมเฟือง Verification ใช้ลายนิ้วมือ และแต่ละเมนูใช้ไอคอน Lucide คนละตัวบนเดสก์ท็อปและมือถือ
- **ตรวจแล้ว** · TypeScript, ESLint, production build, 92 unit tests, 52 integration tests และ Worker 19 tests ผ่าน ทดสอบ schema, การแยกกิลด์, การ replay, การเก็บโพสต์เดิมเมื่อ Discord ปฏิเสธ และการปิด Sticky กับ PostgreSQL ในเครื่อง ตรวจฟอร์มทั้งสองด้วย Chromium และ API fixture ที่ 320, 390, 768 และ 1,440 px ลง migration `supabase/migrations/20261203000900_prism_sticky_messages.sql` บน Supabase แล้วและตรวจว่าเปิด RLS และ role ของ Data API อ่านตารางไม่ได้
- **งานเปิดใช้จริง** · Vercel Production ไม่มี `PRISM_MEMBER_EVENTS_TOKEN` ตรวจเฉพาะชื่อคีย์ ทดสอบ Bot Profile ในกิลด์ทดสอบด้วยบัญชี Manage Server และบทบาท Prism ที่ให้ Change Nickname ตั้ง token เดียวกันใน Vercel และโฮสต์ตาม [คู่มือ Worker](../apps/voice-worker/README.md#owner-setup-checklist) แล้ว redeploy เว็บและรัน `npm run start:members` ด้วย Worker รุ่นนี้ ตรวจ Overview ว่าเชื่อมแล้ว จากนั้นบันทึก Sticky ให้สมาชิกส่งข้อความหลังครบ cooldown และตรวจว่ามีข้อความ Prism เพียงสำเนาล่าสุด
- **งานที่เหลือจาก Blockd** · Profile Bot ยังเหลือพรีวิวแบนเนอร์ การตั้งค่าห้องเสียง และรูปแบบชื่อขั้นสูง เพิ่ม Invite Insights และ Ticket Analytics แล้วตามบันทึกด้านบน หลังเชื่อม Worker ให้ทำ Invite Tracking ก่อนและเก็บสถานะไม่ทราบแหล่งเชิญเมื่อ Discord ระบุไม่ได้ จากนั้นทำ Voice XP, Counters, Pick / Reaction Roles และ Auto Reacts แยกงาน Custom Panel templates, Shop Status, FAQ ใน Discord, Honeypot, Tickets analytics / History, Suggestions และ Scheduled Announcements ตามผลสำรวจด้านล่าง ตรวจสี่หน้าอ้างอิงที่ยังเปิดไม่ได้ก่อนสรุปความเทียบเท่าทั้งชุด

## 3 ธันวาคม 2026 · Verification Panel

Dashboard → Welcome & Goodbye → Verification ใช้ตัวเลือกห้องและยศพร้อมตัวตรวจสิทธิ์เดิมของ Button Roles มีข้อความและพรีวิวตามธีม Prism เผยแพร่ปุ่ม Accept rules ที่เซ็นสำหรับการเพิ่มยศอย่างเดียว แผง Button Roles เดิมยังสร้างปุ่มรับและถอดยศได้ทั้งคู่ การเพิ่มยศใช้ Discord Interactions เดิมและมีการตรวจสิทธิ์ยศซ้ำตอนกด

ผลตรวจบน Node 24 มี build, TypeScript, lint, unit 87 และ integration 50 ผ่าน รวมตรวจแผงยืนยันมีปุ่มเดียวและแผงเดิมมีสองปุ่ม งานที่ค้างคือทดสอบเผยแพร่ในห้องทดสอบ Discord แล้วใช้บัญชีสมาชิกกด Accept rules และตรวจว่าได้ยศที่กำหนด หากต้องการใช้ยศเพื่อเปิดห้อง ให้ตั้งสิทธิ์แต่ละห้องใน Discord และคงสิทธิ์อ่านห้องยืนยันของสมาชิกใหม่

เพิ่ม Sticky Messages ในรอบถัดมาแล้ว Invite Tracking ยังอยู่ในแผน ดูผลเทียบเมนู Blockd ด้านล่าง

<a id="blockd-dashboard-review"></a>

## 3 ธันวาคม 2026 · เทียบเมนู Blockd จากภาพอ้างอิง

เปลี่ยนไอคอนเมนู Prism เป็นรูปบ้านสำหรับ Overview และกราฟสำหรับ Analytics & insights รายการนำทางเดิมส่งไอคอนให้ทั้งเดสก์ท็อปและมือถือ ตรวจ build, TypeScript, lint, unit 87 และ integration 49 ผ่าน

| เมนูที่เห็นในภาพ Blockd | ส่วนที่เกี่ยวข้องใน Prism และงานค้าง |
| --- | --- |
| Overview และ Analytics | มี Overview, Analytics & insights และ Setup & permissions |
| All Settings และ Audit Logs | มีหน้าตั้งค่าแยกตามโมดูลและ Activity log ใช้ระบบเดิม |
| Embed Builder และ Custom Panel | มี Announcement embeds, Live alerts & embeds และ Button roles ตรวจความต่างของ Custom Panel เมื่อเปิดหน้าอ้างอิงได้ |
| Auto Reply | มี Rays · Autoresponders การตอบข้อความจริงต้องตั้ง Member Worker และ Message Content Intent |
| Profile Bot, Shop Status และ Verification | ภาพแสดงเมนูเท่านั้น ต้องตรวจขอบเขต การตั้งค่า และสิทธิ์ของแต่ละเมนูจากเว็บก่อนเพิ่ม |

### 4 ธันวาคม 2026 · ตรวจซ้ำใน Chrome

บัญชีกลับเข้า Dashboard ได้และแถบข้างของเซิร์ฟเวอร์นี้มี **34 เมนู** เพิ่ม Check Slip Premium จากรายการเดิม 33 เมนู รวมเปิดดูได้สะสม 30 เมนู หน้า Check Slip ระบุว่าเจ้าของเซิร์ฟเวอร์ Premium เชื่อม SlipOK ของตนเองเพื่อใช้ `/checkslip` และใช้ `/payment` เปิดรอรับสลิปในแชตหรือทิกเก็ต 15 นาที เลือกยอด ผู้ส่ง และเทมเพลตจาก Embed Builder ได้ หน้าที่เห็นติดสิทธิ์ Premium จึงยังไม่ได้ตรวจฟอร์มเชื่อมต่อหรือทดลองคำสั่ง Shop Status และ Auto Reply แสดงป้าย Premium ด้วย

การตรวจรอบถัดมาใน Chrome ยืนยันเพิ่มอีกสองเมนู ทำให้ตรวจสะสมได้ **32 จาก 34 เมนู**

- **Documentation** เปิดได้ มีช่องค้นหา ตัวกรองตามระบบ และแท็บคำสั่ง ตัวแปร และข้อมูลแยกตามฟังก์ชัน คู่มือแสดงรูปแบบ Panel และรายละเอียดคำสั่งกับสิทธิ์ที่เกี่ยวข้อง
- **Premium Ticket Analytics** กดแล้วขึ้นข้อความว่าต้องใช้ Premium ยืนยันข้อจำกัดจากหน้าจอด้วยบัญชีปัจจุบัน รายละเอียดรายงานภายในยังตรวจไม่ได้
- **Moderation Settings และ Ticket Settings** พบทางเข้าจาก Overview ด้วย แต่ Chrome หลุดก่อนอ่านหน้าตั้งค่าทั้งสองสำเร็จ ให้เปิดจากปุ่ม Moderation และ Ticket Settings บน Overview เมื่อเชื่อมได้อีกครั้ง

### ตรวจจาก Chrome ที่เข้าถึง Dashboard แล้ว

ตรวจเมนูหลัก 33 รายการและเปิดดู 29 หน้า ขอบเขตเป็นการอ่านหน้าจอ การบันทึก การส่งข้อความ และการเปิดใช้โมดูลยังไม่ได้ทดสอบ จากข้อผิดพลาดของการควบคุมแท็บยังเปิดยืนยัน Moderation Settings, Ticket Settings, Premium Ticket Analytics และ Documentation ไม่ได้ [Blockd Dashboard](https://blockd.online/dashboard/948612446829027389)

| กลุ่ม | สิ่งที่เห็นและแนวทางสำหรับ Prism |
| --- | --- |
| Server | Overview มีตรวจสิทธิ์ กราฟ สมาชิก บอท กิจกรรม ผลของแต่ละระบบ และจำนวนวันที่สังเกตได้ Audit Logs แยกการแก้ไขในเว็บกับเหตุการณ์ Discord พร้อมช่วงวันที่ ต่อจาก Overview และ Activity log เดิม |
| Customization และ Shop | Profile Bot มีพรีวิวแบนเนอร์ รูปแบบชื่อและการตั้งค่าห้องเสียง Custom Panel รวมเทมเพลตของหลายโมดูล Shop Status มีเวลาเปิดปิด ประกาศแยกสถานะ และเลือกเปลี่ยนชื่อห้อง Auto Reply มีรูปแบบ Plain Text กับ Embed ใช้ Embed editor และ Rays เดิมเมื่อขยาย |
| Security | Verification มีแผงกดปุ่ม แจกยศ และตั้งค่าการบันทึกเหตุการณ์ AutoMod มีตัวกรองและข้อยกเว้นรายช่อง/ยศ Secure Protection มีการเตือนการเข้าเซิร์ฟเวอร์จำนวนมากและการเปลี่ยนแปลงใน Discord Honeypot มีห้องตรวจจับ ข้อยกเว้น และประวัติ ให้ประเมิน AutoMod และ Raid Protection เดิมก่อนเพิ่มกฎ |
| Growth และ Roles | Invite Tracking แสดงอันดับกับประวัติเข้า Levels & EXP แยก XP จากข้อความกับเสียงและตั้งข้อยกเว้นได้ Server Statistics มี Discord Counters เปิดหน้า Pick Role และ Reaction Roles แล้ว Prism มี Button Roles และ Light XP จากข้อความ |
| Messages | เปิด Welcome & Leave, Auto Responder, FAQ, Sticky Messages และ Auto Reacts แล้ว ใช้ Greetings และ Rays เดิมต่อ FAQ แบบกำหนดคำตอบ และแยก Sticky / Auto Reacts เป็นตัวเลือกเฉพาะเมื่อมี Worker พร้อม |
| Tickets / Engagement | เปิด Panels, History, Giveaways, Events, Polls & Suggestions และ Announcements แล้ว Prism มีทิกเก็ตและ Transcript, Giveaways, Events, Polls และ Announcement embeds อยู่แล้ว พิจารณาคิวทีมและประวัติในระบบเดิม |

Prism มี Verification Panel และ Sticky Messages แล้ว ขั้นต่อไปคือเปิด Member Worker บน Production ทดสอบเผยแพร่ในกิลด์ทดสอบ และเริ่ม Invite Tracking โดยแสดงสถานะไม่ทราบแหล่งเชิญเมื่อ Discord ระบุลิงก์ไม่ได้

<a id="member-worker-health"></a>

## 3 ธันวาคม 2026 · รายงานสถานะ Member Worker

- ตรวจฐาน `94f4715` ตรงกับ Vercel Production และพบตาราง Wave 2 แล้ว มีโค้ด Tickets, Events/Polls, Giveaways, Auto Roles และ XP อยู่บน main ผลตรวจนี้ครอบคลุมโค้ดและ schema การทดสอบในกิลด์จริงยังค้าง
- ใช้คำขอ community-tick เดิมที่ยืนยันตัวตนด้วย relay token รายงาน Discord client readiness ทุกนาที แยกจาก Voice Worker รุ่นเก่ายังเรียก tick ได้ เก็บเฉพาะเวลาฝั่งเซิร์ฟเวอร์และ boolean ในตารางแถวเดียว รายงานหมดอายุหลัง 3 นาที Overview มีสถานะ Needs setup, Awaiting first report, Connected, Disconnected, Report expired และ Unavailable
- เว็บ build, lint, TypeScript, unit 87 และ integration 49 ผ่าน Worker typecheck, build และ 18 tests ผ่านบน Node 24.23 ใช้ TMPDIR ที่เป็น canonical path สำหรับเทสต์ catalog บน macOS ตรวจ query ด้วย PGlite ครอบคลุมตารางว่าง, upsert, สถานะ disconnected และหมดอายุ Apply migration บน Supabase แล้ว ยืนยัน RLS และไม่มีสิทธิ์ SELECT สำหรับ anon/authenticated ฐานจริงมี 0 รายงาน
- **NOT CONFIGURED** Vercel ไม่มีชื่อคีย์ PRISM_MEMBER_EVENTS_TOKEN ตอนตรวจ ตรวจเฉพาะชื่อ ไม่สามารถยืนยัน process บนโฮสต์หรือ intent จากภายนอกได้ ขั้นแรกตั้งค่าตาม [คู่มือ Worker](../apps/voice-worker/README.md) รัน Member Worker รุ่นนี้หนึ่งตัว แล้วตรวจรายงานสดและการส่ง Welcome, Goodbye และ DM กับกิลด์ทดสอบจริง อย่าใช้ heartbeat อย่างเดียวเป็นหลักฐานส่งข้อความสำเร็จ

[PR #15](https://github.com/blurdec/Prism/pull/15) ขึ้น [Production รุ่น 9f98c81](https://vercel.com/blurdecs-projects/prism-bot/Bzc2gjtv7uruWGXHLLKYcKTFHrZU) แล้ว ตรวจหลัง deploy ว่า Dashboard และ Status ตอบ 200 และ API Greetings ตอบ 401 เมื่อยังไม่ล็อกอิน

ลำดับงานส่งต่อสำหรับรอบถัดไป

1. เชื่อม Member Worker แล้วใช้สมาชิกทดสอบเข้าและออก ตรวจ Welcome, DM, Auto Role, Goodbye และกราฟสมาชิกในกิลด์เดียวกัน
2. Staff Management เป็นข้อเสนอถัดไป ใช้ Tickets และ Moderation เดิมทำคิวงาน แสดงผู้รับผิดชอบ และตรวจสิทธิ์เข้าถึง Transcript
3. ทดสอบ Voice Worker และ Lavalink บนโฮสต์ก่อนเพิ่ม Music Control และ Private Voice Rooms ใน Dashboard

Polls, Events, Giveaways และ XP มีโค้ดบน main แล้ว งานที่ค้างคือทดสอบกับ Discord จริง

## สถานะ Production ที่ยืนยันล่าสุด

- 7 ธันวาคม 2026: Production รุ่น `6a03d9b` (main) READY ใน `prism-bot` deployment `dpl_D8NYUhoyS1eapFSDXC4ELapjNZbF` · `/demo`, `/th/demo`, `/en/demo` ตอบ 301 ไปหน้าแรก · ยังไม่ได้ตรวจ `/dashboard/[guildId]` ทุกแท็บด้วยบัญชีที่ล็อกอิน (ต้องใช้ Claude in Chrome บนเครื่องเจ้าของ)
- 3 ธันวาคม 2026 14:14 UTC: Production รุ่น `0396678` (PR #11) สถานะ Ready ตรงกับ `main` `/api/status` ตอบ 200 Web และ Interactions up ฐานข้อมูล degraded (1,340 ms) Shards, Lavalink และ Supabase Auth ยังไม่ได้ตั้งค่า
- เวอร์ชันโค้ดล่าสุดที่ตรวจบน Production คือ [`28e41e4`](https://github.com/blurdec/Prism/commit/28e41e4df48457c2e4b183b9a6d18a32226050d9) ในโครงการ `prism-bot` โดยใช้ Root Directory `apps/web` [Deployment](https://vercel.com/blurdecs-projects/prism-bot/BRGKK2peBrZAuJXFeySjdZjx1E6B)
- Navbar คืนเมนู **Features, Commands, Docs** แล้ว ตรวจเมนูเดสก์ท็อป 1024px เมนูมือถือ 390px และทางลัดค้นหาบนเว็บจริง ฉบับนี้เป็นฐานสำหรับแก้ Navbar ครั้งถัดไป
- หน้าแรกและ `/demo` ตอบ HTTP 200 ส่วน `/message-studio` ตอบ 307 ไป `/dashboard?view=embeds` การบันทึกและส่ง Embed ด้วยบัญชีแอดมินจริงยังรอทดสอบ
- เมื่อ 03:41 UTC ตัวตรวจรายงาน Web และ Interactions ทำงาน ฐานข้อมูลตอบช้าประมาณ 1.26 วินาที สถานะ Lavalink และ Supabase Auth ยังไม่ได้ตั้งค่าตัวตรวจ ประวัติ Uptime ยังไม่พร้อม และ `/api/notifications` ตอบ HTTP 503 (ผลตรวจก่อนเปลี่ยน API แจ้งเตือน) [สถานะเว็บ](https://prism-bot-community.vercel.app/status)

## ฟีเจอร์บนเว็บและงานต่อ

| ฟีเจอร์ | สถานะล่าสุด | งานต่อและตำแหน่งโค้ด |
| --- | --- | --- |
| เว็บหลัก โลโก้ Navbar และทางลัด | ขึ้น Production | Navbar มี Features, Commands, Docs และ Status พร้อมรูป P วงแสง ตรวจ Safari บน iPad จริงหากมีรายงานไอคอนค้าง เริ่มที่ `apps/web/components/shell/navigation.tsx` และ `apps/web/public` |
| Server setup (จัดห้องจริง) | deploy Production แล้ว (PR #20) ป้าย Requires setup | ทดสอบในกิลด์ทดสอบ ดู [ส่วน A](#server-setup-wizard) เริ่มที่ `apps/web/lib/server-setup` |
| Sound Lab และตัวอย่างแดชบอร์ดบนหน้าแรก | ลบหน้า `/demo` แล้ว (7 ธ.ค. 2026) `/demo` redirect 301 ไปหน้าแรก | ตัวเล่นเพลง ห้อง และแถบแท็บที่หน้าแรกใช้ย้ายไป `apps/web/components/product/` |
| Discord Invite, OAuth และแดชบอร์ด | ยืนยันการพาไป Discord และการเข้าถึงหน้าแดชบอร์ดแล้ว | ใช้บัญชีแอดมินในเซิร์ฟเวอร์ทดสอบเพื่อยืนยัน callback, การเลือกเซิร์ฟเวอร์, การบันทึกค่า และการปฏิเสธบัญชีที่ไม่มีสิทธิ์ เริ่มที่ `apps/web/app/api/auth` กับ `apps/web/lib/dashboard` |
| Dashboard บนมือถือ | แก้โลโก้ยืดเต็มความกว้าง ใช้แถบสลับเซิร์ฟเวอร์แบบย่อและเมนูเปิดทางซ้าย มีเนื้อหาขึ้นทันทีด้านล่าง | ตรวจ Safari บน iPhone จริงหลังล็อกอิน ตรวจเปิดหมวด Activity log, Live alerts และสลับเซิร์ฟเวอร์ เริ่มที่ `apps/web/components/dashboard/mobile-dashboard-menu.tsx` |
| Welcome & Goodbye | แยก 3 หน้า พร้อมตัวเลือกข้อความ/Embed พรีวิว และเก็บกฎใน private schema `prism_greetings` | Member Worker ใช้ `npm run start:members` ไม่ต้องใช้ Lavalink เปิด Server Members Intent และแชร์ Relay token กับ Vercel แล้วทดสอบบันทึกและ join/leave/DM จริง |
| Anti-spam | Dashboard → Moderation → Anti-spam ใช้ Discord AutoMod สำหรับ Spam content และ Mention spam แยกปุ่มบันทึก ใช้กฎของ Discord โดยตรงและไม่ต้องเริ่ม Voice Worker | ให้บัญชีแอดมินและ Prism มี Manage Server จากนั้นทดสอบเปิดกฎ เปลี่ยนเพดาน และใช้บัญชีสมาชิกแท็กเกินเพดานในเซิร์ฟเวอร์ทดสอบ กฎที่ผู้ใช้อื่นสร้างไว้ให้ปรับใน Discord |
| Embed Editor | โค้ดและ API ขึ้น Production ตัวรับปฏิเสธผู้ที่ยังไม่ล็อกอิน | ใช้บัญชีแอดมินกับห้องทดสอบเพื่อตรวจรายชื่อห้อง บันทึกร่าง ส่งข้อความ และลองส่งซ้ำด้วยรหัสคำขอเดิม เริ่มที่ `apps/web/app/api/embeds` และ `apps/web/components/dashboard/embed-editor.tsx` |
| เพลง Discord ผ่าน Lavalink | มี Dedicated Worker และ Docker Compose ยังไม่ยืนยันว่าโฮสต์ Production ทำงาน | ทดสอบโฮสต์ที่เปิดต่อเนื่อง จากนั้นใช้ `!prism play`, `queue`, `skip` และ `stop` ในห้องเสียงทดสอบ เชื่อมการตรวจสุขภาพเมื่อมีปลายทางที่เหมาะสม [คู่มือ Voice Worker](../apps/voice-worker/README.md) |
| Twitch LIVE และข้อความแจ้งเตือน | Editor รองรับช่อง Twitch สูงสุด 5 ช่องต่อเซิร์ฟเวอร์ Vercel Production ยังไม่มีค่าตั้ง EventSub | ตรวจค่าตั้ง Twitch/EventSub และ scheduler ตาม README จากนั้นทดสอบการ subscribe, แจ้งเตือนในห้องทดสอบ และ retry เริ่มที่ `apps/web/app/api/webhooks/twitch` กับ `apps/web/app/api/notifications` |
| YouTube และ TikTok LIVE | ขึ้น Production แล้ว มีตัวเลือกใน Dashboard เพิ่มได้สูงสุด 5 บัญชีต่อแพลตฟอร์มต่อเซิร์ฟเวอร์ และ migration Supabase แล้ว | ตั้ง `YOUTUBE_DATA_API_KEY`, `CRON_SECRET` และ scheduler ให้ YouTube ตรวจตามเวลา เชื่อมตัวส่งเหตุการณ์ TikTok LIVE ที่ได้รับอนุญาตพร้อม `TIKTOK_LIVE_RELAY_SECRET` แล้วทดสอบบัญชีจริงในห้อง Discord ทดสอบ ดู [ขั้นตอนตั้งค่า](../README.md#แจ้งเตือน-youtube-และ-tiktok-live) |
| คลังการ์ด กาชา เครดิต และมินิเกม | Wave 3: Shards แบบ atomic พร้อม idempotency key ประวัติธุรกรรม daily/work และ coinflip/dice คลังการ์ดและกาชายังเป็นเดโม | ทดสอบในกิลด์ทดสอบ จากนั้นค่อยต่อ inventory การ์ดกับ `prism.transactions` [รายละเอียด](#wave-3-server-tools) |
| Light · Levels | Wave 2: XP จากข้อความพร้อม cooldown ในฐานข้อมูล ยศรางวัล ประกาศเลเวล `/rank` และ leaderboard แบบไม่ระบุตัวตนจาก `prism.member_levels` | เชื่อม Member Worker แล้วทดสอบในกิลด์ทดสอบ [รายละเอียด](#wave-2-community) |
| จัดห้อง ห้องเสียงส่วนตัว และงานม็อด | Wave 3: Chambers (ห้องเสียงส่วนตัว), Starboard, Scheduled messages, Auto delete/Slowmode, Staff managers และ Anti-nuke | เชื่อม Member Worker แล้วทดสอบ permissions, การรันซ้ำ และ cooldown การเปลี่ยนชื่อ [รายละเอียด](#wave-3-server-tools) |
| Ticket และ Transcript | Wave 2: Panel แบบ Components V2 หนึ่งหมวด เปิด → รับเรื่อง → ปิด ผ่าน Discord Interactions และ Transcript v2 เก็บใน `prism_community.ticket_transcripts` เปิดผ่านลิงก์ 60 วินาทีหลังตรวจสิทธิ์ | ทดสอบวงจรในกิลด์ทดสอบ จากนั้นค่อยเพิ่มหลายหมวด รายการสำหรับทีม และรายงาน [รายละเอียด](#wave-2-community) |
| Events, Polls, Giveaways และ Rays | Wave 2: สร้าง Scheduled Event, โพสต์ Poll แบบ native, Giveaway หนึ่งสิทธิ์ต่อคน สุ่มครั้งเดียว และ Custom commands / Autoresponders | ทดสอบในกิลด์ทดสอบ Autoresponders ต้องเปิด Message Content [รายละเอียด](#wave-2-community) |
| กระดานอันดับ | หน้าเว็บเปิดได้ การเผยแพร่ข้อมูลจริงต้องกำหนดเซิร์ฟเวอร์ | ตรวจตาราง `prism.*` และตั้ง `PRISM_PUBLIC_LEADERBOARD_GUILDS` เมื่อมีเซิร์ฟเวอร์ยินยอม จากนั้นตรวจว่าข้อมูลสาธารณะปกปิดตัวตน |
| Support Server, Top.gg, Voter และ Pro | รองรับลิงก์ผ่านค่าตั้ง หน้า Plans มี Free และ Roadmap | รอลิงก์ที่ยืนยันแล้วสำหรับ `PRISM_SUPPORT_DISCORD_URL` และ `PRISM_TOP_GG_URL` งานสิทธิ์ Voter, SKUs และ Entitlements ยังอยู่ในแผน |
| ภาษาและ Analytics | เว็บปัจจุบันใช้ภาษาอังกฤษ Web Analytics ส่ง pageview จากหน้าสาธารณะและตัด query/fragment | งานรองรับไทย/อังกฤษเต็มรูปแบบยังค้าง เริ่มที่ `apps/web/lib/i18n.ts` ตรวจ metadata และการเลือกภาษาก่อนเปลี่ยนเส้นทาง |
| สถานะและ Uptime | หน้า Status มีการ์ดและค้นหา Discord Gateway Shard เพิ่มแล้ว ตาราง `prism_status.gateway_snapshot` พร้อมรับข้อมูล | ตั้ง `PRISM_SHARD_STATUS_TOKEN` ให้ตรงกันบน Vercel และ Voice Worker และตั้ง `PRISM_SHARD_STATUS_ORIGIN` บน Worker แล้วตรวจรายงานสดที่ `/api/status` งานประวัติ 30 วันยังค้าง |

## บริบทจาก branch และข้อกำหนด

- [PR #1](https://github.com/blurdec/Prism/pull/1) (`codex/prism-discord-starter` ปิดและลบ branch แล้ว 4 ธันวาคม 2026 กู้ได้จากปุ่ม Restore branch ใน PR) มีโค้ดทดลองทิกเก็ต การ์ดแบบบันทึกในเครื่อง จัดห้อง และห้องเสียงส่วนตัว โค้ดชุดนี้ยังไม่ได้เปิดใช้จริง ระบบปัจจุบันใช้ PostgreSQL และแยก Voice Worker สำหรับ Lavalink ต้องย้ายส่วนที่ใช้ได้และทดสอบก่อนนำขึ้น
- [PR #4](https://github.com/blurdec/Prism/pull/4) (`feature/full-systems-foundation` ปิดและลบ branch แล้ว 4 ธันวาคม 2026 กู้ได้จากปุ่ม Restore branch ใน PR) มี Message Studio รุ่นทดลอง เว็บจริงใช้สิทธิ์ของตัวแก้ Embed ในแดชบอร์ดผ่านทางลัด `/message-studio`
- รักษาการตรวจลายเซ็น Ed25519 บน raw body และการตอบรับ Discord ภายใน 3 วินาที งานเสียงระยะยาวอยู่บน Worker ที่ใช้ DAVE ธุรกรรมเครดิต การ์ด และ webhook ใช้ atomic update, locking และ unique idempotency key ตามขอบเขตงาน
- งานหน้าเว็บใช้ Vector Icons และตรวจเมนูมือถือเมื่อเปลี่ยน Navigation งานตรวจสอบหรือออกแบบในรีโปนี้ควรอ้างสถานะที่ทดสอบจริงก่อนใช้ป้ายว่าเปิดใช้งานแล้ว

<a id="wave-4-readiness"></a>

## 4 ธันวาคม 2026 · Wave 4: Go-live readiness

ก่อนเริ่มตรวจ `main` และ Production ตรงกัน PR #1, #2, #4, #7, #8 ไม่แตะไฟล์ชุดนี้ เจ้าของเลือกขอบเขต Wave 4 เป็นตัวตรวจความพร้อมใช้งานจริง เพราะทุกฟีเจอร์ Wave 1–3 ยังเป็น Needs setup

**โค้ด** `lib/dashboard/readiness.ts` (ฟังก์ชันล้วน `evaluateReadiness`, `readInteractions`, `readIntents`) · `lib/dashboard/readiness-server.ts` (`getReadiness` อ่าน Discord 5 ครั้งและค่าตั้ง 3 ชุดต่อคำขอ ใช้ React `cache`) · `components/dashboard/readiness-report.tsx` แสดงในหน้า Setup & permissions เหนือผลตรวจยศเดิม · ย้าย `channelPermissions` ไป `lib/discord/permissions.ts` และ re-export จาก `lib/notifications/discord.ts` · ไม่มี migration ไม่มี API ใหม่ หน้า Setup เปิดได้เฉพาะแอดมินเหมือนเดิม (Manager ไม่เห็น)

**สิ่งที่ตรวจ** สิทธิ์ของ Prism ระดับเซิร์ฟเวอร์ตามโมดูล (เช่น Move Members สำหรับ Chambers, View Audit Log สำหรับ Anti-nuke, Timeout/Kick/Ban ตามการลงโทษของ Raid) · สิทธิ์ในห้องที่เลือกโดยคิด overwrite (View, Send, Embed, Read History, Manage Messages, Connect) · ห้องถูกลบหรือผิดประเภท · ยศที่ Prism ต้องให้อยู่ใต้ยศสูงสุดของ Prism และไม่ใช่ managed · Interactions Endpoint URL ตรงกับ `/api/discord/interactions` ของเว็บนี้ · Server Members และ Message Content Intent (นับทั้งแบบ limited) · สถานะ Member Worker จาก `prism_status.member_worker_health` · Message Content เป็น “Optional” สำหรับ Starboard และ Server logs ส่วน Autoresponders ต้องมี

| สถานะ | รายการ | รายละเอียด |
| --- | --- | --- |
| PASS | เว็บ | Node 24.23.0: lint, typecheck, build, unit 127 (+10) และ integration 66 (+3) ผ่าน ครอบคลุมไม่มีสิทธิ์ (ขาด Move Members, overwrite ปฏิเสธ Send Messages, ยศสูงกว่า Prism, Administrator ผ่านทุกข้อ), ข้อมูลว่าง (ไม่มีค่าตั้ง = Off ทุกโมดูล, อ่านฐานข้อมูลไม่ได้ = Can’t check, ไม่มี bot token ไม่เรียก Discord, Prism ไม่อยู่ในเซิร์ฟเวอร์) และการรันซ้ำ (ผลเท่าเดิม input ไม่เปลี่ยน เรียกเฉพาะ GET ของกิลด์นี้) |
| PASS | Worker | 27 tests ผ่าน (ไม่ได้แก้ Worker) |
| PASS | หน้าจอ | Chrome ที่ 390 และ 1280px ด้วยข้อมูลจำลอง ไม่มีส่วนล้นหรือ console error |
| NOT CONFIGURED | กิลด์จริง | ยังไม่ได้เปิดหน้า Setup ด้วยบัญชีแอดมินจริง จึงยังไม่เห็นผลจริงของกิลด์ทดสอบ |

**ต้องทดสอบจริงในกิลด์ทดสอบ** (1) เปิด Setup & permissions ด้วยบัญชีแอดมิน ดูว่า Interactions endpoint และ intents ตรงกับ Developer Portal (2) ถอด Move Members จาก Prism แล้วดูว่า Chambers เป็น Needs setup (3) ลบห้อง Starboard แล้วดูว่าขึ้นว่าห้องหายไป (4) เลื่อนยศ Auto role ให้สูงกว่า Prism แล้วดูคำแนะนำ (5) เปิด Member Worker แล้วดูว่าข้อ Member Worker ผ่าน

**ข้อจำกัด** ตรวจ `PRISM_MEMBER_MESSAGE_CONTENT` บน Worker ไม่ได้ · ห้องของ Scheduled messages แต่ละรายการตรวจตอนสร้างแล้ว จึงไม่ตรวจซ้ำที่นี่ · โมดูลที่เพิ่มหลัง Wave 3 (Sticky, Reaction roles, Invite tracking, Shop status, FAQ) ยังไม่อยู่ในรายการ · ไม่มีปุ่ม Re-check แยก ให้ reload หน้า

<a id="wave-3-server-tools"></a>

## 3 ธันวาคม 2026 · Wave 3: Shards, Profiles, Chambers, เครื่องมือเซิร์ฟเวอร์, Staff และ Anti-nuke

ก่อนเริ่มตรวจ `main` และ Production (Wave 2) ตรงกัน PR #1, #2, #4, #7, #8 ไม่แตะไฟล์ชุดนี้ `/api/status` บน Production รายงาน Lavalink `unconfigured` จึงข้ามข้อ e) Music control จาก Dashboard ตามเงื่อนไขของงาน ใช้ตารางเดิม `prism.wallets`, `prism.transactions`, `prism.member_levels` และ `prism.audit_logs` ไม่สร้างตารางซ้ำ Anti-nuke ทำเป็นงานสุดท้ายหลังเจ้าของอนุมัติ ค่าเริ่มต้นแจ้งเตือนอย่างเดียว

**ข้อมูล** migration `20261203001000_prism_wave3.sql` รันซ้ำได้ · `prism.wallets` เพิ่ม `last_daily`, `last_work_at`, `updated_at` · `prism.transactions` เพิ่ม `idempotency_key` (unique ต่อกิลด์), `balance_after`, `actor_id`, `details` · ตารางใหม่ใน `prism_community`: `member_profiles` (bio ≤160 ตัว), `member_facets`, `chambers` (เจ้าของหนึ่งห้องต่อกิลด์), `starboard_posts`, `scheduled_messages` (request key ไม่ซ้ำ, ทำซ้ำ 0/24/168 ชั่วโมง, ล้มเหลวหลัง 3 ครั้ง) · Anti-nuke บันทึกใน `prism.audit_logs` ด้วย partial unique index กันซ้ำ · ค่าตั้งใน `prism.guilds.settings_json` คีย์ `shards`, `profiles`, `chambers`, `starboard`, `reminders`, `autoDelete`, `staff`, `antiNuke` · เปิด RLS และ revoke จาก anon/authenticated ทุกตาราง

**โค้ด** `lib/community/` (`tools.ts` ฟังก์ชันล้วน, `tools-db.ts` SQL, `tools-runtime.ts` คำสั่งและเหตุการณ์, `staff.ts`, `tool-requests.ts`, `tool-routes.ts`) · API `app/api/dashboard/{shards,profiles,chambers,starboard,scheduled,auto-delete,staff,anti-nuke}` · คำสั่ง `/shards`, `/profile`, `/chamber`, `/remind` ตอบแบบ deferred (ephemeral) · relay รับ voice, reaction และ audit log และส่งกฎฟีเจอร์กลับให้ Worker · `community-tick` รัน Giveaway, Scheduled และ Auto delete คู่ขนาน · `authorize(..., module)` ให้ Manager เข้าเฉพาะโมดูลที่อนุญาต · UI `shards-panel`, `profiles-panel`, `chambers-panel`, `server-tools-panel`, `staff-panel`, `anti-nuke-panel` · Worker เพิ่ม intent GuildVoiceStates, GuildMessageReactions, GuildModeration

| สถานะ | รายการ | รายละเอียด |
| --- | --- | --- |
| PASS | เว็บ | Node 24.23.0: lint, typecheck, build, unit 104 และ integration 58 (รวมกับ main ล่าสุด) ผ่าน ครอบคลุมไม่มีสิทธิ์ (ไม่มี Manage Channels/Manage Messages, Prism ไม่มี Move Members/View Audit Log/Manage Roles, Manager เข้าโมดูลที่ไม่ได้รับไม่ได้, Manager แก้ Staff/Anti-nuke ไม่ได้), ข้อมูลว่าง (ไม่มีกระเป๋า, ไม่มีโปรไฟล์, ไม่มีรายการตั้งเวลา) และการรันซ้ำ (daily วันเดียวกัน, interaction id เดิม, request key เดิม, เข้า lobby ซ้ำ, เปลี่ยนชื่อห้องภายใน 10 นาที) |
| PASS | Worker | typecheck และ 22 tests ผ่าน (รวม Sticky จาก main) |
| PASS | SQL | PGlite: migration รันซ้ำได้, daily/work/เดิมพัน/ปรับยอด, เดิมพันพร้อมกันไม่ติดลบ, แยกกิลด์, Facets, Chambers, Starboard claim และ retry, Scheduled จำกัดจำนวน lease ทำซ้ำ และล้มเหลวหลัง 3 ครั้ง, Anti-nuke กันซ้ำและนับในช่วงเวลา |
| PASS | หน้าจอ | Chrome ที่ 390 และ 1280px ด้วย API จำลอง ทั้ง 8 หน้า ไม่มีส่วนล้นแนวนอนหรือ console error |
| NOT CONFIGURED | Member Worker | ยังไม่มี `PRISM_MEMBER_EVENTS_TOKEN` และโฮสต์ Worker: Chambers, Starboard, Anti-nuke, Scheduled และ Auto delete ยังไม่ทำงาน (คำสั่ง slash ทำงานได้เมื่อมี Interactions endpoint) |
| NOT CONFIGURED | Music control | Lavalink บน Production ยังไม่ตั้งค่า ไม่ได้ทำในรอบนี้ |
| NOT CONFIGURED | Interactions endpoint | ยังไม่ได้ยืนยัน Interactions Endpoint URL ใน Developer Portal |
| NOT CONFIGURED | สิทธิ์ของ Prism | ต้องให้ Move Members, Manage Channels, View Audit Log, Manage Messages และ Read Message History ในกิลด์ทดสอบ |

**ต้องทดสอบจริงในกิลด์ทดสอบ** (1) `/shards daily` สองครั้ง ต้องได้ครั้งเดียว (2) เดิมพันสองครั้งพร้อมกันด้วยยอดเกือบหมด ต้องไม่ติดลบ (3) แจก Facet แล้วดู `/profile` (4) Chamber: เข้า lobby สองครั้ง, เปลี่ยนชื่อสองครั้งใน 10 นาที, lock/unlock, ออกจนห้องว่าง (5) Starboard: ถึงเกณฑ์และติดดาวข้อความตัวเอง (ต้องไม่นับ) (6) ตั้งข้อความรายสัปดาห์และ `/remind` (7) Auto delete กับข้อความที่ปักหมุด (ต้องไม่ลบ) และตั้ง Slowmode (8) ยศ Manager เห็นเฉพาะโมดูลที่อนุญาต (9) Anti-nuke โหมดแจ้งเตือน ลบห้องทดสอบ 3 ห้องภายในช่วงเวลา

**ข้อจำกัด** Leaderboard ของ Shards และ Profiles ไม่แสดงชื่อ · Chamber เปลี่ยนชื่อได้ครั้งเดียวต่อ 10 นาที (ตามขีดจำกัด Discord) · Starboard นับผู้กดสูงสุด 100 คนและต้องเปิด Message Content เพื่อคัดลอกข้อความ · Auto delete สแกน 100 ข้อความล่าสุดต่อห้องต่อนาที · Anti-nuke ไม่แบนเอง โหมด strip ถอดเฉพาะยศอันตรายที่ต่ำกว่า Prism · Music control ยังไม่ทำ

<a id="wave-2-community"></a>

## 3 ธันวาคม 2026 · Wave 2: Tickets, Events, Polls, Giveaways, Light และ Rays

ก่อนเริ่มตรวจ `main` และ Production ที่ `1a3934b` (Wave 1) ตรงกัน PR #1, #2, #4, #7, #8 ไม่แตะไฟล์ชุดนี้ `prism.tickets` และ `prism.member_levels` บน Supabase ว่าง (0 แถว) Vercel ไม่มีค่าตั้ง Supabase Storage (ไม่มี service role key) จึงเก็บ Transcript ใน PostgreSQL ส่วนตัวแทน และออกลิงก์ 60 วินาทีจากเว็บเอง ย้ายรูปแบบที่ใช้ได้จาก `codex/prism-discord-starter` (PR #1 ปิดแล้ว) (สิทธิ์ห้องแบบ overwrite, ทิกเก็ตเปิดได้คนละหนึ่ง, ลำดับเปิด/รับเรื่อง/ปิด) มาเขียนใหม่บน REST และ PostgreSQL ไม่ได้คัดลอกบอท discord.js ทั้งชุด

**ข้อมูล** ขยายตารางเดิม: `prism.tickets` เพิ่ม `owner_id`, `channel_id`, `claimed_by`, `closed_by`, `closed_at`, check สถานะ และ unique index ทิกเก็ตเปิดได้หนึ่งใบต่อสมาชิกต่อเซิร์ฟเวอร์ · `prism.member_levels` เพิ่ม `last_message_xp_at` และ index อันดับ · ตารางใหม่ใน schema ส่วนตัว `prism_community`: `ticket_transcripts` (ลบตาม `transcriptDays`), `giveaways` (unique request key), `giveaway_entries` (primary key กันเข้าซ้ำ) · partial unique index บน `prism.audit_logs` กันโพสต์ Poll/Event ซ้ำด้วย request id · ค่าตั้งใน `prism.guilds.settings_json` คีย์ `tickets`, `levels`, `customCommands`, `autoresponders` และ mirror สวิตช์เดิม `ticketEnabled`, `xpEnabled`, `levelNotifications` · migration `20261203000700_prism_community.sql` เปิด RLS ทุกตารางและ revoke จาก anon/authenticated

**โค้ด** `lib/community/` (settings, levels, tickets, posts, runtime, commands, database, request) · API `app/api/dashboard/{tickets,community,levels,automation}` · `app/api/transcripts/[ticketId]` (ตรวจ HMAC และอายุ 60 วินาที) · `app/api/webhooks/community-tick` (Worker เรียกทุกนาทีเพื่อจบ Giveaway) · Interactions รับปุ่ม `prism:ticket:*`, `prism:giveaway:*`, `/rank` และ custom commands · relay รับ `message` และตอบกฎข้อความกลับให้ Worker · UI `tickets-panel.tsx`, `community-panel.tsx`, `levels-panel.tsx`, `automation-panel.tsx`, `form-kit.tsx` · Worker `MessageGate`, `matchTrigger` และ tick

| สถานะ | รายการ | รายละเอียด |
| --- | --- | --- |
| PASS | เว็บ | Node 24.23.0: lint, typecheck, build, unit 86 (+10) และ integration 49 (+5) ผ่าน ครอบคลุมไม่มีสิทธิ์ (ไม่มี session, origin ผิด, ไม่มี Manage Server, Prism ไม่มี Manage Channels/Manage Roles/Create Events, ยศรางวัลสูงกว่า Prism), ข้อมูลว่าง (ไม่มีแถวกิลด์, ไม่มีผู้เข้าร่วม, ไม่มี XP) และการรันซ้ำ (request id เดิม, nonce เดิม, ปุ่มกดซ้ำ, ลิงก์หมดอายุ) |
| PASS | Worker | typecheck และ 18 tests (+3) ผ่านด้วย `node --import tsx --test tests/*.test.ts` |
| PASS | SQL | รันฟังก์ชันจริงใน `lib/community/database.ts` กับ PGlite: migration รันซ้ำได้, ทิกเก็ตเปิดได้หนึ่งใบ, claim/close ครั้งเดียว, แยกกิลด์, transcript หมดอายุ, กันคำขอซ้ำ, giveaway เข้าได้ครั้งเดียว สุ่มครั้งเดียว reroll ไม่ซ้ำผู้ชนะเดิม, XP cooldown, level ขึ้นครั้งเดียว, leaderboard ไม่มีตัวตน, RLS เปิดและไม่มีสิทธิ์ anon/authenticated |
| PASS | หน้าจอ | Chrome ที่ 390 และ 1280px ด้วย API จำลอง ทั้ง 7 หน้า ไม่มีส่วนล้นแนวนอน เปิด Transcript ผ่านลิงก์ได้ ส่ง Poll ซ้ำแสดงข้อความชัด |
| NOT CONFIGURED | Member Worker | Vercel ยังไม่มี `PRISM_MEMBER_EVENTS_TOKEN` และยังไม่มีโฮสต์ Worker: Light, Autoresponders และการจบ Giveaway อัตโนมัติยังไม่ทำงาน (กด End now ได้) |
| NOT CONFIGURED | Message Content | Autoresponders ต้องเปิด Message Content Intent และ `PRISM_MEMBER_MESSAGE_CONTENT=true` Transcript ของบอทที่ไม่ได้เปิด intent จะเห็นเฉพาะข้อความของ Prism และข้อความที่ mention Prism |
| NOT CONFIGURED | Interactions endpoint | ปุ่มทิกเก็ต/giveaway, `/rank` และ custom commands ต้องตั้ง Interactions Endpoint URL ใน Developer Portal เป็น `/api/discord/interactions` ของ Production (ยังไม่ได้ยืนยันในรอบนี้) |

**ต้องทดสอบจริงในกิลด์ทดสอบ** (1) ตั้งหมวดและยศทีม เผยแพร่ Panel กดเปิดทิกเก็ตสองครั้งแล้วดูว่าได้ห้องเดียว ทีมกด Claim สมาชิกกด Close ดูว่าห้องถูกล็อกและมี Transcript ในหน้า Tickets (เปิดลิงก์หลัง 60 วินาทีต้องหมดอายุ) (2) สร้าง Event แบบสถานที่และแบบห้องเสียง (3) โพสต์ Poll แล้วลองโหวตซ้ำ (4) เริ่ม Giveaway กด Enter ซ้ำ ลองยศที่กำหนด กด End now และ Reroll (5) เปิด Light ตั้ง cooldown 30 วินาที แชตจนขึ้นเลเวล ดูยศรางวัลและ `/rank` (6) เพิ่ม Custom command ที่ให้ยศ ลองยศที่สูงกว่า Prism (7) Autoresponder หลังเปิด Message Content

**ข้อจำกัด** ทิกเก็ตหนึ่งหมวดและหนึ่ง Panel ต่อเซิร์ฟเวอร์ · Transcript เก็บสูงสุด 1,000 ข้อความล่าสุด ไฟล์แนบเก็บเพียงชื่อและขนาด · ประวัติ Poll ใน Dashboard แสดงเฉพาะที่โพสต์จาก Dashboard · Leaderboard ใน Dashboard ไม่แสดงชื่อตามกติกาเดียวกับหน้าสาธารณะ

<a id="wave-1-moderation-safety"></a>

## 3 ธันวาคม 2026 · Wave 1: Moderation และความปลอดภัยของเซิร์ฟเวอร์

ก่อนเริ่มตรวจ `main` และ Production ที่ `b610c56` ตรงกัน PR #1, #2, #4, #7, #8 ยัง mergeable=false และไม่แตะไฟล์ moderation, member relay หรือ worker ตาราง `prism.guilds`, `prism.audit_logs` และ `prism.member_levels` บน Supabase ยังว่าง (0 แถว) `prism.audit_logs` มี FK ไป `prism.guilds` จึงสร้างแถวกิลด์ (ชื่อจาก Discord) ก่อนบันทึกครั้งแรก

**ข้อมูล** ไม่มีตารางใหม่ ค่าตั้ง 4 คีย์ใน `prism.guilds.settings_json` (`serverLogs`, `joinRoles`, `immunityRoles`, `raidProtection`) บันทึกทีละคีย์ด้วย `||` เคส `moderation.warn|timeout|timeout_removed|kick|ban` เหตุการณ์ `raid.*`, `autorole.failed` และ `serverlog.*` อยู่ใน `prism.audit_logs` (serverlog เก็บเฉพาะ event type, member ID, channel ID, HTTP status และถูกลบตาม `retentionDays`) migration `20261203000600_prism_safety_audit_indexes.sql` เพิ่ม index สองตัว ยืนยัน RLS และ revoke จาก anon/authenticated

**โค้ด** `lib/safety/` (settings, risk, events, roles, cases, engine, database, request) · API `app/api/dashboard/safety` (GET/PATCH รวม lockdown) และ `app/api/dashboard/cases` (GET filter/page, POST warn) · relay `app/api/webhooks/member-events` รับ `member-roles`, `message-delete`, `message-edit`, `channel`, `autorole` และตอบ `{ logEvents, followUp }` · Member actions ตรวจ Protected roles แบบ fail closed และบันทึกเคส · AutoMod ใส่ `exempt_roles` ให้กฎใหม่และ sync เมื่อบันทึก Protected roles · UI `components/dashboard/safety-editor.tsx`, `cases-panel.tsx` · Worker `src/member-relay.ts` และ `src/member-events.ts`

| สถานะ | รายการ | รายละเอียด |
| --- | --- | --- |
| PASS | เว็บ | Node 24.23.0: lint, typecheck, build, unit 76 (+18) และ integration 44 (+5) ผ่าน ครอบคลุมไม่มีสิทธิ์ (ผู้ใช้ไม่มี Manage Server, ไม่มี Timeout Members, Prism ไม่มี Manage Roles/Ban), ข้อมูลว่าง (ไม่มีแถวกิลด์, ค่าเสีย) และการรันซ้ำ (join ซ้ำไม่ให้ยศซ้ำ, log ใช้ nonce เดิม, warn ซ้ำภายใน 120 วินาทีไม่สร้างเคสซ้ำ, lockdown ที่เปิดอยู่ไม่ถูกต่อเวลา) |
| PASS | Worker | typecheck และ 15 tests (+6) ผ่านทั้ง `npm test` และ `node --import tsx --test tests/*.test.ts` (เพิ่ม tsx ใน devDependencies) |
| PASS | SQL | รันฟังก์ชันจริงใน `lib/safety/database.ts` กับ PGlite ผ่าน socket: สร้างกิลด์ก่อน FK, บันทึกโมดูลแยกกัน, กันเคสซ้ำ, ตัวกรองและหน้า 2, แยกกิลด์, ลบ serverlog เก่าแต่เก็บ raid, นับ join ตามช่วงเวลา, ไม่มีสิทธิ์ anon/authenticated |
| PASS | หน้าจอ | Chrome ที่ 390 และ 1280px ด้วย API จำลอง ทั้ง 5 หน้า ไม่มีส่วนล้นแนวนอน บันทึก auto role ส่ง payload ถูกต้อง ยศที่สูงกว่า Prism ถูกปิดไว้ ข้อผิดพลาดของ warn แสดงชัด |
| NOT CONFIGURED | Member Worker | Vercel ยังไม่มี `PRISM_MEMBER_EVENTS_TOKEN` และยังไม่มีโฮสต์ Worker Server logs, Auto roles และ Raid protection จึงยังไม่รับเหตุการณ์จริง และคงป้าย Needs setup |
| NOT CONFIGURED | Message Content | ข้อความในบันทึกต้องเปิด Message Content Intent และตั้ง `PRISM_MEMBER_MESSAGE_CONTENT=true` |

**ต้องทดสอบจริงในกิลด์ทดสอบ** (หลังเชื่อม Worker) (1) บันทึก Protected roles แล้วดูว่ากฎ AutoMod ของ Prism มี exempt roles และ Member actions ปฏิเสธสมาชิกที่มียศนั้น (2) Warn สมาชิกพร้อม DM แล้วดูในรายการเคสและ Activity log, kick/ban/timeout แล้วดูว่าเป็นเคส (3) Auto role แบบทันทีและหน่วง 1 นาที ด้วยบัญชีทดสอบ และลองยศที่อยู่เหนือ Prism เพื่อดูข้อความผิดพลาด (4) Raid protection แบบ Record only ด้วยบัญชีใหม่ที่ไม่มีรูป ดูคะแนนใน Recent raid activity แล้วลอง timeout (5) Pause invites และ Lift lockdown จาก Dashboard ดูผลใน Server Settings ของ Discord (6) Server logs ทุกประเภท ทดสอบ ignore list ห้อง/ยศ และดูว่าไม่มีเนื้อหาข้อความใน `prism.audit_logs`

**ข้อจำกัด** auto role แบบหน่วงเวลาถือ timer ในหน่วยความจำของ Worker ถ้า Worker restart ระหว่างรอจะไม่ได้ยศ · Discord incident actions ตั้งได้ไม่เกิน 24 ชั่วโมง · คำสั่ง slash สำหรับ warn ยังไม่มี ใช้ผ่าน Dashboard เท่านั้น

<a id="wave-0-member-worker"></a>

## 3 ธันวาคม 2026 · Wave 0: เตรียมเชื่อม Member Worker

แก้เอกสารเท่านั้น ตรวจ `main` และ Vercel Production ที่ `0396678` ตรงกัน ตรวจชื่อคีย์ env บน Vercel โดยไม่อ่านค่า

| สถานะ | ส่วนที่ตรวจ | ผลและขั้นต่อไป |
| --- | --- | --- |
| PASS | เว็บ | Node 24.23.0: lint, typecheck, build, unit 58 และ integration 39 ผ่าน |
| PASS | Worker | typecheck, build และ `npm test` 9/9 ผ่าน `member-events.js` หยุดทันทีพร้อมข้อความชัดเมื่อขาดค่าตั้งหรือ origin ไม่ใช่ HTTPS |
| FAIL (คำสั่งทดสอบ) | `node --import tsx --test tests/*.test.ts` ใน `apps/voice-worker` | หา package `tsx` ไม่พบในโคลนใหม่ เพราะ Worker ไม่มี tsx ใน devDependencies ใช้ `npm test` (tsc แล้ว `node --test`) แทน หรือเพิ่ม tsx ใน Wave ที่แก้ Worker |
| NOT CONFIGURED | Vercel | ไม่มี `PRISM_MEMBER_EVENTS_TOKEN`, `PRISM_SHARD_STATUS_TOKEN` และ `CRON_SECRET` ใน Production relay จึงตอบ 503 และ `/api/status` รายงาน shards `unconfigured` |
| NOT CONFIGURED | Discord และโฮสต์ | ยังไม่ยืนยัน Server Members Intent และยังไม่มีโฮสต์ที่รัน Member Worker |
| ข้อสังเกต | Docker | `compose.yaml` มีเฉพาะ Music Worker และ Lavalink และ `CMD` ของ image เริ่ม Music Worker ต้อง override เป็น `node dist/src/member-events.js` |
| ข้อสังเกต | Overview | การ์ด Needs attention ตรวจได้เฉพาะว่า Vercel มี token ยังไม่รู้ว่า Worker ออนไลน์จริงหรือไม่ ถ้าต้องการให้ต่อ heartbeat เข้ากับ `prism_status` ใน Wave ถัดไป |
| ข้อสังเกต | รัน Worker ซ้ำ | join ใช้ event key `userId:joinedTimestamp` จึงกันซ้ำได้ แต่ leave ใช้ UUID สุ่ม รัน Worker สองตัวจะนับและส่ง Goodbye ซ้ำ ให้รันตัวเดียว |

**PR ที่เปิดอยู่** #1, #2, #4, #7, #8 GitHub ยังรายงาน mergeable=false (dirty) ไม่มีรายการใดแก้ไฟล์ใน `apps/voice-worker` หรือ Welcome/Greetings จึงไม่ทับงานนี้

**ขั้นตั้งค่าของเจ้าของ** ดู [Owner setup checklist](../apps/voice-worker/README.md#owner-setup-checklist) สรุป: (1) เปิด Server Members Intent (2) สร้าง token สุ่มอย่างน้อย 32 อักขระ ใส่ `PRISM_MEMBER_EVENTS_TOKEN` บน Vercel Production แล้ว redeploy (3) ตั้ง `DISCORD_BOT_TOKEN`, token เดียวกัน และ `PRISM_MEMBER_EVENTS_ORIGIN=https://prism-bot-community.vercel.app` บนโฮสต์ (4) รัน `node dist/src/member-events.js` หนึ่งตัว (5) ทดสอบ join, leave และ DM ในกิลด์ทดสอบ

<a id="overview-needs-attention"></a>

## 3 ธันวาคม 2026 · Overview: Needs attention และสรุปสถานะ

ก่อนเริ่มตรวจแล้วว่า `main` และ Vercel Production อยู่ที่ commit `cf7dcae` เดียวกัน Vercel Production มีค่าตั้ง Discord OAuth, Bot และฐานข้อมูล แต่ไม่มี `PRISM_MEMBER_EVENTS_TOKEN`, `PRISM_SHARD_STATUS_TOKEN` และค่าตั้งของ Twitch, YouTube, TikTok และ `CRON_SECRET` (ตรวจเฉพาะชื่อคีย์) ใน Supabase ตาราง `prism_notifications`, `audit_logs` (ผ่าน view เดิม), `prism_greetings.member_activity` และ `prism_status.gateway_snapshot` ยังไม่มีแถวข้อมูล

| สถานะ | ส่วนงาน | รายละเอียด |
| --- | --- | --- |
| local + pushed | Needs attention | `components/dashboard/overview-cards.tsx` และ `lib/dashboard/needs-attention.ts` รวม 5 แหล่ง ได้แก่ Gateway (`/status`), relay token ของ Member Worker (`?view=welcome`), กฎ AutoMod ที่ปิด (`?view=anti-spam`), ผู้ให้บริการ Live alerts (`?view=notifications`) และสิทธิ์ของ Prism (`?view=setup`) ถ้าอ่านข้อมูลไม่ได้จะแสดง Not reported, Needs setup หรือ Can't check ถ้าไม่พบปัญหาจะแสดงว่าปกติ |
| local + pushed | ตรวจสิทธิ์ | `lib/dashboard/role-hierarchy.ts` ย้ายกฎลำดับยศที่ `discord-resources.ts` ใช้อยู่ออกมาเป็นโมดูลกลาง `lib/dashboard/permission-audit.ts` ตรวจสิทธิ์ที่ Prism ขาด, ยศทั่วไปที่อยู่เหนือยศ Prism, ยศ Administrator ที่มีมากกว่า 3 และยศบอทอื่นที่มีสิทธิ์เสี่ยง หน้า Setup & permissions แสดงรายการเต็ม ส่วน Overview แสดงจำนวนจาก `getPermissionAudit` ตัวเดียวกัน |
| local + pushed | Recent changes by admins | อ่าน `audit_logs` (ผ่าน view เดิม) เฉพาะกิลด์นั้น 5 รายการล่าสุดที่มี actor และเป็นเหตุการณ์ dashboard, moderation, decorator, automod หรือ settings แสดงชื่อจาก Discord member และใช้ ID เมื่อหาชื่อไม่ได้ ตอนนี้มีเพียงการบันทึก Settings ที่เขียนลง audit log การเปลี่ยน Roles, Channels, AutoMod และ Embed ยังไม่ได้บันทึก |
| local + pushed | ผลส่งแจ้งเตือน | อ่าน rule ล่าสุดของแต่ละบัญชีพร้อม delivery ล่าสุดจาก `prism_notifications` (Twitch และ External) ตัวเลข `activeAlerts` ใน `database.ts` เปลี่ยนมานับ rule ที่เปิดใน `prism_notifications` เพราะ view `social_alerts` เดิม เป็น view ของ `prism.social_alerts` ที่ตัวส่งไม่ได้อ่าน |
| local + pushed | Members | คงตัวเลขประมาณจาก Discord เมื่อมี relay token จะแสดง joins/leaves 7 วัน UTC จาก `member_activity` ซึ่งใช้ primary key `(guild_id, event_key)` กันเหตุการณ์ซ้ำ ถ้ายังไม่มี token จะบอกให้ตั้ง token บน Vercel และ Worker แล้วเปิด Server Members Intent ยังไม่แสดง retention |
| PASS | ตรวจในเครื่อง | Node 24.23.0: lint, typecheck, build, unit 58 (+10) และ integration 39 (+3) ผ่าน ครอบคลุมกรณีไม่มีข้อมูล อ่านข้อมูลไม่ได้ ไม่ได้ตั้งค่า และกิลด์ที่ผู้ใช้ไม่มีสิทธิ์ (ไม่ query) SQL ใหม่ทดลองรันบน Supabase ด้วย SELECT แบบอ่านอย่างเดียว และรันกับ PostgreSQL ในเครื่องที่ใช้ migrations ของรีโป |
| PASS | เบราว์เซอร์ในเครื่อง | Chrome ที่ 320, 390 และ 1280px ด้วย Discord API จำลอง สองชุดข้อมูล (มีปัญหา/ปกติ) ไม่มีส่วนล้นแนวนอนหรือ console error drawer มือถือเปิดได้ และลิงก์จากการ์ดพาไปหน้าที่ถูกต้อง ข้อมูลของกิลด์อื่นและเหตุการณ์ ticket ไม่ถูกแสดง |
| NOT CONFIGURED | ข้อมูลจริง | Production ยังไม่มี relay token, shard token และผู้ให้บริการ Live alerts หลัง deploy การ์ดจะแสดง Needs setup/Not reported ตามจริง |
| PASS (บางส่วน) | Production | PR #10 merge แล้ว Production `ab34554` Ready หน้า Dashboard แบบไม่ล็อกอินตอบ 200 ยังต้องตรวจด้วยบัญชีที่มี Manage Server ในกิลด์ทดสอบ |

**API ใหม่** ไม่มี ข้อมูลทั้งหมดโหลดฝั่งเซิร์ฟเวอร์ในหน้า Dashboard หลังจาก `getDashboard` ยืนยันจาก Discord OAuth ว่าผู้ใช้จัดการกิลด์นั้นได้ `loadOverviewInsights` ตรวจซ้ำและไม่ query เมื่อกิลด์ไม่อยู่ในรายการของผู้ใช้

**ขั้นถัดไป** (1) review PR และตรวจ Preview ที่ 390/1280px ด้วยบัญชีแอดมินจริง (2) เพิ่มการบันทึก audit log สำหรับการเปลี่ยน Roles, Channels, AutoMod และ Embed (3) ตั้ง relay token และ Member Worker แล้วยืนยันว่า joins/leaves ขึ้นบนการ์ด Members

<a id="audit-community-platform"></a>

## 3 ธันวาคม 2026 · ตรวจระบบก่อนขยาย Prism

ตรวจ GitHub และ Vercel Production ที่ commit `71fd788` เทียบกับ Supabase และโค้ด Worker รอบนี้แก้เฉพาะข้อความ Recent activity เมื่อโหลดข้อมูลไม่ได้ วิดีโอตัวอย่าง MEE6 ใช้อ้างอิงการจัดหมวดและการเปิดโมดูลตามความพร้อม

| สถานะ | ขอบเขตที่ตรวจ | ผลและขั้นต่อไป |
| --- | --- | --- |
| PASS | Build และการตรวจโค้ด | Node 24.22.3, เว็บ build, typecheck, lint, unit 48 และ integration 36 ผ่าน Worker typecheck, build และ unit 9 ผ่าน รัน unit ผ่าน `node --import tsx --test tests/*.test.ts` เพราะ sandbox ปฏิเสธ IPC ของ tsx CLI ชุด integration ใช้บริการ Discord จำลอง |
| PASS | API และสิทธิ์ | Production Dashboard, Docs, Status และ API สถานะตอบ 200, API AutoMod, Greetings, Notifications และ Embeds ตอบ 401 เมื่อไม่มี session ส่วน GET resources ตอบ 405 ตาม method ตรวจโค้ดที่คัดกิลด์จาก OAuth, สิทธิ์ห้องและลำดับยศของผู้ใช้/บอท, การตรวจลายเซ็น Interactions และสิทธิ์ห้องเสียง ผลครอบคลุมเฉพาะเส้นทางที่ตรวจ การทำงานจริงด้วยผู้ดูแลและสมาชิกสิทธิ์ต่ำยังรอทดสอบ |
| PASS | ข้อมูลและสิทธิ์ตาราง | 21 ตารางในหก schema ของ Prism เปิด RLS ทั้งหมด บทบาท anon และ authenticated ไม่มี SELECT บนตารางเหล่านี้และ compatibility views เก้ารายการ พบ migrations ของ Greetings, Activity, Live alerts, Embeds, Gateway และ cooldown แล้ว ใช้ฐานเดิมสำหรับ tickets, wallets, transactions, member_levels และ audit_logs |
| FAIL | ความเร็ว DB probe | สองตัวอย่าง 13:13 และ 13:15 UTC ใช้ 1,318 และ 1,270 ms เกินเกณฑ์ 1,200 ms ของแอป แม้ query สำเร็จ ให้จับเวลาแยก cold/warm connection กับ query ของ Overview ก่อนปรับดัชนี Supabase แจ้ง FK ที่ [ยังไม่มี covering index](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys) ใน prism.user_cards ยังไม่มีหลักฐานว่าเกี่ยวกับเวลานี้ |
| FAIL → แก้ในรอบนี้ | Recent activity | เดิม Overview ส่งรายการว่างเมื่ออ่าน stats ไม่ได้ แก้ Overview และ Activity log ให้ใช้สถานะที่ตรงกัน ตรวจ render สามกรณีคือไม่มีข้อมูลจากแหล่งที่มา ผลอ่านสำเร็จแต่รายการว่าง และมีเหตุการณ์ |
| NOT CONFIGURED | Member Worker และ Music | Vercel มีค่าตั้ง Discord OAuth, Interactions, Bot และ DB แต่ขาด relay token สำหรับสมาชิก ตรวจชื่อคีย์เท่านั้น Status รายงาน Shard และ Lavalink probe เป็น unconfigured สถานะ process บนโฮสต์และ Server Members Intent ยังไม่ยืนยัน เปิด Member Worker แล้วทดสอบ join/leave/DM และการบันทึก 1 event ต่อครั้ง ทดสอบ voice แยก |
| NOT CONFIGURED | การแจ้งเตือนไลฟ์ | มีตัวแก้กฎต่อบัญชีแล้ว ยังขาดชุดค่าตั้ง EventSub, YouTube scheduler และ TikTok relay บน Vercel ต้องทดสอบกับห้องทดสอบแยกตามแพลตฟอร์ม |
| NOT CONFIGURED | สถิติและคำสั่งที่ยังไม่มีแหล่งข้อมูล | Member Insights ใช้เหตุการณ์ที่ Worker ส่งมาเท่านั้น Worker จำกัดการส่งต่อกิลด์และอาจข้ามเหตุการณ์ในช่วงที่คนเข้ามาก ยังใช้สรุปจำนวนเข้าออกทั้งหมดไม่ได้ เก็บปริมาณเหตุการณ์ที่ข้ามและออกแบบคิวก่อนเพิ่ม automation จำนวนมาก ข้อมูลข้อความ/ระยะเวลาเสียงและคำสั่งยังต้องมีตัวเก็บจริง |

**PR ที่เปิดอยู่ก่อนรอบนี้** ตรวจ #1 ชุดบอทหลายระบบ, #2 robots, #4 Message Studio, #7 เปลี่ยนชื่อบอทเดิม และ #8 Web Analytics ทั้งห้ารายการ GitHub รายงาน mergeable=false ขณะตรวจ และทุกตัวเป็น draft ยกเว้น #2 ตรวจ diff รายส่วนก่อนนำมาใช้ โดยเฉพาะ #1 สำหรับ Ticket/Voice, #7 กับ compatibility views, #4 และ #8 ที่ทับกับระบบบน main การทดสอบจริงยังต้องมีเซิร์ฟเวอร์ที่ติดตั้งบอทและบัญชีที่มีสิทธิ์เหมาะสม

**ลำดับที่เสนอหลัง Audit** (1) เชื่อม Member Worker และตรวจ Welcome/Goodbye/DM แบบต้นทางถึงปลายทาง (2) ปรับ Overview และ Server Analytics เดิมให้เห็นสุขภาพระบบ สถานะเพลง เหตุการณ์ล่าสุด และช่วงเวลาที่มีข้อมูล จากนั้นเพิ่ม Auto Role โดยใช้กฎลำดับยศเดิม (3) Staff & Moderation เพิ่มเคส เหตุผล ผู้รับผิดชอบและประวัติ แล้วเชื่อม Ticket/Transcript ที่จำกัดผู้เปิดดู (4) Automation รวม triggers/conditions/actions โดยใช้กฎ Welcome และ Live เดิม เพิ่ม Events/Polls (5) เชื่อม Music Control และ Private Voice Rooms หลังทดสอบ Worker/Lavalink (6) Member Profile/Badge/XP และ Economy ใช้ตารางเดิม เพิ่มการป้องกันให้รางวัลซ้ำและ leaderboard ที่ใช้ข้อมูลจริง เปิดทีละส่วนหลัง build, lint, typecheck และ integration ผ่าน

## บันทึกงานล่าสุด

| วันที่ UTC | งาน | หลักฐานและงานต่อ |
| --- | --- | --- |
| 2026-12-07 | ลบ `/demo` และเก็บกวาดโค้ดที่ไม่ใช้ | main · ลบหน้า demo, เกม/การ์ด/แท็บของ demo, `quick-setup`, `feature-preview`, `preview-badge`, Supabase JS client ทั้งสองไฟล์และแพ็กเกจ `@supabase/supabase-js`, type ที่ไม่มีใครใช้ 3 ตัว และ CSS ที่ไม่มีใครอ้าง ~330 บรรทัด ไฟล์ที่หน้าแรกยังใช้ย้ายจาก `components/demo` ไป `components/product` · typecheck, lint, unit 214/214, build ผ่าน ตรวจ Chromium ในเครื่องที่ 1440/390px · งานต่อ: ตรวจ Production หลัง deploy |
| 2026-12-04 | หน้าแรกรอบสี่ขึ้น Production | [PR #25](https://github.com/blurdec/Prism/pull/25) → `d7367ff` · Vercel Preview build ผ่าน และสถานะ Vercel บน main เป็น Deployment has completed ยังไม่ได้เปิดหน้าเว็บจริงเพราะ session บล็อก `*.vercel.app` · งานต่อ: ตรวจ FAQ แดชบอร์ด 5 แท็บ และส่วน community บนเว็บจริงทั้งเดสก์ท็อปและมือถือ |
| 2026-12-04 | หน้าแรกรอบสี่: คืน FAQ แดชบอร์ด 5 แท็บ และ community | branch `claude/landing-restore-1796369950` push แล้ว Vercel Preview ของ `649ecf0` build ผ่าน เปิด PR เพื่อ merge/deploy ตามที่ผู้ใช้สั่ง · FAQ 7 ข้อแบบสองคอลัมน์ (บรรทัดสิทธิ์ใต้ CTA ย้ายเข้า FAQ) ตัวอย่างแดชบอร์ด Overview/Music/Tickets/Rooms/Analytics ใช้ `GuildSection` และ `TabBar` ที่แชร์กับ `/demo` ตัวอย่าง Discord มีแจ้งเตือนไลฟ์และการ์ด /play คืน transcript demo และคำอธิบาย Support tickets เดิม Typecheck, lint, unit 142, integration 72 (+1 ข้าม) และ build ผ่าน ตรวจ Chromium ที่ 1440/390px · งานต่อ: บันทึกผล Production แล้วตรวจเว็บจริงบนมือถือ |
| 2026-12-04 | หน้าแรกขึ้น Production | [PR #23](https://github.com/blurdec/Prism/pull/23) → `9b7fb94` · Vercel Preview build ผ่าน และสถานะ Vercel บน main เป็น Deployment has completed ยังไม่ได้เปิดหน้าเว็บจริงเพราะ session บล็อก `*.vercel.app` · งานต่อ: ตรวจหน้าแรกและ Dashboard Overview บนเว็บจริงทั้งเดสก์ท็อปและมือถือ |
| 2026-12-04 | หน้าแรกรอบสาม: แผง Activity overview | ป้ายช่วงวันที่ไม่มีกรอบและ View daily totals มีลูกศรหมุนแทน marker เดิม มีผลกับแดชบอร์ดจริงด้วย ตรวจครบเหมือนรอบสองและ build ผ่าน · เปิด PR เพื่อ merge และ deploy ผล Production บันทึกในรายการถัดไป |
| 2026-12-04 | หน้าแรกรอบสอง: ตัดส่วนและรวมสไตล์ | branch `claude/clever-tesla-nyg7wc` ยังไม่เปิด PR/deploy · ตัดหัวข้อฟีเจอร์ ส่วน community/Discord mock FAQ และแท็บตัวอย่างแดชบอร์ด เหลือแผง Analytics บรรทัดสิทธิ์ย้ายไปใต้ CTA ท้ายหน้า Sound Lab ใช้พื้น ขอบ มุม และสีเลือกเดียวกับแผงแดชบอร์ด สีในหน้าแรกใช้ token ใน `globals.css` ลบ component และ CSS เมนูที่ไม่ใช้ Typecheck, lint, unit 142, integration 72 (+1 ข้าม) และ build ผ่าน ตรวจ Chromium บน `next start` · งานต่อ: เปิด PR และตรวจ Vercel Preview บนมือถือจริง |
| 2026-12-04 | ลดส่วนเกินบนหน้าแรก | branch `claude/clever-tesla-nyg7wc` ยังไม่เปิด PR/deploy · ตัดป้ายบรรยายซ้ำ แถบตัวเลข แท็บ Overview กรอบซ้อน และข้อความขั้นตอนปลอมใน splash ฟีเจอร์ใช้ฟิลด์ `summary` ใหม่ใน `lib/product.ts` บนหน้าแรก ลบ component และ CSS หน้าแรกที่ไม่ได้ใช้ Typecheck, lint, unit 142, integration 72 (+1 ข้ามเพราะไม่มีฐานข้อมูลทดสอบ) และ build ผ่าน ตรวจ Chromium ที่ 1440/820/390px · งานต่อ: เปิด PR แล้วตรวจ Vercel Preview บนมือถือจริง ส่วนเดโมที่ใช้ร่วมกับ `/demo` ยังมีกรอบซ้อนด้านใน |
| 2026-12-04 | Rebrand ส่วนที่เหลือ (แทน PR #7) | คุกกี้ Dashboard และ invite-state เป็น `prism-*` (ต้องล็อกอินใหม่หนึ่งครั้งหลัง deploy), คีย์ localStorage ของ demo wallet และ `prism:dashboard:*` อ่านคีย์ schema ชื่อเดิม เดิมแล้วย้ายเมื่อบันทึก, pack id `prism`, `PRISM_PRIVACY_CONTACT_EMAIL` อ่านชื่อเดิมสำรอง lint, typecheck, unit 142, integration 72 (+1 ข้าม) ผ่าน งานต่อคือ merge แล้วล็อกอินบน Production ใหม่ เริ่มที่ `apps/web/lib/dashboard/session.ts` ดู [README](../README.md#สถานะงานและงานค้าง) |
| 2026-12-04 | จัดระเบียบ branch และ PR | ลบ branch ที่ merge แล้ว 16 อันหลังตรวจว่าหัว branch ตรงกับ commit ที่ PR merge ปิด PR #1, #2, #4, #8 และลบ branch ของ PR เหล่านั้นกับ `codex/prism-button-roles` หลังเทียบทีละบรรทัดกับ main เหลือ PR #7 ซึ่งควรทำใหม่จาก main ดู [README](../README.md#สถานะงานและงานค้าง) |
| 2026-12-04 | Wave 4 · Go-live readiness | ตัวตรวจความพร้อม 19 โมดูลในหน้า Setup จากสิทธิ์ ยศ ห้อง Interactions endpoint, intents และ Member Worker จริง อ่านอย่างเดียว ทุกการตรวจผ่าน ขั้นต่อไปคือเปิดด้วยบัญชีแอดมินในกิลด์ทดสอบ [รายละเอียด](#wave-4-readiness) |
| 2026-12-03 | Wave 3 · Server tools | Shards, Profiles + Facets, Chambers, Starboard, Scheduled/`/remind`, Auto delete + Slowmode, Staff managers และ Anti-nuke (แจ้งเตือน) ทุกการตรวจผ่าน Music control ข้ามเพราะ Lavalink ยังไม่ตั้งค่า ขั้นต่อไปคือเชื่อม Member Worker แล้วทดสอบในกิลด์ทดสอบ [รายละเอียด](#wave-3-server-tools) |
| 2026-12-03 | Wave 2 · Community | Tickets + Transcript v2, Events, Polls, Giveaways, Light · Levels และ Rays ทุกการตรวจผ่าน ขั้นต่อไปคือเชื่อม Member Worker/Interactions แล้วทดสอบในกิลด์ทดสอบ [รายละเอียด](#wave-2-community) |
| 2026-12-03 | Wave 1 · Moderation และความปลอดภัย | Cases, Protected roles, Refract · Auto roles, Raid protection + lockdown และ Server logs บนตารางเดิม ทุกการตรวจผ่าน ขั้นต่อไปคือเชื่อม Member Worker แล้วทดสอบในกิลด์ทดสอบ [รายละเอียด](#wave-1-moderation-safety) |
| 2026-12-03 | Wave 0 · เตรียมเชื่อม Member Worker | แก้เอกสารเท่านั้น เพิ่ม Owner setup checklist ในคู่มือ Worker Vercel ยังขาด `PRISM_MEMBER_EVENTS_TOKEN` เว็บและ Worker ผ่านทุกการตรวจ ขั้นต่อไปคือเจ้าของตั้งค่าและทดสอบ join/leave/DM [รายละเอียด](#wave-0-member-worker) |
| 2026-12-03 | Overview บนมือถือแบบกะทัดรัด | เพิ่ม `components/dashboard/mobile-collapse.tsx` และตัวเลือก `compact`/`mobileSummary` ใน `GuildSection` ใช้เฉพาะ Overview ต่ำกว่า `sm` (640px) เดสก์ท็อปไม่เปลี่ยน ความสูงหน้า 390px ลดจากประมาณ 3,800px เหลือ 1,940px (กรณีมีปัญหา) และ 1,710px (กรณีมีข้อมูล) ตรวจ lint, typecheck, build, unit 58, integration 39 และ Chrome 320/390/1280px ผ่าน PR #10 merge แล้วและ Production `ab34554` Ready ส่วนรอบนี้ยังไม่ merge |
| 2026-12-03 | Overview · Needs attention | เพิ่ม Needs attention, ผลตรวจสิทธิ์ร่วมกับ Setup, Recent changes by admins, ผลส่งรายบัญชี และ joins/leaves บนการ์ด Members ผลตรวจในเครื่องผ่าน เปิด PR แล้ว ยังไม่ deploy ดู [รายละเอียด](#overview-needs-attention) |
| 2026-12-03 | Dashboard Upgrade · Live alerts | เพิ่มรายชื่อห้องและผลส่งรายบัญชีจากข้อมูลคิวเดิม ตรวจ PostgreSQL กับข้อมูลทดสอบและ Chromium 390px ผ่าน ขึ้น [Vercel](https://vercel.com/blurdecs-projects/prism-bot/HvY3kVsZdVTAqxBw9yCkyHj7rpeP) แล้ว ตรวจเส้นทางและ API 401 ก่อนล็อกอิน ส่วนส่งข้อความทดสอบและการรับ LIVE จริงยังค้าง |
| 2026-12-03 | Dashboard Upgrade · ข้อมูลสดและจัดการ Discord | เพิ่ม Overview, Analytics, Search, Roles, Channels และ Member actions ตรวจ SQL ด้วย PGlite ว่าแยกกิลด์ กัน join/leave ซ้ำ และจำกัด rename ได้ Apply migration และตรวจ RLS บน Supabase Production แล้ว Build, lint, unit 48, integration 36 และ Chromium 320–1280px ผ่านด้วยการตอบกลับ Discord จำลอง ตรวจ [Vercel](https://vercel.com/blurdecs-projects/prism-bot/BQVY3HijWD2A41HQKzFS2Kzrnomf) ว่าลิงก์ Analytics, Roles, Channels และ Member Actions พากลับหมวดหลังล็อกอิน และ API ปฏิเสธคำขอไม่มี session งานเขียน Discord จริงยังรอกิลด์ทดสอบ งานค้างของ Community, Automation, Music, Tickets, Economy และ Club อยู่ใน [Dashboard Roadmap](DASHBOARD-ROADMAP.md) |
| 2026-12-03 | Quick Setup และ Feature library | เพิ่ม Overview และคลัง 45 ฟีเจอร์ใน 6 หมวด มีค้นหา กรองตามสถานะ และทางลัดไปหน้าที่มีแล้ว รายการ Planned รอหลังบ้าน Build, lint, unit 48 และ integration 33 ผ่าน Chromium ที่ 320, 390, 768 และ 1280px ผ่านการค้นหา กรอง และเปิดโมดูล ขึ้น [Vercel](https://vercel.com/blurdecs-projects/prism-bot/6hjZEzTZHHmTUNNewshyNcnBGSSx) แล้ว ตรวจลิงก์เข้าคลังและเส้นทางกลับหลังล็อกอินจากหน้า Production แบบยังไม่ล็อกอิน งานต่อคือการตรวจจริงและผลส่ง LIVE ตาม [Dashboard Roadmap](DASHBOARD-ROADMAP.md) |
| 2026-12-03 | รีเสิร์ชและจัดลำดับ Dashboard | เทียบเอกสาร 6 บริการกับซอร์สและตรวจเส้นทางเว็บ 2 หน้า เพิ่ม [Dashboard Roadmap](DASHBOARD-ROADMAP.md) งานต่อคือ Quick Setup แบบอ่านสถานะ แล้วเพิ่มตัวเลือกห้องและผลส่งรายบัญชีใน Live alerts รอบนี้เป็นการรีเสิร์ชและบันทึกใน GitHub |
| 2026-12-03 | ปรับ Dashboard บนมือถือ | จำกัดโลโก้ไว้ 26px เปลี่ยนตัวเลือกหมวดเป็น drawer ที่ปิดเมื่อเลือกหมวด มี active state และบัญชีด้านล่าง เก็บเส้นทางตรงและแถบข้างหลักสำหรับเดสก์ท็อป Build, lint, unit 48 และ integration 33 ผ่าน ตรวจ Chromium 320–844px และ 1280px ด้วยบัญชีจำลอง ครอบคลุมสลับหมวด Escape คืนโฟกัส ปิด drawer เมื่อเปลี่ยนขนาด และสลับเซิร์ฟเวอร์ ขึ้น [Vercel](https://vercel.com/blurdecs-projects/prism-bot/DKpxj6BnLbaLzvMT7AVFZvQMHSSR) แล้ว ตรวจ Production แบบยังไม่ล็อกอิน |
| 2026-12-03 | หน้าจัดการเซิร์ฟเวอร์แยกจากเว็บหลัก | ย้ายหน้าเซิร์ฟเวอร์ไป root layout แยกใน `apps/web/app/(server)` โดยคง URL เดิม หน้าเลือกเซิร์ฟเวอร์ยังใช้เว็บหลัก ย้ายข้อความไม่มีสถิติเข้า Overview ตรวจเบราว์เซอร์ 1280 และ 390 พิกเซลด้วยบัญชีจำลอง รวมการเลือกเซิร์ฟเวอร์ เปลี่ยนหมวด สลับกลับและออกจากระบบ Build, lint, unit 48 และ integration 33 ผ่าน [Production](https://vercel.com/blurdecs-projects/prism-bot/DvG1eNbfx3BgMF7mJvSiKYRBJR4Q) ตอบ 200 ทั้งหน้าเลือกและลิงก์เข้าหมวด Welcome ยืนยันว่า layout แยกและรักษาหมวดตอนล็อกอิน |
| 2026-12-03 | แถบข้าง Dashboard แบบกะทัดรัด | ย้ายตัวสลับเซิร์ฟเวอร์และบัญชีไว้หัว/ท้ายแถบข้าง เอาแบนเนอร์ซ้ำในหน้าเซิร์ฟเวอร์ออก ลดหัวหน้าเลือกเซิร์ฟเวอร์ ทดสอบผ่านด้วยเบราว์เซอร์ที่ 1280 และ 390 พิกเซลโดยจำลองข้อมูล Discord รวมสลับเซิร์ฟเวอร์ เลือกหมวด ออกจากระบบ และตรวจหน้ามือถือไม่ล้นแนวกว้าง Build, lint, unit 48 และ integration 33 ผ่าน [Production](https://vercel.com/blurdecs-projects/prism-bot/6HjKBraiapfRk7Nv1LSpr54DjrFB) Ready ตรวจหัวหน้าเลือกเซิร์ฟเวอร์ ลิงก์เข้าหมวด Welcome หน้า Docs และ Status แล้ว |
| 2026-12-03 | Welcome & Goodbye และ Live | เพิ่ม Welcome messages, Goodbye messages และ Welcome DMs พร้อมตัวเลือก preset, Plain text, Embed, สี, Banner, Avatar, Footer และตัวแปรข้อความ ย้ายตัวแก้ Embed ไปหมวด Live คู่กับตัวแก้เลย์เอาต์แจ้งเตือนรายบัญชี Apply migration Supabase และตรวจ RLS, repo build, lint, unit 48, integration 33 และ Worker 9 ผ่าน [Production db368b9](https://vercel.com/blurdecs-projects/prism-bot/93nP8rYymngLmX5apCbFYiKEmJJR) Ready ตรวจคู่มือและลิงก์หมวดตอบ 200, API ตั้งค่าปฏิเสธเมื่อไม่ได้ล็อกอิน และ relay ยังไม่ตั้งค่า เปิด Worker ด้วยชุดค่าตั้งในคู่มือก่อนทดสอบส่งจริง |
| 2026-12-03 | Dashboard และ Anti-spam | ตรวจคู่มือ Discord AutoMod และภาพตัวอย่างหน้า Dashboard เพิ่ม Moderation และคู่มือ Anti-spam รักษาลิงก์เข้าหมวดหลัง OAuth ทั้งจากหน้าหมวดและ Navbar เพิ่มผลค้นหา Anti-spam ใน Navbar และข้ามคำขอฐานข้อมูลสถิติสำหรับหมวดที่ไม่ใช้ ตรวจ production build, typecheck, lint, unit 45 และ integration 31 รวมกรณีบันทึกกฎของ Prism, อ่านกฎเดิม, ปฏิเสธบัญชีที่สิทธิ์ไม่พอ, จำกัดคำขอ และกลับเข้าหมวดหลัง OAuth ตรวจ [Production รุ่นแรกของ Anti-spam](https://vercel.com/blurdecs-projects/prism-bot/GxUasHJ96MAN2bCvueDvhNRg8gcT) คู่มือและ Status ตอบ 200, API ตอบ 401 เมื่อยังไม่ล็อกอิน และลิงก์ล็อกอินระบุหมวดที่เปิดอยู่ การอ่านและบันทึกกฎในชุดเทสต์ใช้ Discord จำลอง ให้ทดสอบด้วยเซิร์ฟเวอร์จริงตามตาราง แยกการกรองเนื้อหากับการจำกัดความถี่ข้อความทั่วไป โดยงานตั้ง Slowmode จาก Dashboard ยังไม่ได้เพิ่ม |
| 2026-12-03 | Button Roles | เพิ่มหน้าสร้างแผงบน Dashboard และเพิ่ม/ถอดบทบาทผ่าน Discord Interactions ใช้บทบาทสมาชิก ตรวจลำดับและสิทธิ์ก่อนเผยแพร่และก่อนกด Vercel Preview Build, lint, unit 45 และ integration 24 ผ่าน รวมตรวจลายเซ็นปุ่มและการปฏิเสธบทบาทที่ได้สิทธิ์แอดมินภายหลัง งานต่อคือทดสอบด้วยบัญชีผู้ดูแลและสมาชิกจริงในห้องทดสอบ |
| 2026-12-03 | แยกหมวด Dashboard, Docs และเพลงหน้าแรก | Dashboard เปิดทีละหมวดด้วย `?view=` พร้อมค้นหาห้องและบทบาทจาก Discord, Docs แยก 11 หัวข้อ, หน้าแรกเล่นไฟล์ต้นฉบับสามเพลง อัปเดต AGENTS ให้บันทึก README ก่อนส่งต่องาน Vercel Preview Build, lint, unit 45 และ integration 21 ผ่าน ตรวจไฟล์เสียงทั้งสามด้วย WAV decoder Production Ready ที่ `dea680b` ตรวจ Docs และค้นหัวข้อ เล่นและพักทั้งสามเพลงพร้อมยืนยันเวลาเดินจริง Dashboard แสดงหน้า Discord sign-in การอ่านข้อมูลเซิร์ฟเวอร์หลังล็อกอินยังรอทดสอบด้วยบัญชีแอดมิน |
| 2026-12-03 | Dashboard และ Discord Shard Status | นำชุดแก้ Navbar, Footer และแดชบอร์ดมารวมกับ main ล่าสุด รักษาตัวแก้แจ้งเตือนหลายแพลตฟอร์ม เพิ่มตัวตรวจสิทธิ์ส่ง Embed และพรีวิวจัดห้อง หน้า Status เปิดได้ก่อนเริ่ม Voice Worker ตรวจ Build, lint, unit 45, integration 20 และ Voice Worker 9 ผ่านบนเครื่องพัฒนา Supabase migration ถูก apply แล้ว งานต่อคือยืนยัน Production และเชื่อมโฮสต์ Worker |
| 2026-12-03 | ติดตามหลายบัญชีต่อแพลตฟอร์ม | เพิ่มบัญชี แก้ห้อง/ข้อความ พัก และนำออกได้ รวมสูงสุด 5 บัญชีต่อแพลตฟอร์มต่อเซิร์ฟเวอร์ Apply migration Supabase แล้ว PGlite ตรวจว่ากฎเดิมอยู่ครบ กันรายการซ้ำ จำกัดจำนวนแยกแพลตฟอร์ม และรักษาประวัติส่งหลังลบได้ Chromium 390px ตรวจเพิ่มสองบัญชี สลับและนำออก Build, lint, unit 43 และ integration 20 ผ่าน Vercel Ready ตรวจ Docs/แดชบอร์ดจริงและยืนยัน API อ่าน/ลบตอบ 401 เมื่อไม่มี session งานต่อคือเปิดค่าตั้งและทดสอบ LIVE จริงตามตาราง |
| 2026-12-03 | เพิ่มแพลตฟอร์มแจ้งเตือน Twitch, YouTube และ TikTok | Build, lint, unit 43 และ integration 20 ผ่าน ตรวจ PostgreSQL ด้วย PGlite ว่ากฎแยกแพลตฟอร์ม ส่งคนละห้อง จำกัดโควตา และกันส่งซ้ำได้ ใช้ upstream จำลองสำหรับเทสต์ ตรวจ Chromium 390px ด้วยข้อมูลทดสอบและตรวจ Production ว่า API ปฏิเสธคำขอที่ไม่มี session (401) และ TikTok relay ที่ยังไม่มีค่าตั้งตอบ 503 ตรวจสิทธิ์ตารางหลัง apply migration แล้ว การรับ LIVE จริงรอคีย์ YouTube, scheduler และตัวเชื่อม TikTok จากผู้ดูแล |
| 2026-12-03 | ตั้งกติกาการส่งต่องานใน GitHub | เพิ่ม `AGENTS.md` และไฟล์นี้ ตรวจสถานะ HTTP และตัวตรวจบริการเพื่อเริ่มต้นรายการงานค้าง ทุกงานถัดไปอัปเดตตารางและเพิ่มบันทึกที่นี่ |
| 2026-12-03 | คืน Navbar และ breakpoint เดิม | [`be15c8f`](https://github.com/blurdec/Prism/commit/be15c8fab9da0dc9f8d5fa2524ab91d214df16bf) · Build, lint และ Chromium บน Production ผ่าน |
| 2026-12-03 | คืน Demo, เพิ่มทางลัด Embed และ Web Analytics | [`10ef0d3`](https://github.com/blurdec/Prism/commit/10ef0d36b4c51801a0d281309048061af5d56478) · Build, lint และเทสต์ 43 รายการผ่าน ตรวจ payload Analytics จาก browser และการไม่ส่งข้อมูลเมื่อเปิดแดชบอร์ดโดยตรง |
| 2026-12-03 | คืน favicon ตัว P สำหรับแท็บและ Apple Touch Icon | [`abab901`](https://github.com/blurdec/Prism/commit/abab901832804d93394e5928847e04bf2a3d83ec) · ตรวจ metadata และไฟล์จริงที่เว็บส่ง ยังไม่ได้ทดสอบบน iPad เครื่องผู้ใช้ |

เพิ่มบันทึกใหม่ด้วยวันที่ UTC ชื่องาน สถานะ commit/PR หรือ branch สิ่งที่ตรวจจริง ข้อจำกัด และขั้นตอนแรกที่คนถัดไปทำต่อได้
