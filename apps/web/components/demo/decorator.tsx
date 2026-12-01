"use client";

import { Check, Clock3, Folder, Hash, LockKeyhole, Plus, Radio, RefreshCw, Volume2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { formatTime } from "./tracks";

type Language = "th" | "en";
type Room = { key: string; name: string; type: "group" | "text" | "voice"; parent?: string; restricted?: boolean };
type Theme = { name: string; rooms: Room[] };
type Diff = Room & { status: "matched" | "create" | "blocked" };
type Rename = { name: string; nextAt: number; queued: string | null };

const themes: Record<Language, [Theme, ...Theme[]]> = {
  th: [
    { name: "ชุมชนเกม", rooms: [
      { key: "lobby", name: "ชุมชน", type: "group" },
      { key: "general", name: "พูดคุย", type: "text", parent: "lobby" },
      { key: "announcements", name: "ประกาศ", type: "text", parent: "lobby" },
      { key: "staff", name: "ทีมดูแล", type: "text", parent: "lobby", restricted: true },
      { key: "gaming", name: "โซนเกม", type: "group" },
      { key: "party", name: "หาปาร์ตี้", type: "text", parent: "gaming" },
      { key: "voice", name: "ห้องเสียง", type: "voice", parent: "gaming" },
    ] },
    { name: "เรียนและพักผ่อน", rooms: [
      { key: "lobby", name: "ชุมชน", type: "group" },
      { key: "general", name: "พูดคุย", type: "text", parent: "lobby" },
      { key: "staff", name: "ทีมดูแล", type: "text", parent: "lobby", restricted: true },
      { key: "study", name: "ห้องเรียน", type: "group" },
      { key: "resources", name: "แบ่งปันความรู้", type: "text", parent: "study" },
      { key: "focus", name: "โหมดโฟกัส", type: "voice", parent: "study" },
    ] },
  ],
  en: [
    { name: "Gaming Community", rooms: [
      { key: "lobby", name: "community", type: "group" },
      { key: "general", name: "general", type: "text", parent: "lobby" },
      { key: "announcements", name: "announcements", type: "text", parent: "lobby" },
      { key: "staff", name: "staff", type: "text", parent: "lobby", restricted: true },
      { key: "gaming", name: "gaming-zone", type: "group" },
      { key: "party", name: "looking-for-party", type: "text", parent: "gaming" },
      { key: "voice", name: "voice-lobby", type: "voice", parent: "gaming" },
    ] },
    { name: "Study & Chill", rooms: [
      { key: "lobby", name: "community", type: "group" },
      { key: "general", name: "general", type: "text", parent: "lobby" },
      { key: "staff", name: "staff", type: "text", parent: "lobby", restricted: true },
      { key: "study", name: "study-space", type: "group" },
      { key: "resources", name: "resources", type: "text", parent: "study" },
      { key: "focus", name: "focus-room", type: "voice", parent: "study" },
    ] },
  ],
};

const roomIcons = { group: Folder, text: Hash, voice: Volume2 };
const statusLabels = { matched: "ใช้ห้องเดิม", create: "สร้างเพิ่ม", blocked: "สิทธิ์ไม่พอ" };
const statusIcons = { matched: Check, create: Plus, blocked: LockKeyhole };
const statusColors = { matched: "text-emerald-300", create: "text-amber-200", blocked: "text-rose-300" };
const cooldownMs = 10 * 60_000;

export function Decorator() {
  const [language, setLanguage] = useState<Language>("th");
  const [themeIndex, setThemeIndex] = useState(0);
  const [allowed, setAllowed] = useState(false);
  const [rooms, setRooms] = useState(() => ({
    th: new Map(themes.th[0].rooms.slice(0, 2).map((room) => [room.key, room.name])),
    en: new Map(themes.en[0].rooms.slice(0, 2).map((room) => [room.key, room.name])),
  }));
  const [message, setMessage] = useState("");
  const [renameMessage, setRenameMessage] = useState("");
  const [rename, setRename] = useState<Rename>({ name: "สมาชิก-128", nextAt: 0, queued: null });
  const [renameTarget, setRenameTarget] = useState("สมาชิก-129");
  const [clock, setClock] = useState(0);
  const id = useId();

  const theme = themes[language][themeIndex] ?? themes[language][0];
  const diff: Diff[] = theme.rooms.map((room) => ({
    ...room,
    status: rooms[language].has(room.key) ? "matched" : room.restricted && !allowed ? "blocked" : "create",
  }));
  const willCreate = diff.filter((room) => room.status === "create");
  const remaining = Math.max(0, Math.ceil((rename.nextAt - clock) / 1000));

  useEffect(() => {
    if (!rename.nextAt) return;
    const tick = () => {
      const time = Date.now();
      setClock(time);
      if (time < rename.nextAt) return;
      if (rename.queued) {
        setRename({ name: rename.queued, nextAt: time + cooldownMs, queued: null });
        setRenameMessage(`เปลี่ยนชื่อเป็น ${rename.queued} แล้ว`);
      } else {
        setRename({ ...rename, nextAt: 0 });
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [rename]);

  function apply(limit: number) {
    const batch = willCreate.slice(0, limit);
    if (!batch.length) {
      setMessage("ไม่มีห้องใหม่ที่สร้างได้ในรอบนี้");
      return;
    }

    setRooms((previous) => ({ ...previous, [language]: new Map([...previous[language], ...batch.map((room) => [room.key, room.name] as const)]) }));
    setMessage(batch.length < willCreate.length ? `สร้างแล้ว ${batch.length} รายการ หยุดงานแล้ว กดรันซ้ำเพื่อทำต่อได้` : `สร้างแล้ว ${batch.length} รายการ กดรันซ้ำเพื่อเช็กได้`);
  }

  function requestRename(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = renameTarget.trim().replace(/\s+/g, "-");
    if (!target) return;

    const time = Date.now();
    setClock(time);
    if (target === rename.name) {
      setRename({ ...rename, queued: null });
      setRenameMessage("ห้องใช้ชื่อนี้อยู่แล้ว");
    } else if (time < rename.nextAt) {
      setRename({ ...rename, queued: target });
      setRenameMessage(`เข้าคิวชื่อ ${target} ระบบจะเปลี่ยนให้เมื่อครบเวลาพัก`);
    } else {
      setRename({ name: target, nextAt: time + cooldownMs, queued: null });
      setRenameMessage(`เปลี่ยนชื่อเป็น ${target} แล้ว`);
    }
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[1.45fr_1fr]">
      <section className="panel min-w-0 p-5 sm:p-7" aria-label="พรีวิวโครงสร้างห้อง">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 flex-1">
            <label className="eyebrow mb-2 block" htmlFor={`${id}-theme`}>เลือกธีมเซิร์ฟเวอร์</label>
            <select id={`${id}-theme`} className="field w-full sm:max-w-64" value={themeIndex} onChange={(event) => {
              setThemeIndex(Number(event.target.value));
              setMessage("");
            }}>{themes[language].map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}</select>
          </div>
          <div className="flex gap-1 rounded-lg border border-white/10 p-1" role="group" aria-label="ภาษาเทมเพลต">
            {(["th", "en"] as const).map((option) => <button type="button" key={option} aria-pressed={option === language} onClick={() => {
              setLanguage(option);
              setMessage("");
            }} className={`min-h-9 rounded-md px-3 font-mono text-xs font-semibold ${option === language ? "bg-cyan-400/20 text-cyan-100" : "text-indigo-200 hover:bg-white/5"}`}>{option.toUpperCase()}</button>)}
          </div>
        </div>
        <ul className="mt-5 space-y-1 rounded-xl border border-white/10 bg-black/10 p-2 sm:p-3">
          {diff.map((room) => {
            const Icon = roomIcons[room.type];
            const Status = statusIcons[room.status];
            return (
              <li className={`flex items-center gap-2 rounded-md px-2 py-2 text-sm ${room.parent ? "ml-3 sm:ml-6" : "bg-white/5 font-semibold"}`} key={room.key}>
                <Icon size={15} className="shrink-0 text-indigo-300" aria-hidden /><span className="min-w-0 flex-1 break-all">{room.name}</span>
                <span className={`flex shrink-0 items-center gap-1 text-xs ${statusColors[room.status]}`}><Status size={13} aria-hidden /> {statusLabels[room.status]}</span>
              </li>
            );
          })}
        </ul>
        <label className="muted mt-4 flex w-fit min-h-8 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={allowed} onChange={(event) => { setAllowed(event.target.checked); setMessage(""); }} className="size-4 accent-cyan-400" /> ให้สิทธิ์จัดการห้องทีมดูแล</label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="button button-primary" type="button" onClick={() => apply(Infinity)}><RefreshCw size={16} aria-hidden /> {willCreate.length ? "สร้างห้อง / ทำต่อ" : "ตรวจซ้ำ"}</button>
          <button className="button" type="button" disabled={willCreate.length < 2} onClick={() => apply(1)}>จำลองหยุดกลางคัน</button>
        </div>
        <p className="mt-3 min-h-5 text-sm text-cyan-200" role="status">{message}</p>
      </section>
      <section className="panel min-w-0 self-start p-5 sm:p-7">
        <h2 className="flex items-center gap-2 font-semibold"><Radio size={18} className="text-cyan-300" aria-hidden /> เปลี่ยนชื่อห้องสถิติ</h2>
        <p className="muted mt-2 text-sm">เปลี่ยนชื่อได้ทุก 10 นาที ระบบจะเก็บคำขอล่าสุดไว้จนกว่าจะถึงเวลา</p>
        <div className="my-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 p-3">
          <span className="flex min-w-0 items-center gap-2 text-sm"><Volume2 size={16} className="shrink-0 text-indigo-300" aria-hidden /><span className="break-all">{rename.name}</span></span>
          <span className="flex items-center gap-1.5 font-mono text-xs text-cyan-200" aria-label={remaining ? `เหลือเวลา ${formatTime(remaining)}` : "พร้อมเปลี่ยนชื่อ"}><Clock3 size={14} aria-hidden /> {remaining ? formatTime(remaining) : "พร้อมใช้งาน"}</span>
        </div>
        <form onSubmit={requestRename}>
          <label className="muted mb-2 block text-xs font-semibold" htmlFor={`${id}-rename`}>ชื่อห้องใหม่</label>
          <input id={`${id}-rename`} className="field mb-3 w-full" maxLength={100} value={renameTarget} onChange={(event) => setRenameTarget(event.target.value)} required />
          <button className="button" type="submit">{remaining ? "บันทึกชื่อไว้ในคิว" : "เปลี่ยนชื่อห้อง"}</button>
        </form>
        <p className="mt-3 min-h-5 break-words text-sm text-cyan-200" role="status">{renameMessage}</p>
      </section>
    </div>
  );
}
