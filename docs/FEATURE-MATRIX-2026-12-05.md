# Prism feature gap matrix — 5 ธันวาคม 2026 (รอบ Complete Feature Gap Audit)

อ้างอิงต่อจาก [Full audit](AUDIT-2026-12-05.md) และ [บันทึกส่งต่องาน](HANDOFF.md)

## วิธีตรวจ

- **โค้ด**: อ่าน panel, API route, parser ของการตั้งค่า, runtime และ worker ของแต่ละเมนู
- **เทสต์**: web unit 203, integration 129 (Postgres 16 ในเครื่อง, Discord API และ AI ถูก mock) และ worker 45
- **Prod**: Supabase SQL/advisor, ชื่อ env บน Vercel (ไม่เปิดดูค่า) และ endpoint สาธารณะ
- **ยังไม่ได้ทดสอบในกิลด์ Discord จริงเลยสักเมนู** ทุกแถวจึงอยู่ในหมวด 8 (Requires real production testing) ด้วย

## สิ่งที่ทุกเมนูต้องพึ่ง (สถานะบน Production วันนี้)

| ส่วน | สถานะ | หลักฐาน |
| --- | --- | --- |
| Web + API บน Vercel (icn1) | ทำงาน | deploy สำเร็จ, `/api/status` web/interactions/db up |
| Supabase schema + RLS | ครบ | migration ที่ขาด 5 ไฟล์ apply แล้ว, ตาราง prism* เปิด RLS, anon/authenticated อ่านไม่ได้ |
| Interactions endpoint (slash commands, ปุ่ม, modal) | ตั้งค่าแล้ว | มี `DISCORD_PUBLIC_KEY`, `/api/status` interactions up |
| **Member Worker** (gateway events + scheduler ทุกนาที) | **ไม่มี** | ไม่มี `PRISM_MEMBER_EVENTS_TOKEN` บน Vercel, ไม่มีโฮสต์ |
| **Music Worker + Lavalink** | **ไม่มี** | `/api/status` lavalink = unconfigured |
| Twitch / YouTube / TikTok | ไม่มี key | ไม่มี env ของทั้งสามแพลตฟอร์ม |
| AI Gateway | น่าจะใช้ได้ผ่าน OIDC | ยังไม่ได้เรียกจริงหลัง login |

ตัวย่อในตาราง: **A** = ทำงานได้ด้วย Vercel + Interactions อย่างเดียว, **W** = ต้องมี Member Worker, **S** = ต้องมี scheduler (ซึ่งมาจาก Member Worker), **M** = Music Worker + Lavalink, **K** = ต้องมี key ภายนอก

## Matrix รายเมนู

หมวด: 1 Existing & working (โค้ด+เทสต์) · 2 Existing but incomplete · 3 Missing config fields · 4 Missing backend · 5 Missing schema · 6 Missing integration · 7 Broken/duplicated · 8 Requires real testing

