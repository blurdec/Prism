'use client'

import { AudioLines, ListMusic, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useRef, useState } from 'react'
import { formatTime } from '@/components/demo/tracks'

const queue = [
  { id: 'after-hours', title: 'After Hours', tone: 'orchid', length: 20 },
  { id: 'glass-orbit', title: 'Glass Orbit', tone: 'lagoon', length: 17 },
  { id: 'soft-focus', title: 'Soft Focus', tone: 'amber', length: 24 },
] as const

export function HomeMusicPlayer() {
  const audio = useRef<HTMLAudioElement>(null)
  const playRequest = useRef(0)
  const [index, setIndex] = useState(0)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const track = queue[index] ?? queue[0]

  function play(player: HTMLAudioElement) {
    const request = ++playRequest.current
    setError('')
    void player.play().catch(() => {
      if (request === playRequest.current) setError('Playback couldn’t start. Press Play to try again.')
    })
  }

  function select(next: number, start: boolean) {
    const player = audio.current
    const nextTrack = queue[next]
    if (!player || !nextTrack) return
    if (next !== index) {
      ++playRequest.current
      player.pause()
      player.src = `/audio/${nextTrack.id}.wav`
      setIndex(next)
      setPosition(0)
      setDuration(0)
      setError('')
    }
    if (start) play(player)
  }

  function togglePlayback() {
    const player = audio.current
    if (!player) return
    if (player.paused) play(player)
    else {
      ++playRequest.current
      player.pause()
    }
  }

  return <div className="sound-lab" aria-label="Prism Sound Lab music player">
    <section className="sound-queue" aria-labelledby="sound-queue-heading">
      <h3 id="sound-queue-heading"><ListMusic size={19} aria-hidden /> Track queue</h3>
      <ul>
        {queue.map((item, next) => (
          <li key={item.id}>
            <button type="button" aria-pressed={index === next} onClick={() => select(next, true)}>
              <span aria-hidden className="sound-art" data-tone={item.tone}><AudioLines size={17} /></span>
              <span><strong>{item.title}</strong><small>Prism Sound Lab</small></span>
              <span className="sound-track-time">{formatTime(item.length)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
    <section className="sound-deck" data-tone={track.tone} aria-labelledby="sound-deck-heading">
      <div className="sound-deck-art sound-art" data-tone={track.tone} aria-hidden><AudioLines size={46} strokeWidth={1.25} /></div>
      <div className="sound-deck-main">
        <p className="sound-deck-label">{playing ? 'Now playing' : 'Selected track'}</p>
        <h3 id="sound-deck-heading">{track.title}</h3>
        <div className="sound-seek">
          <input type="range" aria-label="Playback position" min={0} max={duration || track.length} step={0.1} value={position}
            disabled={!duration} onChange={event => {
              const player = audio.current
              if (player) player.currentTime = Number(event.target.value)
            }} />
          <div><span>{formatTime(position)}</span><span>{formatTime(duration || track.length)}</span></div>
        </div>
        <div className="sound-controls">
          <button type="button" aria-label="Previous track" disabled={index === 0} onClick={() => select(index - 1, playing)}><SkipBack size={19} aria-hidden /></button>
          <button type="button" className="sound-play" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlayback}>
            {playing ? <Pause size={21} aria-hidden /> : <Play size={21} aria-hidden />}
          </button>
          <button type="button" aria-label="Next track" disabled={index === queue.length - 1} onClick={() => select(index + 1, playing)}><SkipForward size={19} aria-hidden /></button>
        </div>
        {error && <p role="alert" className="sound-error">{error}</p>}
      </div>
      <audio ref={audio} src={`/audio/${queue[0].id}.wav`} preload="none"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onLoadedMetadata={event => setDuration(event.currentTarget.duration)}
        onTimeUpdate={event => setPosition(event.currentTarget.currentTime)}
        onError={() => { setPlaying(false); setError('This track could not be loaded.') }}
        onEnded={() => { setPlaying(false); if (index < queue.length - 1) select(index + 1, true) }} />
    </section>
  </div>
}
