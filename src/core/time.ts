import type { TimeMode } from './store'

/** Hour of day in the room, 0 to 24. "cycle" runs a full day every 12 minutes. */
export function roomHour(mode: TimeMode, now = Date.now()): number {
  if (mode === 'day') return 12
  if (mode === 'dusk') return 18.6
  if (mode === 'night') return 23
  if (mode === 'cycle') return ((now / 720_000) % 1) * 24
  const d = new Date(now)
  return d.getHours() + d.getMinutes() / 60
}

/** 0 at night, 1 in full day. */
export const daylight = (h: number) => Math.max(0, Math.min(1, h < 12 ? (h - 5.5) / 2.5 : (19.8 - h) / 2.5))
/** Peaks at sunrise and sunset. */
export const goldenHour = (h: number) => Math.max(0, 1 - Math.min(Math.abs(h - 6.6), Math.abs(h - 18.6)) / 1.6)

export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const clockText = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
