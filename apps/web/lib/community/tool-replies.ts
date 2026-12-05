// Thai versions of the Shards (/daily, /pay ...), /voice and /cards replies. The runtime writes English; Thai is the default
// for members whose Discord language is not English. Unknown replies stay in English rather than guessing.
type Rule = readonly [RegExp, (match: RegExpExecArray) => string]

const exact: Record<string, string> = {
  'Bots cannot use this command.': 'บอทใช้คำสั่งนี้ไม่ได้',
  'Discord sent an incomplete command. Try again.': 'Discord ส่งคำสั่งมาไม่ครบ ลองใหม่อีกครั้ง',
  'Shards are turned off in this server.': 'ระบบ Shards ปิดอยู่ในเซิร์ฟเวอร์นี้',
  'Shards games are turned off in this server.': 'เกม Shards ปิดอยู่ในเซิร์ฟเวอร์นี้',
  'Prism could not load your Shards right now.': 'Prism โหลด Shards ของคุณไม่สำเร็จ ลองใหม่อีกครั้ง',
  'Prism could not reach the Shards database. Try again shortly.': 'Prism เชื่อมต่อฐานข้อมูล Shards ไม่สำเร็จ ลองใหม่อีกครั้ง',
  'Prism could not pay you right now.': 'Prism จ่าย Shards ให้คุณไม่ได้ตอนนี้',
  'Choose heads or tails.': 'เลือกหัวหรือก้อย',
  'Guess a number from 1 to 6.': 'ทายเลข 1 ถึง 6',
  'Try again shortly.': 'ลองใหม่อีกครั้งในอีกสักครู่',
  'Choose a Shards command: /balance, /daily or /work.': 'เลือกคำสั่ง Shards: /balance, /daily หรือ /work',
  'Chambers are turned off in this server.': 'ระบบ Chambers ปิดอยู่ในเซิร์ฟเวอร์นี้',
  'Prism could not reach the Chambers database. Try again shortly.': 'Prism เชื่อมต่อฐานข้อมูล Chambers ไม่สำเร็จ ลองใหม่อีกครั้ง',
  'You don’t have a Chamber. Join the lobby voice channel to create one.': 'คุณยังไม่มี Chamber เข้าห้องเสียง lobby เพื่อสร้างห้องของคุณ',
  'Choose a name.': 'ตั้งชื่อห้อง',
  'Prism could not check the rename cooldown. Try again shortly.': 'Prism ตรวจช่วงรอเปลี่ยนชื่อไม่สำเร็จ ลองใหม่อีกครั้ง',
  'You can rename your Chamber once every 10 minutes.': 'เปลี่ยนชื่อ Chamber ได้ 1 ครั้งทุก 10 นาที',
  'Discord did not accept the new name.': 'Discord ไม่ยอมรับชื่อใหม่',
  'Choose a limit from 0 to 99.': 'เลือกจำนวน 0 ถึง 99',
  'Your Chamber has no member limit now.': 'Chamber ของคุณไม่จำกัดจำนวนคนแล้ว',
  'Discord did not accept the limit.': 'Discord ไม่ยอมรับจำนวนคนที่ตั้ง',
  'Prism needs Manage Roles to lock or unlock Chambers.': 'Prism ต้องมีสิทธิ์ Manage Roles เพื่อล็อกหรือปลดล็อก Chamber',
  'Discord did not accept the change.': 'Discord ไม่ยอมรับการเปลี่ยนแปลง',
  'Your Chamber is locked. Nobody new can join.': 'ล็อก Chamber แล้ว คนใหม่เข้าไม่ได้',
  'Your Chamber is open again.': 'เปิด Chamber ให้เข้าได้อีกครั้งแล้ว',
  'Choose a /voice subcommand.': 'เลือกคำสั่งย่อยของ /voice',
  'Choose a member and an amount of at least 1 Shard.': 'เลือกสมาชิกและจำนวนอย่างน้อย 1 Shard',
  'You cannot pay yourself.': 'โอน Shards ให้ตัวเองไม่ได้',
  'Bots cannot hold Shards.': 'บอทรับ Shards ไม่ได้',
  'Prism could not load the leaderboard right now.': 'Prism โหลดอันดับไม่สำเร็จ ลองใหม่อีกครั้ง',
  'Nobody has Shards yet. Start with /daily.': 'ยังไม่มีใครมี Shards เริ่มจาก /daily',
  'Prism could not load your history right now.': 'Prism โหลดประวัติของคุณไม่สำเร็จ ลองใหม่อีกครั้ง',
  'You have no Shards history yet. Start with /daily.': 'ยังไม่มีประวัติ Shards เริ่มจาก /daily',
}