| กลุ่ม | เมนู | ต้องพึ่ง | หมวด | ช่องว่างที่เหลือ / หมายเหตุ |
| --- | --- | --- | --- | --- |
| Server & Permissions | Overview (+ AI summary) | A | 1, 8 | AI summary ยังไม่ได้เรียกจริงบน Prod |
| | Analytics & insights | A/W | 2, 6, 8 | กราฟสมาชิกเข้าออกต้องมี Member Worker |
| | Setup & permissions (readiness) | A | 1, 8 | ตรวจ 21 โมดูล รวม Forms |
| | Server setup (template) | A | 1, 8 | |
| | Bot profile | A | 1, 8 | |
| | Feature library | A | 1 | ป้ายสถานะตรงตามโค้ด ไม่มี Planned ค้าง |
| | Discord channels / roles | A | 1, 8 | |
| | Discord counters | S | 6, 8 | อัปเดตตามรอบ scheduler เท่านั้น |
| | Button roles / role menu | A | 1, 8 | |
| | Reactions & roles | W | 6, 8 | ต้องมี Member Worker รับ reaction |
| | Activity log | A | 1 | |
| | Staff & managers + Backup & restore | A | 1, 8 | Backup รวม Live alerts แล้ว (กู้คืนเป็นสถานะพัก ต้องเปิดเองทีละบัญชี) ยังไม่รวม AutoMod (อยู่ใน Discord) |
| Moderation & Safety | Anti-spam (Discord AutoMod) | A | 1, 8 | ใช้ AutoMod ของ Discord ผ่าน API |
| | Raid protection | W | 6, 8 | |
| | Member actions / Moderation cases (/warn, ลงโทษอัตโนมัติ) | A | 1, 8 | |
| | Protected roles | A | 1 | |
| | Server logs | W | 6, 8 | ข้อความของ log ต้องเปิด Message Content intent |
| | Anti-nuke | W | 6, 8 | |
| | Honeypot alerts | W | 6, 8 | |
| Welcome & Goodbye | Invites | W | 6, 8 | |
| | Verification | A/W | 2, 8 | ปุ่มยืนยันใช้ได้, การรอ screening ต้องมี Worker |
| | Welcome / Goodbye / Welcome DM | W | 6, 8 | คอลัมน์ `last_delivery` เพิ่งลง Prod รอบนี้ |
| | Refract · Auto roles | W | 6, 8 | |
| Live | Live alerts (+ YouTube uploads, Send test) | K, S | 6, 8 | ไม่มี key ทั้ง 3 แพลตฟอร์ม และไม่มี scheduler |
| | Announcement embeds | A | 1, 8 | |
| | Shop status | S | 6, 8 | |
| Tools | Command guide / Request composer / Discord FAQ | A | 1 | |
| | Starboard | W | 6, 8 | |
| | Scheduled messages & reminders | S | 6, 8 | `/remind` บันทึกได้ แต่ส่งเมื่อ scheduler ทำงาน |
| | Auto delete & slowmode | S | 2, 6, 8 | slowmode ใช้ได้ทันที, auto delete ต้องมี scheduler |
| Community | Music (+ แผงคุมคิว, playlists) | M | 6, 8 | |
| | Tickets (+ reopen, rating, SLA) | A | 1, 8 | |
| | Ticket analytics | A | 1 | |
| | Light · Levels | W | 2, 6, 8 | `/rank` `/levels` ใช้ได้ แต่ XP จากแชตและเสียงต้องมี Worker |
| | Events / Polls | A | 1, 8 | |
| | Suggestions + Forms | A | 1, 8 | ตาราง form_submissions ลง Prod รอบนี้ |
| | Giveaways | A, S | 2, 6, 8 | เข้าร่วมได้, การจับรางวัลตอนหมดเวลาต้องมี scheduler |
| | Rays · Custom commands | A | 1, 8 | มีเงื่อนไขห้องและบทบาทอยู่แล้ว |
| | Rays · Autoresponders | W | 2, 6, 8 | รอบนี้เพิ่ม Ends with, เปิด/ปิดรายกฎ, ห้องที่ยกเว้น, บทบาทที่ต้องมีและที่ยกเว้น และต่อมาเพิ่มการตอบเป็น embed ยังไม่มี regex และ log ทุกครั้งที่ตอบ (ดูด้านล่าง) |
| | Shards + Cards + Card trading | A | 1, 8 | ตาราง card_trades ลง Prod รอบนี้ |
| | Profiles & Facets | A | 1, 8 | |
| | Chambers | W | 6, 8 | |
| | Sticky messages | W | 6, 8 | |
| | Prism Club | A | 1 | หน้าข้อมูล ไม่มี billing |

**หมวด 7 (Broken/duplicated)**: ไม่พบระบบซ้ำในรอบนี้ ส่วนที่พังจริงบน Prod คือคอลัมน์ `prism_greetings.rules.last_delivery` ที่โค้ดใช้แต่ไม่เคยลง Prod ซึ่งแก้แล้ว (apply migration)

## Rays: ทำอะไรแล้ว ทำไมบางข้อยังไม่ทำ

