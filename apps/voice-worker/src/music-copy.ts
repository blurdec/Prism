// Music replies in Thai and English. /music and the panel buttons follow the member's Discord language.
export type Locale = 'th' | 'en'

const copy = {
  joinVoice: ['เข้าห้องเสียงปกติก่อนใช้คำสั่งเพลง', 'Join a regular voice channel before using music commands.'],
  otherChannel: ['ใช้คำสั่งเพลงจากห้องเสียงที่ Prism อยู่', 'Use music commands from the voice channel where Prism is connected.'],
  reconnecting: ['เซิร์ฟเวอร์เพลงกำลังเชื่อมต่อใหม่ ลองอีกครั้งในอีกสักครู่', 'The music server is reconnecting. Try again shortly.'],
  notFound: ['ไม่พบเพลงที่เล่นได้ ลองพิมพ์ชื่อเพลงกับชื่อศิลปิน หรือวางลิงก์ YouTube, Spotify, Apple Music, SoundCloud', 'No playable track found. Try the song and artist, or paste a YouTube, Spotify, Apple Music or SoundCloud link.'],
  needPermissions: ['Prism ต้องมีสิทธิ์ View Channel, Connect และ Speak ในห้องเสียงนั้น', 'Prism needs View Channel, Connect, and Speak permissions for that voice channel.'],
  moved: ['คุณย้ายห้องเสียงแล้ว ขอเพลงใหม่จากห้องที่อยู่ตอนนี้', 'You changed voice channels. Request the track again from your current channel.'],
  connectFailed: ['เชื่อมต่อห้องเสียงของ Discord ไม่สำเร็จ ตรวจสิทธิ์บอทแล้วลองใหม่', 'Could not connect to Discord voice. Check the bot permissions and try again.'],
  queueFull: ['คิวเพลงเต็มแล้ว รอให้เพลงเล่นไปสักพักแล้วลองใหม่', 'The music queue is full. Try again after a few tracks play.'],
  nowPlaying: ['กำลังเล่น: {title}', 'Now playing: {title}'],
  added: ['เพิ่มเข้าคิวแล้ว: {title}', 'Added to queue: {title}'],
  nothingPlaying: ['ตอนนี้ไม่มีเพลงเล่นอยู่', 'There is no track playing.'],
  queueView: ['**กำลังเล่น**{paused}\n{title}\n\n**คิวถัดไป**\n{waiting}', '**Now playing**{paused}\n{title}\n\n**Up next**\n{waiting}'],
  pausedTag: [' (หยุดชั่วคราว)', ' (paused)'],
  emptyQueue: ['ไม่มีเพลงในคิว', 'No tracks queued.'],
  noPosition: ['ไม่มีเพลงในคิวลำดับที่ {position}', 'There is no queued track at position {position}.'],
  removeOwn: ['ลบได้เฉพาะเพลงที่คุณขอ ผู้จัดการเซิร์ฟเวอร์ลบได้ทุกเพลง', 'You can remove your own requests. A server manager can remove any request.'],
  removed: ['ลบออกจากคิวแล้ว: {title}', 'Removed from queue: {title}'],
  positionGone: ['ลำดับนั้นไม่มีในคิวแล้ว', 'That queue position is no longer available.'],
  managerOnly: ['เฉพาะผู้จัดการเซิร์ฟเวอร์ที่สลับหรือล้างคิวรวมได้', 'Only a server manager can shuffle or clear the shared queue.'],
  shuffled: ['สลับลำดับ {count} เพลงในคิวแล้ว', 'Shuffled {count} queued tracks.'],
  needTwo: ['เพิ่มอย่างน้อยสองเพลงก่อนสลับลำดับ', 'Add at least two tracks before shuffling.'],
  cleared: ['ล้าง {count} เพลงในคิวแล้ว เพลงปัจจุบันยังเล่นต่อ', 'Cleared {count} queued tracks. The current track will continue playing.'],
  alreadyEmpty: ['คิวว่างอยู่แล้ว', 'The queue is already empty.'],
  controlOnly: ['เฉพาะคนที่ขอเพลงนี้หรือผู้จัดการเซิร์ฟเวอร์ที่ควบคุมการเล่นได้', 'Only the current requester or a server manager can control playback.'],
  noPrevious: ['ไม่มีเพลงก่อนหน้าให้ย้อนกลับ หรือคิวเต็มอยู่', 'There is no previous track available, or the queue is full.'],
  stalePanel: ['สถานะเพลงเปลี่ยนแล้ว ใช้ปุ่มจากแผงล่าสุด', 'Playback changed. Use the updated music panel.'],
  volumeSet: ['ตั้งระดับเสียงเป็น {volume}% แล้ว', 'Volume set to {volume}%.'],
  stopped: ['หยุดเล่นและล้างคิวแล้ว', 'Stopped playback and cleared the queue.'],
  skipped: ['ข้ามแล้ว กำลังเล่น: {title}', 'Skipped. Now playing: {title}'],
  skippedEmpty: ['ข้ามแล้ว คิวว่าง', 'Skipped. The queue is empty.'],
  paused: ['หยุดเล่นชั่วคราวแล้ว', 'Paused playback.'],
  resumed: ['เล่นต่อแล้ว', 'Resumed playback.'],
  notInServer: ['ไม่พบคุณในเซิร์ฟเวอร์นี้ ลองใหม่อีกครั้ง', 'Prism could not find you in this server. Try again.'],
  failed: ['ทำคำสั่งเพลงไม่สำเร็จ', 'Could not complete the music command.'],
  dashboardManager: ['ต้องมีสิทธิ์ Manage Server จึงจะคุมเพลงจากแดชบอร์ดได้', 'You need Manage Server to control music from the dashboard.'],
  playlistMissing: ['ไม่พบ playlist นี้แล้ว', 'That playlist no longer exists.'],
  joined: ['เข้าห้องเสียงแล้ว ใช้ /play ขอเพลงได้เลย (ถ้าไม่มีเพลงภายใน 5 นาที Prism จะออกเอง)', 'Joined your voice channel. Request a song with /play (Prism leaves after 5 minutes without music).'],
  alreadyJoined: ['Prism อยู่ในห้องเสียงนี้แล้ว', 'Prism is already in this voice channel.'],
  playlistQueued: ['เพิ่ม {added} จาก {total} เพลงใน playlist เข้าคิวแล้ว', 'Queued {added} of {total} playlist tracks.'],
} as const satisfies Record<string, readonly [string, string]>

export type CopyKey = keyof typeof copy

export function text(locale: Locale, key: CopyKey, values: Record<string, string | number> = {}) {
  return copy[key][locale === 'th' ? 0 : 1].replace(/\{(\w+)\}/g, (match, name: string) => name in values ? String(values[name]) : match)
}
