import type { PlaybackTrack } from './lavalink.js'

export type Request = { track: PlaybackTrack; requestedBy: string; id: string }
const queueLimit = 20

export class MusicQueue {
  current: Request | null = null
  private readonly queued: Request[] = []

  get waiting(): readonly Request[] {
    return this.queued
  }

  add(request: Request): boolean {
    if (this.queued.length >= queueLimit) return false
    this.queued.push(request)
    return true
  }

  next(): Request | null {
    this.current = this.queued.shift() ?? null
    return this.current
  }
}
