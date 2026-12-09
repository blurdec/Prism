import { randomUUID } from 'node:crypto'
import type { PlaybackTrack } from './lavalink.js'

export type Request = { track: PlaybackTrack; requestedBy: string; id: string }
export type LoopMode = 'off' | 'track' | 'queue'
const queueLimit = 20
const loopOrder: LoopMode[] = ['off', 'track', 'queue']

export class MusicQueue {
  current: Request | null = null
  loop: LoopMode = 'off'
  private readonly queued: Request[] = []
  private readonly history: Request[] = []

  get canGoBack() {
    return !!this.current && this.history.length > 0 && this.queued.length < queueLimit
  }

  previous(): Request | null {
    if (!this.current || !this.canGoBack) return null
    const prior = this.history.pop()
    if (!prior) return null
    this.queued.unshift({ ...this.current, id: randomUUID() })
    this.current = { ...prior, id: randomUUID() }
    return this.current
  }

  get waiting(): readonly Request[] {
    return this.queued
  }

  add(request: Request): boolean {
    if (this.queued.length >= queueLimit) return false
    this.queued.push(request)
    return true
  }

  remove(position: number): Request | null {
    if (!Number.isSafeInteger(position) || position < 1 || position > this.queued.length) return null
    return this.queued.splice(position - 1, 1)[0] ?? null
  }

  shuffle(): number {
    for (let index = this.queued.length - 1; index > 0; index--) {
      const target = Math.floor(Math.random() * (index + 1))
      // Both indexes are within the queue bounds.
      const request = this.queued[index]!
      this.queued[index] = this.queued[target]!
      this.queued[target] = request
    }
    return this.queued.length
  }

  clear(): number {
    const removed = this.queued.length
    this.queued.length = 0
    return removed
  }

  /** Off → repeat this song → repeat the queue → off. */
  cycleLoop(): LoopMode {
    this.loop = loopOrder[(loopOrder.indexOf(this.loop) + 1) % loopOrder.length]!
    return this.loop
  }

  /**
   * The song after the current one. A finished song repeats with loop 'track', or goes to the back of the queue
   * with loop 'queue'. skip moves on even when the song repeats (it still rejoins the queue with loop 'queue').
   */
  next(skip = false): Request | null {
    if (this.current && this.loop === 'track' && !skip) {
      this.current = { ...this.current, id: randomUUID() }
      return this.current
    }
    if (this.current && this.loop === 'queue' && this.queued.length < queueLimit) this.queued.push({ ...this.current, id: randomUUID() })
    if (this.current) {
      this.history.push(this.current)
      if (this.history.length > queueLimit) this.history.shift()
    }
    this.current = this.queued.shift() ?? null
    return this.current
  }
}
