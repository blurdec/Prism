export type Guide = {
  slug: string
  title: string
  summary: string
  sections: { title: string; body: string }[]
  links: { label: string; href: string }[]
  reference?: { kind: 'Commands' | 'Variables' | 'Setup'; name: string; description: string }[]
}

export const guides: [Guide, ...Guide[]] = [
  {
    "slug": "getting-started",
    "title": "Getting started",
    "summary": "Invite Prism and open your server dashboard.",
    "sections": [
      {
        "title": "Add Prism to Discord",
        "body": "Open the invite and choose a server you own or manage. Review the permissions in Discord before authorizing."
      },
      {
        "title": "Sign in and choose a server",
        "body": "Sign in with Discord. Pick a server you manage, then choose a module from the sidebar."
      },
      {
        "title": "Start with a permissions check",
        "body": "Open Setup & permissions. Check which channels your account and Prism can use to send an embed."
      }
    ],
    "links": [
      {
        "label": "Add to Discord",
        "href": "/invite"
      },
      {
        "label": "Open Dashboard",
        "href": "/dashboard"
      }
    ]
  },
  {
    "slug": "dashboard",
    "title": "Server dashboard",
    "summary": "Find the right workspace for each server task.",
    "sections": [
      {
        "title": "Pick a module",
        "body": "Overview, Setup, Channels, Roles, Activity, Announcements, Live alerts, Command guide, Room templates, Music, Credits, Tickets, Button roles, Anti-spam, Welcome, Goodbye, Welcome DMs, and Prism Club each open independently. You can bookmark a module’s URL."
      },
      {
        "title": "Switch servers",
        "body": "Use Switch server in the sidebar to return to your server list. Every server view checks your Discord access."
      },
      {
        "title": "Find server resources",
        "body": "Channels and Roles read from Discord. The channel directory only includes rooms that both your account and Prism can view."
      }
    ],
    "links": [
      {
        "label": "Open Dashboard",
        "href": "/dashboard"
      }
    ]
  },
  {
    "slug": "permissions",
    "title": "Bot permissions",
    "summary": "Check what Prism can do in your Discord server.",
    "sections": [
      {
        "title": "Check embed access",
        "body": "Open Setup & permissions and run the check. Embed delivery requires View Channel, Send Messages, and Embed Links where appropriate."
      },
      {
        "title": "Review the right channel",
        "body": "Discord channel overrides affect access. Check both the Prism role and your account before troubleshooting a failed publish."
      },
      {
        "title": "Start with limited access",
        "body": "Grant the permissions needed by the feature and keep bot tokens private."
      }
    ],
    "links": [
      {
        "label": "Permissions & FAQ",
        "href": "/faq"
      },
      {
        "label": "Privacy policy",
        "href": "/privacy"
      }
    ]
  },
  {
    "slug": "embeds",
    "title": "Publish an embed",
    "summary": "Compose, save and send a Discord message.",
    "sections": [
      {
        "title": "Create a draft",
        "body": "In your server dashboard, open Messages → Announcements. Select a channel Prism can write to and fill in the message details."
      },
      {
        "title": "Preview the message",
        "body": "Check the rendered title, description and links, then save your draft."
      },
      {
        "title": "Send it to Discord",
        "body": "Choose Send when the preview is ready. Test in a channel you control before publishing a public announcement."
      }
    ],
    "links": [
      {
        "label": "Open Announcements",
        "href": "/dashboard?view=embeds"
      }
    ]
  },
  {
    "slug": "button-roles",
    "title": "Button roles",
    "summary": "Let members opt in to a role from a Discord message.",
    "sections": [
      { "title": "Enable permissions", "body": "Give Prism Manage Roles, place its role above the ordinary role to offer, and make sure your account can manage that role." },
      { "title": "Publish a panel", "body": "Open your server in Dashboard and select Button roles. Pick a channel and role, enter the message, and publish." },
      { "title": "Test with a member", "body": "Click Get role and Remove role in the posted message. Delete the message in Discord to stop new selections." }
    ],
    "links": [{ "label": "Open Dashboard", "href": "/dashboard" }]
  },
  {
    "slug": "anti-spam",
    "title": "Anti-spam and mention raids",
    "summary": "Set up Discord AutoMod to block spam content and excessive mentions.",
    "sections": [
      { "title": "Check permissions", "body": "Your account and the Prism bot role both need Manage Server. Open your server in the Dashboard and choose Moderation → Anti-spam." },
      { "title": "Choose and save a filter", "body": "Turn on spam content or mention spam and save each rule. Mention spam supports 1–50 unique user and role mentions per message and optional mention-raid detection. Discord applies the rules directly." },
      { "title": "Review existing rules and test", "body": "If a rule already exists for a filter, edit it in Discord’s Server Settings → AutoMod. You can also manage exceptions and alert channels there. Test in a dedicated server with an ordinary member account because moderators with Manage Server or Administrator are exempt." }
    ],
    "links": [{ "label": "Open Dashboard", "href": "/dashboard" }, { "label": "Discord AutoMod help", "href": "https://support.discord.com/hc/en-us/articles/4421269296535-AutoMod-FAQ" }]
  },
  {
    "slug": "welcome-goodbye",
    "title": "Welcome and goodbye messages",
    "summary": "Choose a preset, edit the message, and preview what new or departing members will see.",
    reference: [
      { kind: 'Variables', name: '{member}', description: 'The member mention. Notifications depend on the selected greeting settings.' },
      { kind: 'Variables', name: '{username}', description: 'The member display name.' },
      { kind: 'Variables', name: '{server}', description: 'The Discord server name.' },
      { kind: 'Variables', name: '{count}', description: 'The current member count.' },
    ],
    "sections": [
      { "title": "Choose where to send", "body": "Open your server Dashboard and pick Welcome messages, Goodbye messages or Welcome DMs. Each has separate settings and an enable switch. For channel messages, select a room where Prism can post." },
      { "title": "Edit the text or embed", "body": "Use a preset or write a message. Insert {member}, {username}, {server} or {count}. Embeds can show a title, accent color, avatar, image and footer. Welcome channel messages can optionally notify the joining member." },
      { "title": "Connect the member worker", "body": "Automatic delivery requires an online Prism Member Worker with the Discord Server Members Intent and a configured relay on the web host. Test by joining and leaving a test server with an ordinary account. Discord may block delivery when the member’s DMs are closed." }
    ],
    "links": [{ "label": "Open Dashboard", "href": "/dashboard" }]
  },
  {
    "slug": "live-alerts",
    "title": "Live alerts",
    "summary": "Set up separate destinations for Twitch, YouTube and TikTok.",
    reference: [
      { kind: 'Variables', name: '{account}', description: 'The configured creator account.' },
      { kind: 'Variables', name: '{platform}', description: 'Twitch, YouTube or TikTok.' },
      { kind: 'Variables', name: '{url}', description: 'The live stream link.' },
      { kind: 'Variables', name: '{title} / {game}', description: 'The title and category supplied by the platform when available.' },
    ],
    "sections": [
      {
        "title": "Add an account",
        "body": "In Dashboard → Live → Live alerts & embeds, select a platform, enter its account or channel ID, choose a Discord destination and customize the embed. Each server supports up to five accounts per platform."
      },
      {
        "title": "Connect the platform",
        "body": "Twitch uses EventSub. YouTube checks periodically and uses a channel ID beginning with UC. TikTok requires an authorized LIVE event relay."
      },
      {
        "title": "Review before enabling",
        "body": "Save the rule and verify the provider is configured before enabling delivery. Each rule can route to a different channel."
      }
    ],
    "links": [
      {
        "label": "Open Dashboard",
        "href": "/dashboard"
      }
    ]
  },
  {
    "slug": "music",
    "title": "Music & voice",
    "summary": "Listen on the website or set up Discord voice playback.",
    "sections": [
      {
        "title": "Play the home-page tracks",
        "body": "The homepage player streams original Prism instrumentals. Select a track or use Play, Pause, Previous, Next and the seek bar."
      },
      {
        "title": "Connect the Voice Worker",
        "body": "Discord voice playback requires Lavalink and a running Voice Worker. Give Prism Connect and Speak in the intended voice channel."
      },
      {
        "title": "Run a voice command",
        "body": "Join a voice channel and use /play with a song and artist or a YouTube, Spotify, Apple Music or SoundCloud link. The reply is a card with the artwork, length and queue position. Use /queue and /skip to manage playback."
      },
      {
        "title": "Set up a music room",
        "body": "Run /setup (Manage Channels). Prism creates a Prism Music category with a text room and a voice room, and posts a control panel. In the text room members just type a song name or paste a link: Prism plays it, removes the message and keeps the panel up to date. The panel has Stop, Previous, Pause, Next, Shuffle, volume, Loop (off, song, queue) and a Request a song button. Prism needs Manage Messages in that room."
      }
    ],
    "links": [
      {
        "label": "Play the homepage tracks",
        "href": "/#music-player"
      },
      {
        "label": "Voice Worker setup",
        "href": "https://github.com/blurdec/Prism/tree/main/apps/voice-worker"
      },
      {
        "label": "Music commands",
        "href": "/commands"
      }
    ]
  },
  {
    slug: 'tts',
    title: 'TTS: อ่านข้อความด้วยเสียงภาษาไทย',
    summary: 'ให้ Prism อ่านข้อความในแชทออกเสียงในห้องเสียง ตั้งเป็นเสียงภาษาไทยได้',
    sections: [
      { title: '1. เปิดระบบเพลงก่อน', body: 'TTS ใช้ตัวเชื่อมเสียงเดียวกับเพลง (Music Worker และ Lavalink) ไปที่แดชบอร์ด → Music แล้วเปิดใช้งาน คำสั่ง /tts จะขึ้นในเซิร์ฟเวอร์พร้อมคำสั่งเพลง' },
      { title: '2. เปิดแหล่งเสียง HTTP บน Lavalink', body: 'เสียงอ่านมาจากเสียงของ Google Translate และเล่นผ่าน Lavalink ในไฟล์ application.yml ของ Lavalink ให้ตั้ง lavalink.server.sources.http เป็น true แล้วรีสตาร์ต Lavalink (คำค้นและลิงก์ที่สมาชิกพิมพ์ใน /play ยังไปได้เฉพาะเว็บเพลงที่อนุญาตเหมือนเดิม)' },
      { title: '3. เปิด Message Content Intent', body: 'Discord Developer Portal → Bot → เปิด Message Content Intent เพื่อให้ Prism อ่านข้อความได้ ถ้าไม่เปิด Prism จะได้ข้อความว่างและไม่พูดอะไร' },
      { title: '4. เริ่มอ่านเป็นภาษาไทย', body: 'เข้าห้องเสียง แล้วพิมพ์ /tts join ในห้องแชทที่อยากให้อ่าน ค่าเริ่มต้นเป็นเสียงภาษาไทยอยู่แล้ว (หรือเลือก voice: ไทย · Thai) Prism จะเข้าห้องเสียงและอ่านข้อความจากห้องแชทนั้นและแชทของห้องเสียง เฉพาะคนที่อยู่ในห้องเสียงเดียวกัน' },
      { title: '5. เปลี่ยนเสียงหรือหยุด', body: 'ใช้ /tts voice เพื่อเปลี่ยนภาษา (ไทย อังกฤษ ญี่ปุ่น เกาหลี จีน และอื่น ๆ) ใช้ /tts leave เพื่อหยุดอ่าน Prism ออกเองเมื่อทุกคนออกจากห้องเสียง ระหว่างเปิด TTS จะเปิดเพลงไม่ได้ และระหว่างเปิดเพลงจะเปิด TTS ไม่ได้ เพราะบอทอยู่ได้ทีละห้องเสียงต่อเซิร์ฟเวอร์' },
      { title: '6. (แนะนำ) ใช้เสียงที่มีใบอนุญาต', body: 'เสียงเริ่มต้นของ Google Translate ใช้ฟรีแต่ไม่ใช่บริการทางการ อาจหยุดทำงานได้ ถ้าต้องการเสียงที่ถูกต้องและเสถียรกว่า ให้เปิด Cloud Text-to-Speech API ใน Google Cloud สร้าง API key ที่จำกัดให้ใช้แค่ API นี้ แล้วใส่ GOOGLE_TTS_API_KEY ในไฟล์ .env ของ Worker แล้วรัน docker compose up -d อีกครั้ง Prism จะใช้เสียง Cloud ก่อน และถ้าบรรทัดไหนสร้างไม่ได้จะกลับไปใช้เสียง Translate ให้เอง ดูสถานะได้ที่แดชบอร์ด → ความพร้อม → TTS & focus room (ห้ามวางคีย์ในแชทหรือในโค้ด)' },
    ],
    reference: [
      { kind: 'Commands', name: '/tts join', description: 'เข้าห้องเสียงของคุณและอ่านข้อความในห้องแชทที่พิมพ์คำสั่ง (เลือกภาษาได้ ไม่เลือก = ไทย)' },
      { kind: 'Commands', name: '/tts voice', description: 'เปลี่ยนภาษาเสียงอ่านระหว่างใช้งาน' },
      { kind: 'Commands', name: '/tts leave', description: 'หยุดอ่านและออกจากห้องเสียง' },
      { kind: 'Setup', name: 'สิทธิ์ของ Prism', description: 'View Channel, Connect และ Speak ในห้องเสียง และ View Channel, Read Message History ในห้องแชทที่ให้อ่าน' },
      { kind: 'Setup', name: 'สิ่งที่ Prism อ่าน', description: 'ชื่อผู้พูดเมื่อเปลี่ยนคน ข้อความไม่เกิน 200 ตัวอักษร ลิงก์อ่านว่า “ลิงก์” ข้ามโค้ดบล็อกและสปอยเลอร์ รอคิวได้สูงสุด 10 ข้อความ' },
    ],
    links: [{ label: 'Open Dashboard', href: '/dashboard' }, { label: 'Voice Worker setup', href: 'https://github.com/blurdec/Prism/tree/main/apps/voice-worker' }],
  },
  {
    slug: 'shop-kit',
    title: 'ชุดร้านค้าบน Discord: ทิกเก็ต บูสต์ แจกของ ยืนยันตัวตน และอื่น ๆ',
    summary: 'ฟีเจอร์ที่ร้านค้าบน Discord ใช้บ่อย ทำได้ครบในแดชบอร์ด Prism และตกแต่งด้วยรูป สี และอีโมจิได้',
    sections: [
      { title: 'ทิกเก็ตสั่งซื้อ', body: 'แดชบอร์ด → Ticket settings ตั้งหมวด ยศทีมงาน หัวข้อ ข้อความ และปุ่ม ในส่วน Panel decoration เลือกสี ใส่รูปแบนเนอร์ รูปเล็กข้างข้อความ และอีโมจิบนปุ่มได้ (อีโมจิของเซิร์ฟเวอร์ใส่แบบ <:name:id>) แล้วไปที่ Ticket panels เพื่อโพสต์หรืออัปเดตแผง' },
      { title: 'ขอบคุณคนบูสต์', body: 'แดชบอร์ด → Boost thank-you เลือกห้อง ข้อความ สี รูป และติ๊กแจ้งเตือนคนบูสต์ได้ ตัวแปร {count} คือจำนวนบูสต์ของเซิร์ฟเวอร์ ต้องใช้ Member Worker' },
      { title: 'ประกาศขายของและรีสต็อก', body: 'แดชบอร์ด → ข้อความ → ประกาศ เขียนหัวข้อ ข้อความ ลิงก์ร้าน รูปสินค้า และสี แล้วโพสต์หรือตั้งเวลาโพสต์ได้ บันทึกเป็นแบบไว้ใช้ซ้ำได้' },
      { title: 'คำสั่งแจ้งชำระเงิน', body: 'แดชบอร์ด → Rays · Custom commands สร้างคำสั่ง เช่น /howtopay ใส่ข้อความ และใส่ Picture URL เป็นรูป QR จ่ายเงิน Prism จะตอบเป็น embed พร้อมรูป' },
      { title: 'แจกของ จำนวนสมาชิก รับยศ ยืนยันตัวตน', body: 'Giveaways จับรางวัลแบบยุติธรรมและประกาศผู้ชนะ · Discord counters แสดงจำนวนสมาชิกในชื่อห้อง · Button roles โพสต์ปุ่มรับยศหรือเมนูเลือกยศ · Verification โพสต์ปุ่มยืนยันเพื่อรับยศเห็นห้อง' },
      { title: 'ข้อความปักหมุด สุ่มลงห้องเสียง ป้องกันดิส', body: 'Sticky messages ดึงข้อความไว้ล่างสุดของห้อง · Random voice panel โพสต์ปุ่มสุ่มลงห้องเสียง ห้องที่มีคน ห้องว่าง และออกห้อง (ต้องใช้ Music Worker และสิทธิ์ Move Members) · Anti-spam, Raid protection และ Server logs กันสแปมและบันทึกการเตะ แบน' },
      { title: 'เลเวลอัป', body: 'Light · Levels ให้ XP จากแชทและห้องเสียง ประกาศเลเวลอัปในห้องที่เลือก และให้ยศตามเลเวล ดูอันดับได้ทั้งในเว็บและด้วย /rank, /levels' },
    ],
    reference: [
      { kind: 'Setup', name: 'รูปภาพ', description: 'ต้องเป็นลิงก์ https เช่น คัดลอกลิงก์รูปจาก Discord หรือเว็บฝากรูป' },
      { kind: 'Setup', name: 'อีโมจิของเซิร์ฟเวอร์', description: 'พิมพ์ \\:ชื่ออีโมจิ: ใน Discord เพื่อดูรหัสแบบ <:name:id> แล้วนำมาวาง' },
    ],
    links: [{ label: 'Open Dashboard', href: '/dashboard' }],
  },
  {
    slug: 'spectrum-goals',
    title: 'สเปกตรัมและเป้าหมายร่วมของเซิร์ฟเวอร์',
    summary: 'ดูว่าสมาชิกแต่ละคนเล่นเซิร์ฟเวอร์แบบไหนเป็นสีของ Prism และตั้งเป้าหมายให้ทั้งเซิร์ฟเวอร์ช่วยกันทำ',
    sections: [
      { title: '1. สเปกตรัมนับอะไรบ้าง', body: 'Prism นับกิจกรรม 30 วันล่าสุดเป็น 6 สี: แชท (ฟ้า) ห้องเสียง (เขียว) เพลง (ม่วง) เกม (แดง) การ์ด (ส้ม) และโฟกัส (เหลือง) แต่ละอย่างมีน้ำหนักไม่เท่ากัน เช่น 1 ข้อความ = 1 แต้ม 1 เพลง = 3 แต้ม 1 นาทีในห้องเสียง = 0.5 แต้ม สีของคุณคือการผสมสีตามสัดส่วนแต้ม ดูได้ด้วย /spectrum' },
      { title: '2. ยศสีตามสไตล์ (ไม่บังคับ)', body: 'แดชบอร์ด → สเปกตรัมและเป้าหมาย → เลือกยศให้แต่ละสี แล้วเปิดใช้งาน Prism จะให้ยศของสีที่เด่นที่สุดกับสมาชิกวันละครั้ง และถอดยศสีเดิมออก ยศของ Prism ต้องอยู่สูงกว่ายศที่เลือก และต้องมีสิทธิ์ Manage Roles' },
      { title: '3. ตั้งเป้าหมายร่วม', body: 'ที่หน้าเดียวกัน กดสร้างเป้าหมาย เลือกสิ่งที่นับ (ข้อความ นาทีในห้องเสียง เพลง นาทีโฟกัส หรือเกม) ตัวเลขเป้าหมาย ห้องที่จะโพสต์ความคืบหน้า และรางวัล มีได้พร้อมกัน 3 เป้าหมาย' },
      { title: '4. ความคืบหน้าและรางวัล', body: 'Prism โพสต์ข้อความพร้อมหลอดความคืบหน้าในห้องที่เลือก และแก้ข้อความเองทุกไม่กี่นาที เมื่อครบเป้า ทุกคนที่ช่วยนับในช่วงนั้นได้ Shards และ/หรือยศที่ตั้งไว้ ถ้าเลือกทำซ้ำทุกสัปดาห์ เป้าหมายจะเริ่มใหม่ทุกวันจันทร์ 00:00 เวลาไทย' },
    ],
    reference: [
      { kind: 'Commands', name: '/spectrum', description: 'ดูสเปกตรัมของคุณ หรือใส่ member: เพื่อดูของคนอื่น' },
      { kind: 'Commands', name: '/goal', description: 'ดูเป้าหมายของเซิร์ฟเวอร์และความคืบหน้าทั้งหมด' },
      { kind: 'Setup', name: 'ตัวนับข้อความและห้องเสียง', description: 'ข้อความนับผ่าน Member Worker และนาทีในห้องเสียงนับตอนให้ Voice XP ต้องเปิด Light จึงนับได้' },
    ],
    links: [{ label: 'Open Dashboard', href: '/dashboard' }],
  },
  {
    slug: 'focus',
    title: 'ห้องโฟกัส: จับเวลาอ่านหนังสือและทำงาน',
    summary: 'Prism จับเวลาโฟกัสสลับพักในห้องเสียง พูดบอกด้วยเสียงทุกช่วง และเก็บเวลาโฟกัสเป็นสถิติ',
    sections: [
      { title: '1. ต้องมีอะไรบ้าง', body: 'ห้องโฟกัสใช้ระบบเสียงเดียวกับเพลงและ TTS: เปิด Music ที่แดชบอร์ด ใช้ Music Worker และ Lavalink ที่เปิดแหล่งเสียง HTTP แล้ว (ดู /docs/tts)' },
      { title: '2. เริ่มโฟกัส', body: 'เข้าห้องเสียง แล้วพิมพ์ /focus start ค่าเริ่มต้นคือโฟกัส 25 นาที พัก 5 นาที 4 รอบ เปลี่ยนได้ด้วย minutes: break: rounds: Prism จะเข้าห้องเสียง พูดบอกตอนเริ่มแต่ละรอบและตอนพัก และโพสต์ตัวนับถอยหลังในห้องแชทที่พิมพ์คำสั่ง' },
      { title: '3. เวลาโฟกัสนับยังไง', body: 'เมื่อจบรอบโฟกัสแต่ละรอบ ทุกคนที่อยู่ในห้องเสียงตอนนั้นได้เวลาโฟกัสเท่ากับรอบนั้น ถ้าหยุดกลางรอบด้วย /focus stop จะนับเฉพาะนาทีที่ผ่านไปแล้ว ดูเวลาของคุณและอันดับสัปดาห์นี้ด้วย /focus stats' },
      { title: '4. ข้อจำกัด', body: 'ระหว่างโฟกัสเปิดเพลงหรือ TTS ในเซิร์ฟเวอร์เดียวกันไม่ได้ เพราะบอทอยู่ได้ทีละห้องเสียงต่อเซิร์ฟเวอร์ ถ้าทุกคนออกจากห้องเสียง Prism จะออกและหยุดจับเวลา' },
    ],
    reference: [
      { kind: 'Commands', name: '/focus start', description: 'เริ่มจับเวลา (minutes 5–90, break 1–30, rounds 1–8)' },
      { kind: 'Commands', name: '/focus stop', description: 'หยุดและออกจากห้องเสียง' },
      { kind: 'Commands', name: '/focus stats', description: 'เวลาโฟกัสวันนี้ สัปดาห์นี้ ทั้งหมด และ 10 อันดับสัปดาห์นี้' },
    ],
    links: [{ label: 'TTS setup', href: '/docs/tts' }],
  },
  {
    "slug": "rooms",
    "title": "Room templates",
    "summary": "Try a channel layout before setting up Discord.",
    "sections": [
      {
        "title": "Open the template preview",
        "body": "Pick a template in Room templates in the Dashboard. Review the sample channels it proposes."
      },
      {
        "title": "Check the scope",
        "body": "The layout uses sample channels. Automated room creation and temporary private voice rooms require additional bot integration."
      }
    ],
    "links": [
      {
        "label": "Open the Dashboard",
        "href": "/dashboard"
      }
    ]
  },
  {
    "slug": "commands",
    "title": "Commands",
    "summary": "Find command syntax, permissions and availability.",
    "sections": [
      {
        "title": "Search the guide",
        "body": "Use the command library to find a command by name or category. The guide labels commands by availability."
      },
      {
        "title": "Check the transport",
        "body": "Every Prism command is a slash command and runs through Discord interactions. Music commands such as /play are passed on to the Music Worker, which holds the voice connection."
      }
    ],
    "links": [
      {
        "label": "Search commands",
        "href": "/commands"
      }
    ]
  },
  {
    slug: 'tickets',
    title: 'Tickets & analytics',
    summary: 'Set up a private support inbox, publish a panel and report ticket activity.',
    sections: [
      { title: 'Configure your support inbox', body: 'In Dashboard, open Tickets and select Settings. Select a category and a staff role, enable the module and save. A ticket opens a private channel. Staff can claim it, and its creator or staff can close it.' },
      { title: 'Publish and test the panel', body: 'Open the Panels tab, select the public support channel and publish. Publishing again in the same channel updates the existing panel. Use a regular member to confirm that unrelated members cannot see the private ticket.' },
      { title: 'Manage access in Discord · จัดการสิทธิ์ใน Discord', body: 'Support staff can use /ticket add user:@Ari or /ticket remove user:@Ari in an active ticket. /ticket transcript id:42 links to a saved closed transcript. Sign in to Prism with the same Discord account before opening it. ทีมงานเพิ่มหรือถอนสิทธิ์รายคนในทิกเก็ตที่ยังเปิดได้ และต้องลงชื่อด้วยบัญชีเดียวกันเพื่ออ่านประวัติที่ปิดแล้ว' },
      { title: 'Reports and transcripts', body: 'Ticket analytics shows the current queue and daily opens and closes in UTC. Choose 7, 30 or 90 days and export the daily counts as CSV. Open Tickets → History and select Closed to open a retained transcript.' },
    ],
    reference: [
      { kind: 'Setup', name: 'Prism channel permissions', description: 'View Channels, Send Messages, Read Message History, Manage Channels and Manage Roles.' },
      { kind: 'Setup', name: 'Panel text', description: 'Set the title, message and button label in Dashboard. Save before publishing.' },
      { kind: 'Setup', name: 'Transcript retention', description: 'Set the retention period in Tickets. Authorized viewers open reports through a private link that expires in 60 seconds.' },
    ],
    links: [{ label: 'Open Dashboard', href: '/dashboard' }, { label: 'Check permissions', href: '/docs/permissions' }],
  },
  {
    slug: 'moderation',
    title: 'Moderation & server safety',
    summary: 'Configure safeguards, protected roles, moderation cases and audit alerts.',
    sections: [
      { title: 'Configure Discord AutoMod', body: 'Use Anti-spam to configure Discord AutoMod rules and exempt channels or roles. Test exemptions before enabling a rule throughout the server.' },
      { title: 'Review staff actions', body: 'Use Member actions to apply a timeout, kick or ban, and use Moderation cases to review recorded actions. Use Protected roles to exempt trusted roles from applicable Prism safeguards.' },
      { title: 'Find and reverse a case · ดูเคสและยกเลิกการลงโทษ', body: 'Enable Moderation slash commands on the Cases page. /case view id:42 and /case list show private history. /untimeout member:@Ari reason:Reviewed and /unban user:123456789012345678 reason:Appeal accepted log the actor and reason. เปิดคำสั่งในหน้าเคส ใช้หมายเลขเดิมในการค้น และระบุเหตุผลเมื่อยกเลิก timeout หรือปลดแบน' },
      { title: 'Monitor raids and destructive changes', body: 'Connect the Member Worker for raid detection, server logs and Anti-nuke. Test with logging before enabling automatic actions. Audit events and channel permissions determine which actions Prism can observe or perform.' },
    ],
    reference: [
      { kind: 'Setup', name: 'Moderate Members', description: 'Needed to time out members. Discord also enforces role hierarchy.' },
      { kind: 'Setup', name: 'View Audit Log', description: 'Needed by the bot to observe Discord audit log entries for Anti-nuke.' },
      { kind: 'Setup', name: 'Protected roles', description: 'Keep exemptions narrow and verify that each action protects the members you intend.' },
    ],
    links: [{ label: 'Open Dashboard', href: '/dashboard' }, { label: 'Member Worker availability', href: '/docs/availability' }],
  },
  {
    slug: 'community-tools',
    title: 'Community tools',
    summary: 'Find the right tool for recurring messages, member roles and common questions.',
    sections: [
      { title: 'Role panels and frequently asked questions', body: 'Use Verification to grant a role after members accept the rules. Use Discord FAQ to publish and update common answers. Use Reaction roles when a member should receive a role for reacting to an existing message.' },
      { title: 'Prepare messages for a Discord thread', body: 'Use Request composer for an order, support or payment request. Set a reference and write the details, then copy the preview into Discord. The form stays in your browser. Your team confirms any payment separately.' },
      { title: 'Temporary voice rooms · ห้องเสียงชั่วคราว', body: 'Set the lobby and category in Chambers. Members join the lobby to create a room. Owners can use /voice hide, /voice show and /voice transfer member:@Ari. /voice claim works from an occupied room only after the owner leaves. ตั้งห้องเสียงหลักและหมวดใน Chambers สมาชิกต้องอยู่ในห้องก่อนขอเป็นเจ้าของ' },
      { title: 'Giveaways and invites · กิฟอะเวย์และคำเชิญ', body: 'Start a giveaway in Dashboard → Giveaways. Staff can use /giveaway end id:42 or /giveaway reroll id:42 with the number from the dashboard. After invite tracking is enabled, /invites and /invite leaderboard use the same 30 days of inferred matches as the dashboard. สร้างกิฟอะเวย์ในแดชบอร์ดและใช้หมายเลขในรายการ ยอดคำเชิญนับเฉพาะรายการที่จับคู่ได้ใน 30 วัน' },
      { title: 'Schedule messages and channel names', body: 'Use Scheduled messages & reminders to send a message once or repeat it. Use Shop status to change a channel name on a weekly schedule. Both features need the Member Worker.' },
    ],
    reference: [
      { kind: 'Commands', name: '/remind', description: 'Set a reminder when the server enables reminders and the Member Worker runs.' },
      { kind: 'Commands', name: '/rank', description: 'View Light when text or voice XP is enabled.' },
      { kind: 'Setup', name: 'Request composer', description: 'Copy an order, support or payment request with a reference. Payment drafts use Thai baht and wait for manual confirmation.' },
    ],
    links: [{ label: 'Open Dashboard', href: '/dashboard' }, { label: 'Read about button roles', href: '/docs/button-roles' }],
  },
  {
    "slug": "availability",
    "title": "Feature availability",
    "summary": "See which tools are available or require additional setup.",
    "sections": [
      {
        "title": "Web features",
        "body": "The Discord-authenticated dashboard, role and channel directories, embed workflow, command guides, original music player and demos are available."
      },
      {
        "title": "Host and provider dependencies",
        "body": "Discord music and live Shard status require a Voice Worker. Live notifications require the relevant platform credentials, scheduler or relay."
      },
      {
        "title": "Roadmap",
        "body": "Join and leave messages, emoji reaction roles, automatic role assignment, invite tracking, and automated tickets and private voice rooms still require bot integration."
      }
    ],
    "links": [
      {
        "label": "Features",
        "href": "/features"
      },
      {
        "label": "Project work log",
        "href": "https://github.com/blurdec/Prism#สถานะงานและงานค้าง"
      }
    ]
  },
  {
    "slug": "support",
    "title": "Support & troubleshooting",
    "summary": "Find help with login, permissions, and unavailable services.",
    "sections": [
      {
        "title": "Check service status",
        "body": "Open Status to see current service checks. Shard monitoring displays an unconfigured state until a Voice Worker begins sending reports."
      },
      {
        "title": "Collect what happened",
        "body": "Write down the command or dashboard section and the time. Leave account tokens and private Discord content out of public reports."
      }
    ],
    "links": [
      {
        "label": "Status",
        "href": "/status"
      },
      {
        "label": "FAQ",
        "href": "/faq"
      },
      {
        "label": "Report an issue",
        "href": "https://github.com/blurdec/Prism/issues"
      }
    ]
  },
  {
    "slug": "changelog",
    "title": "Changelog",
    "summary": "อัปเดตใหญ่ของ Prism เรียงจากใหม่ไปเก่า",
    "sections": [
      {
        "title": "ธันวาคม 2026 · ชุดร้านค้าและห้องเสียง",
        "body": "แผงทิกเก็ตตกแต่งได้ ข้อความขอบคุณคนบูสต์ ปุ่มสุ่มลงห้องเสียง คำสั่งตอบกลับเป็นรูป (เช่น QR ชำระเงิน) หน้าประกาศสำหรับขายของและรีสต็อก แผงควบคุมห้อง Chambers (ตั้งชื่อ จำกัดคน ล็อก ซ่อน เตะ โอนห้อง) หน้าต้อนรับแบบ 3 ขั้นพร้อมตัวเลือกสี บันทึกการเข้าออกห้องเสียง ชื่อเล่นอัตโนมัติ /stats และบอกว่าใครเชิญมา"
      },
      {
        "title": "ธันวาคม 2026 · สเปกตรัม เป้าหมาย และห้องโฟกัส",
        "body": "/spectrum แสดงสไตล์การใช้เซิร์ฟเวอร์ของแต่ละคนเป็นสี เป้าหมายร่วมรายสัปดาห์พร้อมหลอดความคืบหน้าและรางวัล และ /focus จับเวลาโฟกัสในห้องเสียงโดยบอทพูดบอกเวลาพัก"
      },
      {
        "title": "ธันวาคม 2026 · เพลงและ TTS",
        "body": "/help แบบรายการเดียว การ์ด /play ห้องเพลงที่พิมพ์ชื่อเพลงแล้วเล่นได้เลย (สร้างด้วย /setup) ปุ่มวนซ้ำและขอเพลง และ /tts ให้บอทอ่านแชทออกเสียงเป็นภาษาไทย"
      }
    ],
    "links": []
  }
]

export const guideGroups = [
  {
    "title": "Start here",
    "slugs": [
      "getting-started",
      "dashboard",
      "permissions"
    ]
  },
  {
    "title": "Feature guides",
    "slugs": [
      "embeds",
      "button-roles",
      "live-alerts",
      "welcome-goodbye",
      "music",
      "tts",
      "rooms",
      "commands",
      "tickets",
      "moderation",
      "community-tools"
    ]
  },
  {
    "title": "Help & releases",
    "slugs": [
      "availability",
      "support",
      "changelog"
    ]
  }
]

export const guidePath = (slug: string): `/${string}` => slug === 'getting-started' ? '/docs' : `/docs/${slug}`
