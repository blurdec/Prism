# Prism project handoff

อัปเดตเริ่มต้น 3 ธันวาคม 2026 · [เว็บ Production](https://prism-bot-community.vercel.app) · [GitHub](https://github.com/blurdec/Prism)

เริ่มจาก [สถานะงานใน README](../README.md#สถานะงานและงานค้าง) ก่อนรับงานต่อ แล้วตรวจหลักฐานล่าสุดของส่วนที่จะเปลี่ยน ใช้ [README](../README.md) สำหรับการตั้งค่า และ [Production Audit](PRODUCTION-AUDIT.md) สำหรับประวัติการตรวจรุ่นก่อน

## สถานะ Production ที่ยืนยันล่าสุด

- เวอร์ชันโค้ดล่าสุดที่ตรวจบน Production คือ [`28e41e4`](https://github.com/blurdec/Prism/commit/28e41e4df48457c2e4b183b9a6d18a32226050d9) ในโครงการ `prism-bot` โดยใช้ Root Directory `apps/web` [Deployment](https://vercel.com/blurdecs-projects/prism-bot/BRGKK2peBrZAuJXFeySjdZjx1E6B)
- Navbar คืนเมนู **Features, Commands, Docs** แล้ว ตรวจเมนูเดสก์ท็อป 1024px เมนูมือถือ 390px และทางลัดค้นหาบนเว็บจริง ฉบับนี้เป็นฐานสำหรับแก้ Navbar ครั้งถัดไป
- หน้าแรกและ `/demo` ตอบ HTTP 200 ส่วน `/message-studio` ตอบ 307 ไป `/dashboard?view=embeds` การบันทึกและส่ง Embed ด้วยบัญชีแอดมินจริงยังรอทดสอบ
- เมื่อ 03:41 UTC ตัวตรวจรายงาน Web และ Interactions ทำงาน ฐานข้อมูลตอบช้าประมาณ 1.26 วินาที สถานะ Lavalink และ Supabase Auth ยังไม่ได้ตั้งค่าตัวตรวจ ประวัติ Uptime ยังไม่พร้อม และ `/api/notifications` ตอบ HTTP 503 (ผลตรวจก่อนเปลี่ยน API แจ้งเตือน) [สถานะเว็บ](https://prism-bot-community.vercel.app/status)

## ฟีเจอร์บนเว็บและงานต่อ

| ฟีเจอร์ | สถานะล่าสุด | งานต่อและตำแหน่งโค้ด |
| --- | --- | --- |
| เว็บหลัก โลโก้ Navbar และทางลัด | ขึ้น Production | Navbar มี Features, Commands, Docs และ Status พร้อมรูป P วงแสง ตรวจ Safari บน iPad จริงหากมีรายงานไอคอนค้าง เริ่มที่ `apps/web/components/shell/navigation.tsx` และ `apps/web/public` |
| Demo เพลง เกม การ์ด และจัดห้อง | เปิดในเว็บสาธารณะด้วยข้อมูลตัวอย่าง | เมื่อแก้ UI ให้ทดสอบสลับแท็บด้วยเมาส์และคีย์บอร์ด ทดสอบ `?tab=rooms` หลัง reload เริ่มที่ `apps/web/components/demo` |
| Discord Invite, OAuth และแดชบอร์ด | ยืนยันการพาไป Discord และการเข้าถึงหน้าแดชบอร์ดแล้ว | ใช้บัญชีแอดมินในเซิร์ฟเวอร์ทดสอบเพื่อยืนยัน callback, การเลือกเซิร์ฟเวอร์, การบันทึกค่า และการปฏิเสธบัญชีที่ไม่มีสิทธิ์ เริ่มที่ `apps/web/app/api/auth` กับ `apps/web/lib/dashboard` |
| Welcome & Goodbye | แยก 3 หน้า พร้อมตัวเลือกข้อความ/Embed พรีวิว และเก็บกฎใน private schema `prism_greetings` | Member Worker ใช้ `npm run start:members` ไม่ต้องใช้ Lavalink เปิด Server Members Intent และแชร์ Relay token กับ Vercel แล้วทดสอบบันทึกและ join/leave/DM จริง |
| Anti-spam | Dashboard → Moderation → Anti-spam ใช้ Discord AutoMod สำหรับ Spam content และ Mention spam แยกปุ่มบันทึก ใช้กฎของ Discord โดยตรงและไม่ต้องเริ่ม Voice Worker | ให้บัญชีแอดมินและ Prism มี Manage Server จากนั้นทดสอบเปิดกฎ เปลี่ยนเพดาน และใช้บัญชีสมาชิกแท็กเกินเพดานในเซิร์ฟเวอร์ทดสอบ กฎที่ผู้ใช้อื่นสร้างไว้ให้ปรับใน Discord |
| Embed Editor | โค้ดและ API ขึ้น Production ตัวรับปฏิเสธผู้ที่ยังไม่ล็อกอิน | ใช้บัญชีแอดมินกับห้องทดสอบเพื่อตรวจรายชื่อห้อง บันทึกร่าง ส่งข้อความ และลองส่งซ้ำด้วยรหัสคำขอเดิม เริ่มที่ `apps/web/app/api/embeds` และ `apps/web/components/dashboard/embed-editor.tsx` |
| เพลง Discord ผ่าน Lavalink | มี Dedicated Worker และ Docker Compose ยังไม่ยืนยันว่าโฮสต์ Production ทำงาน | ทดสอบโฮสต์ที่เปิดต่อเนื่อง จากนั้นใช้ `!prism play`, `queue`, `skip` และ `stop` ในห้องเสียงทดสอบ เชื่อมการตรวจสุขภาพเมื่อมีปลายทางที่เหมาะสม [คู่มือ Voice Worker](../apps/voice-worker/README.md) |
| Twitch LIVE และข้อความแจ้งเตือน | Editor รองรับช่อง Twitch สูงสุด 5 ช่องต่อเซิร์ฟเวอร์ Vercel Production ยังไม่มีค่าตั้ง EventSub | ตรวจค่าตั้ง Twitch/EventSub และ scheduler ตาม README จากนั้นทดสอบการ subscribe, แจ้งเตือนในห้องทดสอบ และ retry เริ่มที่ `apps/web/app/api/webhooks/twitch` กับ `apps/web/app/api/notifications` |
| YouTube และ TikTok LIVE | ขึ้น Production แล้ว มีตัวเลือกใน Dashboard เพิ่มได้สูงสุด 5 บัญชีต่อแพลตฟอร์มต่อเซิร์ฟเวอร์ และ migration Supabase แล้ว | ตั้ง `YOUTUBE_DATA_API_KEY`, `CRON_SECRET` และ scheduler ให้ YouTube ตรวจตามเวลา เชื่อมตัวส่งเหตุการณ์ TikTok LIVE ที่ได้รับอนุญาตพร้อม `TIKTOK_LIVE_RELAY_SECRET` แล้วทดสอบบัญชีจริงในห้อง Discord ทดสอบ ดู [ขั้นตอนตั้งค่า](../README.md#แจ้งเตือน-youtube-และ-tiktok-live) |
| คลังการ์ด กาชา เครดิต มินิเกม และเลเวล | คลังการ์ดกับเดโมเปิดได้ ระบบเก็บข้อมูลผู้เล่นจริงและคำสั่งส่วนใหญ่ยังอยู่ในแผน | ออกแบบ PostgreSQL wallet, การสุ่มพร้อม idempotency, ประวัติธุรกรรม, inventory, ย่อยการ์ดซ้ำ, XP และยศอัตโนมัติ เริ่มจาก `apps/web/components/cards` และคู่มือคำสั่ง |
| จัดห้อง ห้องเสียงส่วนตัว และงานม็อด | มีหน้าแนะนำและพรีวิว งาน Discord จริงยังค้าง | เชื่อม Worker และทดสอบ permissions, การรันซ้ำ, batching และ cooldown การเปลี่ยนชื่อช่อง |
| Ticket และ Transcript | มีหน้าแนะนำและการตั้งค่าบางส่วน | ทำ Panel, เปิด/รับเรื่อง/ปิดทิกเก็ต แล้วทดสอบ Transcript v2 รองรับ Components V2, private storage และ signed URL 60 วินาที |
| กระดานอันดับ | หน้าเว็บเปิดได้ การเผยแพร่ข้อมูลจริงต้องกำหนดเซิร์ฟเวอร์ | ตรวจ schema `neon` และตั้ง `PRISM_PUBLIC_LEADERBOARD_GUILDS` เมื่อมีเซิร์ฟเวอร์ยินยอม จากนั้นตรวจว่าข้อมูลสาธารณะปกปิดตัวตน |
| Support Server, Top.gg, Voter และ Pro | รองรับลิงก์ผ่านค่าตั้ง หน้า Plans มี Free และ Roadmap | รอลิงก์ที่ยืนยันแล้วสำหรับ `PRISM_SUPPORT_DISCORD_URL` และ `PRISM_TOP_GG_URL` งานสิทธิ์ Voter, SKUs และ Entitlements ยังอยู่ในแผน |
| ภาษาและ Analytics | เว็บปัจจุบันใช้ภาษาอังกฤษ Web Analytics ส่ง pageview จากหน้าสาธารณะและตัด query/fragment | งานรองรับไทย/อังกฤษเต็มรูปแบบยังค้าง เริ่มที่ `apps/web/lib/i18n.ts` ตรวจ metadata และการเลือกภาษาก่อนเปลี่ยนเส้นทาง |
| สถานะและ Uptime | หน้า Status มีการ์ดและค้นหา Discord Gateway Shard เพิ่มแล้ว ตาราง `prism_status.gateway_snapshot` พร้อมรับข้อมูล | ตั้ง `PRISM_SHARD_STATUS_TOKEN` ให้ตรงกันบน Vercel และ Voice Worker และตั้ง `PRISM_SHARD_STATUS_ORIGIN` บน Worker แล้วตรวจรายงานสดที่ `/api/status` งานประวัติ 30 วันยังค้าง |

## บริบทจาก branch และข้อกำหนด

- [`codex/prism-discord-starter`](https://github.com/blurdec/Prism/tree/codex/prism-discord-starter) มีโค้ดทดลองทิกเก็ต การ์ดแบบบันทึกในเครื่อง จัดห้อง และห้องเสียงส่วนตัว โค้ดชุดนี้ยังไม่ได้เปิดใช้จริง ระบบปัจจุบันใช้ PostgreSQL และแยก Voice Worker สำหรับ Lavalink ต้องย้ายส่วนที่ใช้ได้และทดสอบก่อนนำขึ้น
- [`feature/full-systems-foundation`](https://github.com/blurdec/Prism/tree/feature/full-systems-foundation) มี Message Studio รุ่นทดลอง เว็บจริงใช้สิทธิ์ของตัวแก้ Embed ในแดชบอร์ดผ่านทางลัด `/message-studio`
- รักษาการตรวจลายเซ็น Ed25519 บน raw body และการตอบรับ Discord ภายใน 3 วินาที งานเสียงระยะยาวอยู่บน Worker ที่ใช้ DAVE ธุรกรรมเครดิต การ์ด และ webhook ใช้ atomic update, locking และ unique idempotency key ตามขอบเขตงาน
- งานหน้าเว็บใช้ Vector Icons และตรวจเมนูมือถือเมื่อเปลี่ยน Navigation งานตรวจสอบหรือออกแบบในรีโปนี้ควรอ้างสถานะที่ทดสอบจริงก่อนใช้ป้ายว่าเปิดใช้งานแล้ว

## บันทึกงานล่าสุด

| วันที่ UTC | งาน | หลักฐานและงานต่อ |
| --- | --- | --- |
| 2026-12-03 | แถบข้าง Dashboard แบบกะทัดรัด | ย้ายตัวสลับเซิร์ฟเวอร์และบัญชีไว้หัว/ท้ายแถบข้าง เอาแบนเนอร์ซ้ำในหน้าเซิร์ฟเวอร์ออก ลดหัวหน้าเลือกเซิร์ฟเวอร์ ทดสอบผ่านด้วยเบราว์เซอร์ที่ 1280 และ 390 พิกเซลโดยจำลองข้อมูล Discord รวมสลับเซิร์ฟเวอร์ เลือกหมวด ออกจากระบบ และตรวจหน้ามือถือไม่ล้นแนวกว้าง Build, lint, unit 48 และ integration 33 ผ่าน |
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
