import { AudioLines, Check, Hash, Headphones, LockKeyhole, Plus, Ticket, Volume2 } from 'lucide-react'

export function MusicPreview() {
  return (
    <figure className="home-feature-preview" aria-label="ตัวอย่างคิวเพลงและฟิลเตอร์เสียง">
      <div className="home-preview-header"><AudioLines size={17} aria-hidden />ซาวด์แล็บ</div>
      <div className="home-preview-body">
        <div className="flex items-center gap-3">
          <span className="feature-icon"><Headphones size={19} aria-hidden /></span>
          <div><p className="font-semibold">Afterglow</p><p className="muted text-xs">กำลังเล่น · ถัดไป 2 เพลง</p></div>
        </div>
        <div className="art-timer"><span>1:24</span><div aria-hidden><i /></div><span>3:18</span></div>
        <ul className="mt-4 flex flex-wrap gap-2 text-xs">
          {['Bassboost', 'Nightcore', '8D'].map((filter) => <li key={filter} className="rounded-md border border-indigo-300/25 bg-indigo-300/10 px-2 py-1 text-indigo-100">{filter}</li>)}
        </ul>
      </div>
    </figure>
  )
}

export function RoomPreview() {
  return (
    <figure className="home-feature-preview" aria-label="ตัวอย่างห้องที่จะใช้ต่อและสร้างเพิ่ม">
      <div className="home-preview-header"><Hash size={17} aria-hidden />ธีมชุมชนภาษาไทย</div>
      <ul className="home-preview-body grid gap-3 text-sm">
        <li className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2"><Hash size={16} aria-hidden />พูดคุยทั่วไป</span>
          <span className="inline-flex items-center gap-1.5 text-cyan-200"><Check size={15} aria-hidden />ใช้ห้องเดิม</span>
        </li>
        <li className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <span className="inline-flex items-center gap-2"><Volume2 size={16} aria-hidden />ห้องฟังเพลง</span>
          <span className="inline-flex items-center gap-1.5 text-indigo-200"><Plus size={15} aria-hidden />สร้างเพิ่ม</span>
        </li>
      </ul>
    </figure>
  )
}

export function TicketPreview() {
  return (
    <figure className="home-feature-preview" aria-label="ตัวอย่างทิกเก็ตสำหรับทีมซัพพอร์ต">
      <div className="home-preview-header"><Ticket size={17} aria-hidden />ทิกเก็ตซัพพอร์ต</div>
      <div className="home-preview-body">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-2 font-mono text-sm"><LockKeyhole size={16} className="text-indigo-200" aria-hidden />ticket-0042</p>
          <span className="rounded-md border border-indigo-300/25 bg-indigo-300/10 px-2 py-1 text-xs text-indigo-100">รอทีมดูแล</span>
        </div>
        <p className="muted mt-3 border-t border-white/10 pt-3 text-sm">เฉพาะผู้เปิดทิกเก็ตและทีมดูแลที่ได้รับสิทธิ์</p>
      </div>
    </figure>
  )
}