const outcome = (m: RegExpExecArray) => `${m[2] ? `คุณชนะ **${m[2]}**!` : `คุณเสีย ${m[3]}`} ยอดคงเหลือ: ${m[4]}`

const rules: Rule[] = [
  [/^You have \*\*(.+?)\*\*(?: · rank #(\d+) in this server)?\.$/, m => `คุณมี **${m[1]}**${m[2] ? ` · อันดับ #${m[2]} ในเซิร์ฟเวอร์` : ''}`],
  [/^You collected \*\*(.+?)\*\*\. Balance: (.+)\.$/, m => `รับ **${m[1]}** แล้ว ยอดคงเหลือ: ${m[2]}`],
  [/^You already collected today’s Shards\. Come back (<t:\d+:R>)\.$/, m => `วันนี้รับ Shards ไปแล้ว กลับมาใหม่ ${m[1]}`],
  [/^You already collected today’s Shards\. Balance: (.+)\.$/, m => `วันนี้รับ Shards ไปแล้ว ยอดคงเหลือ: ${m[1]}`],
  [/^You’re resting\. You can work again (<t:\d+:R>)\.$/, m => `พักก่อน ทำงานได้อีกครั้ง ${m[1]}`],
  [/^You worked and earned \*\*(.+?)\*\*\. Balance: (.+)\.$/, m => `ทำงานได้ **${m[1]}** ยอดคงเหลือ: ${m[2]}`],
  [/^Bet between 10 and (.+)\.$/, m => `วางเดิมพันได้ตั้งแต่ 10 ถึง ${m[1]}`],
  [/^You need at least (.+?) to place that bet\. Balance: (.+)\.$/, m => `ต้องมีอย่างน้อย ${m[1]} เพื่อวางเดิมพันนี้ ยอดคงเหลือ: ${m[2]}`],
  [/^The coin landed on \*\*(heads|tails)\*\*\. (?:You won \*\*(.+?)\*\*!|You lost (.+?)\.) Balance: (.+)\.$/,
    m => `เหรียญออก **${m[1] === 'heads' ? 'หัว' : 'ก้อย'}** ${outcome(m)}`],
  [/^The die rolled \*\*(\d)\*\*\. (?:You won \*\*(.+?)\*\*!|You lost (.+?)\.) Balance: (.+)\.$/, m => `ลูกเต๋าออก **${m[1]}** ${outcome(m)}`],
  [/^(\[ .+ \]) Three of a kind! (?:You won \*\*(.+?)\*\*!|You lost (.+?)\.) Balance: (.+)\.$/u, m => `${m[1]} ได้สามตัวเหมือนกัน! ${outcome(m)}`],
  [/^(\[ .+ \]) Two of a kind returns your bet\. Balance: (.+)\.$/u, m => `${m[1]} ได้สองตัวเหมือนกัน คืนเงินเดิมพัน ยอดคงเหลือ: ${m[2]}`],
  [/^(\[ .+ \]) (?:You won \*\*(.+?)\*\*!|You lost (.+?)\.) Balance: (.+)\.$/u, m => `${m[1]} ${outcome(m)}`],
  [/^You only have (.+)\.$/, m => `คุณมีแค่ ${m[1]}`],
  [/^You gave \*\*(.+?)\*\* to (<@\d+>)\. Balance: (.+)\.$/, m => `โอน **${m[1]}** ให้ ${m[2]} แล้ว ยอดคงเหลือ: ${m[3]}`],
  [/^\*\*Shards leaderboard\*\*\n/, m => `**อันดับ Shards**\n${m.input.slice(m[0].length)}`],
  [/^\*\*Your Shards history\*\*\n/, m => `**ประวัติ Shards ของคุณ**\n${m.input.slice(m[0].length)}`],
  [/^Renamed your Chamber to \*\*(.+)\*\*\.$/s, m => `เปลี่ยนชื่อ Chamber เป็น **${m[1]}** แล้ว`],
  [/^Your Chamber now fits (\d+) members\.$/, m => `Chamber ของคุณรับได้ ${m[1]} คนแล้ว`],
]

export function toolReply(locale: 'th' | 'en', english: string) {
  if (locale === 'en') return english
  if (english in exact) return exact[english]!
  for (const [pattern, render] of rules) {
    const match = pattern.exec(english)
    if (match) return render(match)
  }
  return english
}
