"use client";

import { AudioLines, CirclePlus, ListMusic, Music2, Pause, Play, SkipForward, Volume2, Zap } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { audioFilters, formatTime, playBeat, tracks, type AudioFilter } from "./tracks";
import { credits, transact, useWallet } from "./wallet";

const priorityCost = 50;
const wave = [15, 24, 21, 43, 34, 64, 43, 79, 60, 98, 82, 55, 72, 39, 47, 69, 84, 61, 99, 82, 55, 68, 40, 78, 96, 60, 45, 66, 82, 54, 36, 60, 72, 46, 25, 52, 69, 38, 25, 34, 17, 25, 13, 18];
type QueueItem = { id: string; trackId: string; priority: boolean };

const firstTrack = tracks[0];

const defaultQueue: QueueItem[] = [
  { id: "seed-dream", trackId: "dream", priority: false },
  { id: "seed-afterglow", trackId: "afterglow", priority: false },
  { id: "seed-violet", trackId: "violet", priority: false },
];

const cuePoints = [
  { label: "เริ่มเพลง", percent: 0 },
  { label: "ท่อนหลัก", percent: 28 },
  { label: "ช่วงพัก", percent: 58 },
  { label: "ท่อนจบ", percent: 84 },
];

export function MusicPlayer() {
  const { balance } = useWallet();
  const [current, setCurrent] = useState(firstTrack);
  const [queue, setQueue] = useState(defaultQueue);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [volume, setVolume] = useState(65);
  const [filter, setFilter] = useState<AudioFilter>("ปกติ");
  const [selected, setSelected] = useState(firstTrack.id);
  const [message, setMessage] = useState("");
  const [anchor, setAnchor] = useState(0);
  const [turn, setTurn] = useState(0);
  const context = useRef<AudioContext | null>(null);
  const sessionId = useRef<string | null>(null);
  const selectId = useId();
  const advance = useEffectEvent(skip);
  const beatPosition = useEffectEvent(() => position);

  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const tick = () => {
      const seconds = Math.min(current.seconds, anchor + Math.floor((performance.now() - start) / 1000));
      setPosition(seconds);
      if (seconds >= current.seconds) advance();
    };
    const interval = setInterval(tick, 200);
    return () => clearInterval(interval);
  }, [playing, current.seconds, anchor, turn]);

  useEffect(() => {
    const audio = context.current;
    if (!playing || !audio) return;
    let step = Math.floor(beatPosition() * current.bpm / 60);
    const beat = () => playBeat(audio, current, step++, volume / 100, filter);
    beat();
    const interval = setInterval(beat, 60_000 / (current.bpm * (filter === "Nightcore" ? 1.22 : 1)));
    return () => clearInterval(interval);
  }, [playing, current, filter, volume, turn]);

  useEffect(() => () => {
    if (context.current) void context.current.close().catch(() => {});
    context.current = null;
  }, []);

  function togglePlayback() {
    if (playing) {
      setPlaying(false);
      return;
    }

    try {
      context.current ??= new AudioContext();
      void context.current.resume().catch(() => setMessage("เบราว์เซอร์ยังไม่อนุญาตให้เล่นเสียง"));
    } catch {
      setMessage("เบราว์เซอร์นี้ไม่รองรับเสียงตัวอย่าง");
    }

    seek(position >= current.seconds ? 0 : position);
    setPlaying(true);
  }

  function seek(seconds: number) {
    setPosition(seconds);
    setAnchor(seconds);
    setTurn((previous) => previous + 1);
  }

  function skip() {
    const [next, ...rest] = queue;
    if (!next) {
      setPlaying(false);
      setPosition(current.seconds);
      setMessage("ไม่มีเพลงในคิว");
      return;
    }
    setCurrent(tracks.find((track) => track.id === next.trackId) ?? firstTrack);
    seek(0);
    setQueue(rest);
    setMessage("");
  }

  function moveUp(item: QueueItem) {
    sessionId.current ??= crypto.randomUUID();
    const { entry, replay } = transact(`priority-${sessionId.current}-${item.id}`, "แซงคิวเพลง", priorityCost, () => ({ payout: 0, result: "ย้ายเพลงไปหน้าคิว" }));
    if (!entry) {
      setMessage("เครดิตไม่พอสำหรับแซงคิวเพลง");
      return;
    }
    setQueue((list) => [{ ...item, priority: true }, ...list.filter((queued) => queued.id !== item.id)]);
    setMessage(replay ? "เพลงนี้ได้สิทธิ์แซงคิวแล้ว" : "ย้ายเพลงไปหน้าคิวแล้ว");
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[1.45fr_1fr]">
      <section className="panel min-w-0 p-5 sm:p-7" aria-label="เครื่องเล่นเพลง">
        <div className="flex items-center justify-between gap-3">
          <span className="eyebrow flex items-center gap-2"><AudioLines size={15} aria-hidden /> เครื่องเล่นเพลง</span>
          <span className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">{playing ? "กำลังเล่น" : "พักการเล่น"}</span>
        </div>
        <div className="mt-6 flex items-center gap-4">
          <div className={`grid size-16 shrink-0 place-items-center rounded-xl border border-white/10 bg-gradient-to-br ${current.color} text-cyan-100 sm:size-20`}><Music2 size={28} aria-hidden /></div>
          <div className="min-w-0">
            <h2 className="text-xl font-semibold sm:text-2xl">{current.name}</h2>
            <p className="muted mt-1 font-mono text-xs tracking-wide">{current.artist}</p>
          </div>
        </div>
        <div className="mt-6">
          <div aria-hidden className="flex h-14 items-center gap-1 overflow-hidden sm:gap-1.5">
            {wave.map((height, index) => <span key={index} className={`w-full min-w-0 rounded-full ${index / wave.length < position / current.seconds ? "bg-cyan-400" : "bg-cyan-400/25"}`} style={{ height: `${height}%` }} />)}
          </div>
          <input aria-label="ตำแหน่งเพลง" type="range" min={0} max={current.seconds} value={Math.floor(position)} onChange={(event) => seek(Number(event.target.value))} className="mt-2 w-full accent-cyan-400" />
          <div className="muted flex justify-between font-mono text-xs"><span>{formatTime(position)}</span><span>{formatTime(current.seconds)}</span></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="จุดเล่นเพลง">
          {cuePoints.map((cue) => <button type="button" key={cue.percent} onClick={() => seek(Math.floor(current.seconds * cue.percent / 100))} className="rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-indigo-200 hover:border-cyan-400/50">{cue.label}</button>)}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button className="button button-primary" type="button" onClick={togglePlayback}>{playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{playing ? "หยุดชั่วคราว" : "เล่นเพลง"}</button>
          <button className="button" type="button" onClick={skip}><SkipForward size={16} aria-hidden /> ข้ามเพลง</button>
          <label className="muted flex min-h-10 items-center gap-2 sm:ml-auto"><Volume2 size={17} aria-hidden /><span className="sr-only">ระดับเสียง</span><input type="range" min={0} max={100} value={volume} onChange={(event) => setVolume(Number(event.target.value))} className="w-20 accent-cyan-400" /></label>
        </div>
        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="muted mb-2 text-xs font-semibold">ฟิลเตอร์เสียง</p>
          <div className="flex flex-wrap gap-2">
            {audioFilters.map((option) => <button type="button" aria-pressed={filter === option} key={option} onClick={() => setFilter(option)} className={`rounded-md border px-2.5 py-1.5 text-xs ${filter === option ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100" : "border-white/10 text-indigo-200 hover:border-cyan-400/50"}`}>{option}</button>)}
          </div>
        </div>
      </section>
      <section className="panel flex min-w-0 flex-col p-5 sm:p-7" aria-label="คิวเพลง">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold"><ListMusic size={18} className="text-cyan-300" aria-hidden /> คิวเพลง</h2>
          <span className="whitespace-nowrap rounded-full bg-indigo-400/10 px-3 py-1 text-xs text-indigo-200">{credits(balance)} เครดิต</span>
        </div>
        <p className="muted mt-2 text-xs">ใช้ {priorityCost} เครดิตเพื่อย้ายเพลงขึ้นหน้าคิว</p>
        <ol className="mt-5 space-y-2">
          {queue.map((item, index) => {
            const track = tracks.find((option) => option.id === item.trackId)!;
            return (
              <li key={item.id} className="flex min-w-0 items-center gap-3 rounded-lg border border-white/10 bg-white/[0.025] p-2.5">
                <span className="muted w-4 shrink-0 text-center font-mono text-xs">{index + 1}</span>
                <div className="min-w-0 grow">
                  <p className="truncate text-sm font-medium" title={track.name}>{track.name}</p>
                  <p className="muted text-xs">{item.priority ? "คิวพิเศษ" : formatTime(track.seconds)}</p>
                </div>
                <button type="button" disabled={item.priority} onClick={() => moveUp(item)} title={item.priority ? "ใช้สิทธิ์แล้ว" : `แซงคิวด้วย ${priorityCost} เครดิต`} aria-label={`แซงคิว ${track.name}`} className="grid size-9 shrink-0 place-items-center rounded-md border border-white/10 text-cyan-300 hover:border-cyan-400/50 disabled:opacity-35"><Zap size={16} aria-hidden /></button>
              </li>
            );
          })}
        </ol>
        {queue.length === 0 && <p className="muted mt-3 text-sm">เพิ่มเพลงเพื่อเริ่มคิวใหม่</p>}
        <div className="mt-auto pt-5">
          <label className="muted mb-2 block text-xs font-semibold" htmlFor={selectId}>เลือกเพลงตัวอย่าง</label>
          <div className="flex items-center gap-2">
            <select id={selectId} className="field min-w-0 flex-1" value={selected} onChange={(event) => setSelected(event.target.value)}>{tracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}</select>
            <button className="button shrink-0" type="button" aria-label="เพิ่มเพลงเข้าคิว" onClick={() => {
              setQueue((list) => [...list, { id: crypto.randomUUID(), trackId: selected, priority: false }]);
              setMessage("เพิ่มเพลงเข้าคิวแล้ว");
            }}><CirclePlus size={17} aria-hidden /></button>
          </div>
          <p className="mt-2 min-h-5 text-xs text-cyan-200" role="status">{message}</p>
        </div>
      </section>
    </div>
  );
}
