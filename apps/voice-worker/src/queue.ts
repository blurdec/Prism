import { randomUUID } from 'node:crypto'
import type { PlaybackTrack } from './lavalink.js'

export type Request = { track: PlaybackTrack; requestedBy: string; id: string }
const queueLimit = 20

export class MusicQueue {
  current: Request | null = null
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

  next(): Request | null {
    if (this.current) {
      this.history.push(this.current)
      if (this.history.length > queueLimit) this.history.shift()
    }
    this.current = this.queued.shift() ?? null
    return this.current
  }
}
