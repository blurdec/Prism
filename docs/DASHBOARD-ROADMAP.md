# Prism Dashboard — ผลรีเสิร์ชและลำดับพัฒนา

ตรวจ 3 ธันวาคม 2026 UTC จากคู่มือสาธารณะของผลิตภัณฑ์และซอร์ส Prism ที่ commit `6b33886` ส่วนหน้าที่ต้องล็อกอินของผลิตภัณฑ์อื่นไม่ได้ทดสอบด้วยบัญชีแอดมิน ตัวอย่างด้านล่างใช้เป็นแนวทางด้านการทำงานและโครงสร้างเมนู

## สถานะ 13 ธันวาคม 2026

ตรวจโค้ดล่าสุดแล้ว รายการช่องว่างด้านล่างเป็นบันทึกเดิมเมื่อ 3 ธันวาคม

- Live alerts เลือกส่งทดสอบจากบัตรแต่ละบัญชีได้ ยืนยันห้องที่บันทึก และตรวจผลใน Activity log
- Music → Live player เล่น พัก เล่นต่อ ข้าม สุ่ม ล้างคิว ลบเพลง จัดเพลย์ลิสต์ และปรับความดังเมื่อโหลดคิวแล้ว
- Activity log เลือกช่วง 7/30/90 วัน ประเภท ผู้ดำเนินการ และเลื่อนหน้าละ 25 รายการทั้งสองทิศทาง
- Discord channels แก้สิทธิ์ระดับบทบาทแบบอนุญาต ปฏิเสธ หรือใช้สิทธิ์เดิม มีรายการตรวจใน Setup

## สิ่งที่พบจากแดชบอร์ดอื่น

