'use client'

import Image from 'next/image'
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { formatTime } from '@/components/product/tracks'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'

// Official music videos, all checked to allow embedding.
const queue = [
  { id: 'WMweEpGlu_U', title: 'Butter', artist: 'BTS' },
  { id: 'ioNng23DkIM', title: 'How You Like That', artist: 'BLACKPINK' },
  { id: 'phuiiNCxRMg', title: 'Supernova', artist: 'aespa' },
  { id: 'ArmDp-zijuc', title: 'Super Shy', artist: 'NewJeans' },
  { id: 'Y8JFxS1HlDo', title: 'LOVE DIVE', artist: 'IVE' },
] as const

const cover = (id: string, size: 'mqdefault' | 'maxresdefault') => `https://i.ytimg.com/vi/${id}/${size}.jpg`

type YTPlayer = {
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  loadVideoById(id: string): void
  cueVideoById(id: string): void
  getCurrentTime(): number
  getDuration(): number
  destroy(): void
}
type YTNamespace = { Player: new (element: HTMLElement, options: object) => YTPlayer }
declare global { interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void } }

let apiLoading: Promise<YTNamespace> | undefined
function loadYouTubeApi() {
  apiLoading ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT)
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!)
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => { apiLoading = undefined; reject(new Error('YouTube API unavailable')) }
    document.head.append(script)
  })
  return apiLoading
}

export function HomeMusicPlayer() {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const mount = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const [index, setIndex] = useState(0)
  const [started, setStarted] = useState(false)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState<'video' | 'network' | null>(null)
  const indexRef = useRef(index)
  indexRef.current = index
  const track = queue[index] ?? queue[0]

  useEffect(() => () => player.current?.destroy(), [])

  useEffect(() => {
    if (!playing) return
    const tick = setInterval(() => {
      const current = player.current
      if (!current) return
      setPosition(current.getCurrentTime())
      setDuration(current.getDuration())
    }, 250)
    return () => clearInterval(tick)
  }, [playing])

  async function start(next: number) {
    setStarted(true)
    setError(null)
    try {
      const YT = await loadYouTubeApi()
      if (!mount.current || player.current) return
      player.current = new YT.Player(mount.current, {
        host: 'https://www.youtube-nocookie.com',
        videoId: queue[next]?.id,
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, controls: 0, disablekb: 1, iv_load_policy: 3 },
        events: {
          onReady: () => {
            setReady(true)
            // A different track picked while the player loaded wins.
            const wanted = queue[indexRef.current]
            if (wanted && wanted.id !== queue[next]?.id) player.current?.loadVideoById(wanted.id)
          },
          onStateChange: ({ data }: { data: number }) => {
            setPlaying(data === 1)
            if (data === 1) setDuration(player.current?.getDuration() ?? 0)
            // 0 = ended: continue with the next track, stop after the last one.
            if (data === 0 && indexRef.current < queue.length - 1) select(indexRef.current + 1, true)
          },
          onError: () => { setPlaying(false); setError('video') },
        },
      })
    } catch {
      setStarted(false)
      setError('network')
    }
  }

  function select(next: number, play: boolean) {
    const nextTrack = queue[next]
    if (!nextTrack) return
    setIndex(next)
    setPosition(0)
    setDuration(0)
    setError(null)
    if (!player.current) return play && !started ? void start(next) : undefined
    if (play) player.current.loadVideoById(nextTrack.id)
    else player.current.cueVideoById(nextTrack.id)
  }

  function togglePlayback() {
    if (!player.current) return void start(index)
    if (playing) player.current.pauseVideo()
    else player.current.playVideo()
  }

  return <div className="sound-lab" role="group" aria-label={t('เครื่องเล่นเพลง Prism Sound Lab', 'Prism Sound Lab music player')}>
    <div className="sound-backdrop" aria-hidden><Image unoptimized key={track.id} src={cover(track.id, 'mqdefault')} alt="" fill sizes="1px" /></div>
    <section className="sound-deck" aria-labelledby="sound-deck-heading">
      <div className="sound-screen">
        {/* The YouTube player replaces this element on first play and stays visible, as YouTube's terms require. */}
        <div ref={mount} />
        {/* The cover stays on top until the player is ready, then fades out. */}
        {!ready && <button type="button" className="sound-poster" data-loading={started || undefined} disabled={started} onClick={() => void start(index)} aria-label={t(`เล่น ${track.title} โดย ${track.artist}`, `Play ${track.title} by ${track.artist}`)}>
          <Image unoptimized src={cover(track.id, 'maxresdefault')} alt="" fill sizes="(max-width: 670px) 100vw, 60vw" />
          <span className="sound-poster-play" aria-hidden><Play size={26} fill="currentColor" /></span>
        </button>}
      </div>
      <div className="sound-deck-main">
        <div className="sound-now">
          <p className="sound-artist">{track.artist}</p>
          <h3 id="sound-deck-heading">{track.title}</h3>
        </div>
        <div className="sound-controls">
          <button type="button" aria-label={t('เพลงก่อนหน้า', 'Previous track')} disabled={index === 0} onClick={() => select(index - 1, playing)}><SkipBack size={18} strokeWidth={2} absoluteStrokeWidth aria-hidden /></button>
          <button type="button" className="sound-play" aria-label={playing ? t('พักเพลง', 'Pause') : t('เล่นเพลง', 'Play')} onClick={togglePlayback}>
            {playing ? <Pause size={20} fill="currentColor" aria-hidden /> : <Play size={20} fill="currentColor" aria-hidden />}
          </button>
          <button type="button" aria-label={t('เพลงถัดไป', 'Next track')} disabled={index === queue.length - 1} onClick={() => select(index + 1, playing)}><SkipForward size={18} strokeWidth={2} absoluteStrokeWidth aria-hidden /></button>
        </div>
      </div>
      <div className="sound-seek">
        <input type="range" aria-label={t('ตำแหน่งการเล่นเพลง', 'Playback position')} min={0} max={duration || 1} step={0.1} value={position}
          disabled={!duration} style={{ '--progress': `${duration ? (position / duration) * 100 : 0}%` } as CSSProperties}
          onChange={event => {
            const seconds = Number(event.target.value)
            setPosition(seconds)
            player.current?.seekTo(seconds, true)
          }} />
        <div><span>{formatTime(position)}</span><span>{duration ? formatTime(duration) : '–:––'}</span></div>
      </div>
      {error && <p role="alert" className="sound-error">{error === 'video'
        ? t('เล่นวิดีโอนี้ไม่ได้ ลองเลือกเพลงอื่น', 'This video can’t be played here. Try another track.')
        : t('โหลด YouTube ไม่สำเร็จ ตรวจการเชื่อมต่อแล้วกดเล่นอีกครั้ง', 'YouTube couldn’t load. Check your connection and press Play again.')}</p>}
    </section>
    <section className="sound-queue" aria-labelledby="sound-queue-heading">
      <h3 id="sound-queue-heading" className="sound-queue-title">{t('คิวเพลง', 'Queue')}</h3>
      <ul>
        {queue.map((item, next) => (
          <li key={item.id}>
            <button type="button" aria-pressed={index === next} onClick={() => select(next, true)}>
              <span className="sound-thumb"><Image unoptimized src={cover(item.id, 'mqdefault')} alt="" width={320} height={180} loading="lazy" /></span>
              <span className="sound-track-text"><strong>{item.title}</strong><span>{item.artist}</span></span>
              {index === next && playing && <span className="sound-eq" aria-label={t('กำลังเล่น', 'Now playing')}><i /><i /><i /></span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  </div>
}
