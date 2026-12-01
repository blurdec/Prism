'use client'

import { Download, FileText, Timer, X } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent } from 'react'

const subject = 'ขอความช่วยเหลือเรื่องบทบาทสมาชิก'
const entries = [
  { title: 'เปิดทิกเก็ต', author: 'คุณมีนา', time: '18:20', message: 'เข้าร่วมเซิร์ฟเวอร์แล้วแต่ยังไม่เห็นห้องสำหรับสมาชิกค่ะ' },
  { title: 'ทีมงานเข้ารับเรื่อง', author: 'คุณภพ', time: '18:23', message: 'ตรวจสิทธิ์ให้เรียบร้อยแล้ว ลองเข้า Discord อีกครั้งได้เลยครับ' },
  { title: 'ปิดทิกเก็ต', author: 'Prism Support', time: '18:30', message: 'สมาชิกยืนยันว่าเข้าห้องได้แล้ว' },
]

function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

const transcript = `<!doctype html>
<html lang="th">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Prism | Transcript #N-024</title>
<style>body{color:#1b2029;background:#f4f7fa;font:16px/1.65 system-ui;margin:0;padding:2rem}main{max-width:42rem;margin:auto}article{background:white;border:1px solid #d5e1e8;border-inline-start:4px solid #187f92;padding:1rem;margin:1rem 0}small{color:#46505f}h1,h2,p{margin:0 0 .5rem}</style>
<main>
  <header><small>ตัวอย่าง Transcript | Discord Components V2</small><h1>ทิกเก็ต #N-024</h1><p>${escapeHtml(subject)}</p></header>
  ${entries.map(({ title, author, time, message }) => `<article><h2>${escapeHtml(title)}</h2><small>${escapeHtml(author)} <time datetime="${escapeHtml(time)}">${escapeHtml(time)}</time></small><p>${escapeHtml(message)}</p></article>`).join('\n  ')}
</main>
</html>`

export function TranscriptDemo() {
  const [link, setLink] = useState<{ url: string; expiresAt: number } | null>(null)
  const [remaining, setRemaining] = useState(0)
  const reader = useRef<HTMLDialogElement>(null)
  const issuer = useRef<HTMLButtonElement>(null)
  const linkUrl = link?.url
  const expiresAt = link?.expiresAt

  useEffect(() => {
    if (!linkUrl || expiresAt === undefined) return
    const interval = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))
      setRemaining(seconds)
      if (seconds === 0) {
        URL.revokeObjectURL(linkUrl)
        window.clearInterval(interval)
      }
    }, 250)
    return () => {
      window.clearInterval(interval)
      URL.revokeObjectURL(linkUrl)
    }
  }, [linkUrl, expiresAt])

  useEffect(() => {
    if (remaining === 0 && reader.current?.open) {
      reader.current.close()
      issuer.current?.focus()
    }
  }, [remaining])

  function issueLink() {
    const url = URL.createObjectURL(new Blob([transcript], { type: 'text/html;charset=utf-8' }))
    setLink({ url, expiresAt: Date.now() + 60_000 })
    setRemaining(60)
  }

  function ensureLinkIsCurrent(event: MouseEvent<HTMLAnchorElement>) {
    if (!link || Date.now() >= link.expiresAt) {
      event.preventDefault()
      if (link) URL.revokeObjectURL(link.url)
      setRemaining(0)
    }
  }

  function openReader() {
    if (link && Date.now() < link.expiresAt) reader.current?.showModal()
  }

  return (
    <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/5 p-4 sm:p-5">
      <h3 className="mb-2 flex items-center gap-2 text-base font-semibold"><FileText size={18} aria-hidden="true" className="text-cyan-200" /> Transcript V2</h3>
      <p className="muted text-sm leading-relaxed">ทดลองดาวน์โหลดประวัติทิกเก็ต #N-024 ที่จัดรูปแบบจาก Discord Components V2 ลิงก์ตัวอย่างหมดอายุใน 60 วินาที</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button ref={issuer} type="button" className="button min-h-11" onClick={issueLink}><Timer size={16} aria-hidden="true" /> {link ? 'สร้างลิงก์ใหม่' : 'สร้างลิงก์ตัวอย่าง'}</button>
        {link && remaining > 0 && (
          <>
            <button type="button" className="button button-primary min-h-11" onClick={openReader} aria-haspopup="dialog"><FileText size={16} aria-hidden="true" /> อ่าน Transcript</button>
            <a href={link.url} download="prism-transcript-N-024.html" onClick={ensureLinkIsCurrent} className="button min-h-11"><Download size={16} aria-hidden="true" /> ดาวน์โหลด HTML</a>
          </>
        )}
      </div>
      {link && remaining > 0 && <p className="muted mt-3 text-sm tabular-nums" role="timer">หมดอายุใน {remaining} วินาที</p>}
      <p role="status" className="mt-2 text-sm text-cyan-100">{link ? remaining > 0 ? 'ลิงก์พร้อมดาวน์โหลด' : 'ลิงก์หมดอายุแล้ว สร้างลิงก์ใหม่เพื่อลองอีกครั้ง' : ''}</p>
      <dialog ref={reader} aria-label="อ่าน Transcript ทิกเก็ต #N-024" className="command-dialog">
        <div className="flex items-center justify-between gap-3 border-b border-white/15 px-4 py-3">
          <h4 className="font-semibold">Transcript #N-024</h4>
          <button type="button" className="button min-h-11" onClick={() => reader.current?.close()} aria-label="ปิดหน้าต่าง Transcript"><X size={18} aria-hidden="true" /></button>
        </div>
        {remaining > 0 && (
          <div className="space-y-4 p-4 sm:p-5">
            <p className="muted text-sm">{subject}</p>
            <ol className="space-y-3">
              {entries.map(entry => (
                <li className="rounded-lg border border-white/12 bg-white/4 p-3" key={entry.title}>
                  <p className="font-semibold">{entry.title}</p>
                  <p className="muted text-xs">{entry.author} <time dateTime={entry.time}>{entry.time}</time></p>
                  <p className="mt-2 text-sm">{entry.message}</p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </dialog>
    </div>
  )
}
