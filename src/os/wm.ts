import { sfx } from '../core/audio'
import { session, store, uid, type AppId, type Win } from '../core/store'
import { APPS } from './registry'

export const BAR = 52
export type Zone = 'left' | 'right' | 'tl' | 'tr' | 'bl' | 'br' | 'max'
export const area = () => ({ w: innerWidth, h: innerHeight - BAR })
export const isSmall = () => innerWidth < 700

/** Which snap zone the pointer is in while dragging, if any. */
export function zoneAt(px: number, py: number, w: number, h: number): Zone | null {
  const [edge, corner] = [14, 0.22]
  const [l, r] = [px <= edge, px >= w - edge]
  if (l || r) return py < h * corner ? (l ? 'tl' : 'tr') : py > h * (1 - corner) ? (l ? 'bl' : 'br') : l ? 'left' : 'right'
  return py <= 6 ? 'max' : null
}

export function zoneRect(z: Zone, w: number, h: number) {
  const [hw, hh] = [Math.round(w / 2), Math.round(h / 2)]
  const x = z === 'right' || z === 'tr' || z === 'br' ? hw : 0
  const y = z === 'bl' || z === 'br' ? hh : 0
  return { x, y, w: z === 'max' ? w : x ? w - hw : hw, h: z === 'tl' || z === 'tr' ? hh : y ? h - hh : h }
}

const edit = (id: string, f: (w: Win) => void) => session.set((s) => { const w = s.windows.find((n) => n.id === id); if (w) f(w) })
const top = () => Math.max(0, ...session.get().windows.map((w) => w.z))

export function openApp(app: AppId, arg?: string) {
  const { windows } = session.get()
  const same = windows.find((w) => w.app === app && (arg === undefined || w.arg === arg))
  // Wave and Files can be open more than once; other apps have one window.
  const reuse = same ?? (app === 'wave' || app === 'files' ? undefined : windows.find((w) => w.app === app))
  const z = top() + 1
  if (reuse) return edit(reuse.id, (w) => { w.min = false; w.z = z; if (arg !== undefined) w.arg = arg })
  const { w: aw, h: ah } = area()
  const [w, h] = [Math.min(APPS[app].w, aw - 24), Math.min(APPS[app].h, ah - 24)]
  const n = windows.length % 6
  session.set((s) => void s.windows.push({
    id: uid(), app, arg, w, h, z, min: false, max: false,
    x: Math.max(0, Math.min(aw - w, Math.round((aw - w) / 2 + (n - 2) * 30))),
    y: Math.max(0, Math.min(ah - h, Math.round((ah - h) / 2.6 + (n - 2) * 24))),
  }))
}
export const closeWin = (id: string) => session.set((s) => void (s.windows = s.windows.filter((w) => w.id !== id)))
export const focusWin = (id: string) => { const z = top(); edit(id, (w) => { if (w.z < z || w.min) w.z = z + 1; w.min = false }) }
export const minWin = (id: string) => edit(id, (w) => void (w.min = true))
export const toggleMax = (id: string) => edit(id, (w) => void (w.max = !w.max))
export const place = (id: string, r: Partial<Win>) => edit(id, (w) => void Object.assign(w, r))

export function snap(id: string, z: Zone) {
  if (z === 'max') return edit(id, (w) => void (w.max = true))
  const a = area()
  edit(id, (w) => { w.restore ??= { w: w.w, h: w.h }; w.max = false; Object.assign(w, zoneRect(z, a.w, a.h)) })
}

/** The taskbar button: open, bring forward, or put away if already in front. */
export function taskClick(app: AppId) {
  const mine = session.get().windows.filter((w) => w.app === app).sort((a, b) => b.z - a.z)
  if (!mine.length) return openApp(app)
  const front = frontWin()
  if (front?.app === app) return mine.length > 1 ? focusWin(mine.at(-1)!.id) : minWin(front.id)
  focusWin(mine[0].id)
}
export const frontWin = () => session.get().windows.filter((w) => !w.min).sort((a, b) => b.z - a.z)[0]

export function uninstall(app: AppId) {
  session.set((s) => void (s.windows = s.windows.filter((w) => w.app !== app)))
  store.set((s) => { for (const k of ['installed', 'pinned', 'desktop'] as const) s.os[k] = s.os[k].filter((a) => a !== app) })
}
export function install(app: AppId) {
  store.set((s) => {
    if (!s.os.installed.includes(app)) s.os.installed.push(app)
    if (!s.os.desktop.includes(app)) s.os.desktop.push(app)
  })
  sfx('check')
}
export const leaveDesk = () => session.set((s) => void (s.view = 'room'))