| บริการ | สิ่งที่คู่มือระบุ | สิ่งที่นำมาปรับใช้กับ Prism |
| --- | --- | --- |
| Carl-bot | จัดฟีเจอร์เป็นโมดูล มีตัวสร้าง Embed, Welcome, Roles, AutoMod, Logging และสิทธิ์คำสั่ง | แยกงานตั้งค่าที่เกี่ยวข้องไว้ในหมวดเดิม ให้แอดมินรู้ว่าหมวดไหนตั้งเสร็จแล้วและหมวดไหนต้องแก้ [Carl-bot Dashboard](https://carl.gg/about) |
| ProBot | มีสวิตช์ระดับโมดูลและคำสั่ง สามารถกำหนดบทบาทหรือห้องที่ใช้คำสั่งได้ | แสดงสถานะเปิดหรือพักให้ชัดในหน้าของโมดูล แยกจากผลตรวจสิทธิ์และการเชื่อมต่อ [ProBot Dashboard Setup](https://docs.probot.io/docs/getting-started/dashboard) |
| Dyno | แยกบันทึกการตั้งค่า การม็อด AutoMod และคำสั่ง โดยบันทึกผู้ทำ เหตุการณ์ และเวลา | เริ่มจาก log การตั้งค่า Prism และการส่งแจ้งเตือน ก่อนขยายไปยังเคสของทีมม็อด [Dyno Web Logs](https://docs.dyno.gg/en/dashboard/logs) |
| Streamcord | มีรายการบัญชีที่ติดตาม ค้นหาได้ เห็นจำนวนต่อแพลตฟอร์ม และแสดงปัญหาการส่งล่าสุดพร้อมแนวทางแก้ | ให้แต่ละบัญชี Prism มีบัตรสถานะ ห้องปลายทาง และผลการส่งล่าสุดพร้อมวิธีแก้ [Stream Notifications](https://docs.streamcord.io/notifications/) · [Dashboard Error Codes](https://docs.streamcord.io/troubleshooting/dashboard-error-codes) |
| Ticket Tool | แยก Panel, หมวด Ticket, ทีมที่เข้าถึงได้ และทดสอบการเปิดและปิดก่อนใช้งานจริง | เริ่มจากหนึ่ง Panel และหนึ่งหมวดที่เปิด รับเรื่อง และปิด Ticket ได้ครบ พร้อมเข้าถึง Transcript ตามสิทธิ์ [Ticket Tool Quick Start](https://ticket-tool.app/docs/getting-started/quick-start) · [Ticket permissions](https://ticket-tool.app/docs/concepts/permissions) |
| Discord | Community Onboarding ให้สมาชิกเลือกบทบาทและห้องได้ และ AutoMod ส่งเหตุการณ์ไปยังห้องทีมม็อดที่กำหนด | ทำ Quick Setup สำหรับแอดมิน Prism และใช้ความสามารถ native ของ Discord ในจุดที่รองรับ [Discord Community Onboarding](https://support.discord.com/hc/en-us/articles/11074987197975-Community-Onboarding-FAQ) · [Discord AutoMod guidance](https://support.discord.com/hc/en-us/articles/10989121220631-How-to-Protect-Your-Server-from-Raids-101) |

## Dashboard Upgrade — ลำดับส่งมอบ

| ช่วง | ขอบเขตและเกณฑ์จบ | สถานะ |
| --- | --- | --- |
| 1 · Overview และ Analytics | ใช้ OAuth และ Discord API เดิม ตรวจ REST แยกจาก Gateway แสดงจำนวนสมาชิกแบบประมาณการ ห้องที่มองเห็น และบทบาท อ่าน Activity เดิมและรวม join/leave จาก Member Worker โดยกันซ้ำ | ทำ Overview, Search, Analytics และ Member Growth แล้ว ต้องเปิด Worker จึงมีเหตุการณ์จริง |
| 2 · Discord operations | ใช้สิทธิ์ของผู้ใช้และบอทจาก Discord ตรวจลำดับยศและห้องภายในกิลด์ ปิดช่องลบโดยไม่ยืนยัน ใช้ Discord Audit Log Reason และจำกัดการเปลี่ยนชื่อช่อง 10 นาที | ทำ Channel CRUD, category, ordering, slowmode และ lock ของ @everyone พร้อม Role CRUD, color, permission ที่กำหนดไว้, ordering และ assignment แล้ว ตัวแก้ permission overrides ขั้นสูงยังค้าง |
| 3 · Moderation และ Insights | กฎ AutoMod เดิมทำงานร่วมกับคำสั่งม็อดที่ตรวจสิทธิ์ เพิ่มเคสเตือนและ log พร้อมตัวกรอง เก็บตัวนับข้อความ คำสั่ง Voice และ engagement จากแหล่งข้อมูลจริง | ทำ Kick/Ban/Timeout แล้ว ระบบเคสเตือน ประวัติทีมงาน Alerts และ metrics เพิ่มเติมยังค้าง |
| 4 · Community, Tickets และ Events | รักษา Button Roles, Welcome และ DM เพิ่มการยืนยันสมาชิก, Auto Roles, Events และ Ticket Panel ที่เปิด/รับเรื่อง/ปิดได้ พร้อม Transcript ส่วนตัว 60 วินาที | งานใหม่ในช่วงนี้ยังค้างและต้องทดสอบในกิลด์จริง |
| 5 · Automation และ Music | ต่อ Live alerts/Embed เดิมด้วยผลส่งรายบัญชีและทดสอบข้อความ เพิ่ม scheduled jobs และควบคุม Lavalink จาก Dashboard โดยตรวจ DJ และช่องเสียง ทำ Server Setup Wizard กับเทมเพลตที่ป้องกันการรันซ้ำ | มีตัวตั้งค่า Live, Embed, Welcome, DJ และพรีวิวเทมเพลตเดิม เพิ่มเลือกห้องตามชื่อและผลส่งล่าสุดรายบัญชีแล้ว งานส่งทดสอบจาก Dashboard และตัวควบคุมเพลงยังค้าง |
| 6 · Economy และ Club | ต่อ XP, โปรไฟล์, เครดิตและเกมเข้า PostgreSQL แบบ atomic/idempotent ตรวจ leaderboard แล้วเชื่อม Discord SKUs และ Entitlements เพื่อแสดงสิทธิ์สมาชิกจริง | ใช้หน้าตั้งค่าที่มีอยู่ ระบบเศรษฐกิจถาวรและ Subscription จริงยังค้าง |

ทำแต่ละช่วงจากข้อมูลจริง เมื่อข้อมูลยังไม่มีให้แสดงสถานะตามแหล่งข้อมูลและทดสอบกิลด์แยกก่อนเปิดใช้จริง การเริ่ม Analytics จาก Member Worker เก็บเฉพาะสถิติที่ relay ได้รับ รักษาช่องทางเดิมสำหรับ Welcome/Goodbye การเก็บข้อความ คำสั่ง และเสียงต้องออกแบบขอบเขตข้อมูลและอายุการเก็บก่อน

[Discord Guild API](https://docs.discord.com/developers/resources/guild) · [Discord Channel API](https://docs.discord.com/developers/resources/channel)

## รอบ UI ที่เพิ่มใน Dashboard

- Overview มี Quick Setup และทางลัดเข้า Feature library มีรายการ 45 ฟีเจอร์ใน 6 หมวด พร้อมค้นและกรองตามสถานะ จากเมนูเซิร์ฟเวอร์เปิดด้วย `?view=features`
- Quick Setup ยืนยันสิทธิ์จาก Discord OAuth ของเซิร์ฟเวอร์ที่เลือกและแสดงว่าตรวจพบค่าตั้งบริการหรือยัง การทดสอบว่าเข้าเซิร์ฟเวอร์ ส่งข้อความ หรือเล่นเพลงจริง ให้ใช้ทางลัดเข้าโมดูลที่มีอยู่
- ป้าย Open in Prism ใช้กับหน้าที่เปิดได้ในเว็บ, Requires setup ใช้กับเครื่องมือที่ต้องมีสิทธิ์หรือเชื่อมบริการ และ Planned ใช้กับขอบเขตที่จะทำหลังบ้าน ไม่มีคำสั่งให้เปิดใช้รายการ Planned

## ช่องว่างใน Prism ที่ตรวจจากโค้ดก่อนเพิ่ม Quick Setup

- Workspace มี 18 มุมมองและเมนูเลื่อนบนมือถือแล้ว แต่หน้า Overview ยังเป็นกราฟหรือข้อความพร้อมลิงก์ และหน้า Setup ตรวจเฉพาะห้องสำหรับ Embed เริ่มที่ [หน้า Guild Dashboard](../apps/web/app/%28server%29/dashboard/%5BguildId%5D/page.tsx) และ [Channel Access Check](../apps/web/components/dashboard/channel-access-check.tsx)
- Live alerts รองรับ 5 บัญชีต่อแพลตฟอร์ม แต่ใช้ตัวเลือกทีละบัญชีและให้กรอก ID ห้อง Discord เอง มีสถานะความพร้อมของผู้ให้บริการและสถานะสมัคร Twitch บางส่วน ยังขาดผลส่งล่าสุดรายบัญชี เริ่มที่ [Notification Editor](../apps/web/components/dashboard/notification-editor.tsx)
- Activity log อ่านเหตุการณ์ล่าสุด 8 รายการโดยเลือกประเภทและเวลา ยังไม่มีตัวกรอง ผู้ดำเนินการ และหน้าถัดไปใน UI ตัวเลข Active alerts เคยอ่านจาก view `social_alerts` เดิม เมื่อ 3 ธ.ค. 2026 ตรวจแล้วพบว่าเป็น view ของ `prism.social_alerts` ที่ตัวส่งไม่ได้อ่าน จึงเปลี่ยนไปนับจาก `prism_notifications` (ดู [HANDOFF](HANDOFF.md#overview-needs-attention)) [Dashboard database](../apps/web/lib/dashboard/database.ts)
- หน้า Tickets มีส่วนตั้งค่า แต่ยังค้างวงจรการใช้งานจริงและ Transcript ตาม [บันทึกส่งต่องาน](HANDOFF.md)

## ลำดับการพัฒนา

### 1. Quick Setup และสถานะการทำงานบน Overview

- เริ่มจากรายการตรวจ 3 อย่าง ได้แก่ Prism อยู่ในเซิร์ฟเวอร์หรือยัง ห้องที่เลือกให้สิทธิ์ครบหรือยัง และโมดูลอย่าง Live alerts หรือ Welcome เชื่อมระบบที่ต้องใช้ครบหรือยัง แยกสถานะ ตั้งค่าครบ, ต้องตั้งค่า, สิทธิ์ไม่พอ และตรวจไม่ได้ พร้อมลิงก์ตรงไปส่วนที่แก้ไข
- บนมือถือให้คงแถบบนกะทัดรัด เรียงรายการที่ต้องแก้ก่อนกิจกรรมล่าสุด ใช้หนึ่งคอลัมน์และเลื่อนดูรายละเอียดได้ เมนูเต็มยังอยู่ในแผงข้าง
- เกณฑ์จบ ตรวจกรณีบอทไม่อยู่ในกิลด์ สิทธิ์ห้องหาย ผู้ให้บริการไม่เชื่อม และคำขอตรวจหมดเวลา โดยทุกสถานะให้ข้อความและทางไปต่อที่ตรงกับผลตรวจจริง

### 2. ปรับ Live alerts ให้ตรวจและแก้ได้จากรายการเดียว

- แสดงบัตรรายบัญชีที่มีแพลตฟอร์ม ห้องปลายทาง สถานะเปิดหรือพัก ผลการส่งล่าสุด และลิงก์แก้ไข ใช้ตัวเลือกห้องที่แสดงชื่อและตรวจสิทธิ์ผ่าน API ฝั่งเซิร์ฟเวอร์ ส่วน YouTube ค่อยเพิ่มค้นด้วย `@handle` โดยเก็บ Channel ID ที่ยืนยันแล้ว
- เพิ่มการส่งทดสอบแบบกดยืนยัน แยกจากเหตุการณ์ LIVE ใช้ห้องที่ผู้ใช้เลือกโดยชัดเจน ปิด mentions และรักษากลไกป้องกันส่งซ้ำ บอกให้ชัดเมื่อยังไม่มีการส่งที่ตรวจสอบได้ แยกผลทดสอบออกจากผลส่ง LIVE ล่าสุด
- เกณฑ์จบ บัญชีสองรายการในแพลตฟอร์มเดียวกันเลือกคนละห้องได้ ตรวจพบกรณีห้องถูกลบหรือ Prism ส่งไม่ได้ และเหตุการณ์ซ้ำยังไม่ส่งซ้ำ สถานะล่าช้าของ YouTube ต้องสะท้อน scheduler และโควตาจริง
- การทดสอบ LIVE ทั้งเส้นทางยังต้องมี Twitch EventSub, YouTube Data API key และ scheduler หรือตัวเชื่อม TikTok LIVE ที่ได้รับอนุญาต ตาม [คู่มือตั้งค่า](../README.md#แจ้งเตือน-youtube-และ-tiktok-live)

### 3. Activity log สำหรับทีมแอดมิน

- เพิ่มตัวกรองตามช่วงเวลาและประเภท พร้อมแสดงเวลา ผู้ทำ และสิ่งที่เปลี่ยน เริ่มจากการแก้ค่าที่ Prism จัดการและผลการส่งแจ้งเตือน
- API ยืนยันสิทธิ์ทุกครั้งและแบ่งหน้าตามเซิร์ฟเวอร์ จำกัดรายละเอียดที่เก็บ และแยกข้อมูลส่วนตัวหรือเนื้อหา Ticket ออกจากรายการทั่วไป

### 4. Tickets แบบครบวงจร

- ทำหนึ่งหมวดและหนึ่ง Panel ก่อน ใช้ลำดับเปิด → รับเรื่อง → ปิด จากนั้นจัดเก็บ Transcript v2 รองรับ Components V2 ในพื้นที่ private และออกลิงก์ 60 วินาทีหลังตรวจสิทธิ์
- เมื่อยืนยันวงจรบนเซิร์ฟเวอร์ทดสอบแล้ว ค่อยเพิ่มรายการ Ticket สำหรับทีมงาน หลายหมวด และรายงาน

**ตรวจต่อ** ทดสอบกับ Discord จริงหลังพักเครื่องและตรวจสิทธิ์หลายบัญชีตาม HANDOFF