| ความสามารถตาม brief | สถานะ |
| --- | --- |
| Exact / Contains / Starts with | มีอยู่แล้ว |
| Ends with | **เพิ่มแล้ว** (dashboard, server, worker) |
| Enable/Disable รายกฎ | **เพิ่มแล้ว** กฎที่ปิดไม่ถูกส่งให้ worker เลย |
| Channel conditions / Excluded channels | มีห้องที่อนุญาตอยู่แล้ว **เพิ่มห้องที่ยกเว้น** (thread นับเป็นห้องแม่) |
| Role conditions / Excluded roles | **เพิ่มแล้ว** worker ตรวจก่อนเลือกกฎ และ server ตรวจซ้ำ |
| Cooldown, Trigger priority, Role action | มีอยู่แล้ว (เรียงลำดับได้, กฎแรกที่ตรงชนะ) |
| กันตอบซ้ำ / infinite loop | มีอยู่แล้ว: ไม่สนข้อความจากบอท/webhook, nonce ต่อข้อความ, cooldown |
| Regex | **ไม่ทำ** Node ไม่มี timeout สำหรับ regex จึงกัน ReDoS ไม่ได้ถ้าไม่เพิ่ม native dependency (RE2) |
| Embed responses | **เพิ่มแล้ว** (รอบแยก) เลือกข้อความธรรมดาหรือ embed พร้อมหัวข้อและสี กฎเดิมยังเป็นข้อความธรรมดา |
| Execution logs | บันทึกเฉพาะตอนให้บทบาทไม่สำเร็จ (`rays.role_failed`) ไม่ log ทุกการตอบ เพื่อไม่ให้ audit log โตตามจำนวนข้อความ |

กฎที่บันทึกไว้ก่อนรอบนี้โหลดได้ตามเดิม (ถือว่าเปิดอยู่และไม่มีเงื่อนไขเพิ่ม) ไม่มี migration เพราะเก็บใน `settings_json`

**ต้อง deploy Member Worker เวอร์ชันนี้** ก่อนใช้ "Ends with" เพราะ worker รุ่นเก่าจะปฏิเสธชุดกฎที่มี match ที่ไม่รู้จัก

## Competitor research

ลองเปิดเอกสารทางการของ Carl-bot, Dyno, MEE6 และ Xenon จากเซสชันนี้แล้ว แต่ **network ของเซสชันบล็อกทั้ง 4 โดเมน** (DNS ไม่ resolve) จึงยังไม่มีการเทียบจากเอกสารทางการในรอบนี้ สิ่งที่เพิ่มใน Rays อิงจากรายการใน brief ไม่ได้คัดลอกโค้ดหรือข้อความจากคู่แข่ง ตารางเทียบรอบก่อนอยู่ใน [Full audit ข้อ 3](AUDIT-2026-12-05.md)

## Environment variables ที่ยังต้องตั้ง (ชื่อเท่านั้น)

- **Vercel**:
  - `PRISM_MEMBER_EVENTS_TOKEN`, `PRISM_SHARD_STATUS_TOKEN`, `CRON_SECRET`
  - `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `TWITCH_EVENTSUB_SECRET`
  - `YOUTUBE_DATA_API_KEY`, `TIKTOK_LIVE_RELAY_SECRET`
  - ใส่หรือไม่ก็ได้: `AI_GATEWAY_API_KEY` (เฉพาะกรณีไม่ใช้ OIDC)
- **Worker (`apps/voice-worker/.env`)**:
  - `DISCORD_BOT_TOKEN`, `PRISM_MEMBER_EVENTS_ORIGIN`, `PRISM_MEMBER_EVENTS_TOKEN`
  - `PRISM_SHARD_STATUS_ORIGIN`, `PRISM_SHARD_STATUS_TOKEN`
  - `LAVALINK_URL`, `LAVALINK_PASSWORD`, `PRISM_MUSIC_DATABASE_URL`
  - ใส่หรือไม่ก็ได้: `PRISM_MEMBER_MESSAGE_CONTENT`, `PRISM_MUSIC_GUILD_IDS`, `PRISM_MUSIC_CATALOG`, `PRISM_MUSIC_PREFIX`, `PRISM_MUSIC_ICON_IDS`
