import { hex, mix, rnd, dither, type Color } from './render'

// Each wallpaper is a function of (x, y) in 0..1, so the desktop and the tiny bedroom monitor
// draw the very same picture at their own resolution.
type Paint = (x: number, y: number, px: number, py: number, w: number) => Color
const ramp = (stops: string[], t: number, d: number): Color => {
  const k = Math.max(0, Math.min(stops.length - 1, t * (stops.length - 1) + d * 0.5))
  return hex(stops[Math.round(k)])
}
const ridge = (x: number, k: number) => Math.sin(x * 5 + k) * 0.05 + Math.sin(x * 13 + k * 3) * 0.02 + Math.sin(x * 31 + k) * 0.008

export const WALLPAPERS: Record<string, { name: string; paint: Paint }> = {
  horizon: {
    name: 'Horizon',
    paint(x, y, px, py, w) {
      const sea = 0.64
      const cx = (x - 0.5) * 1.78
      if (y < sea) {
        if (Math.hypot(cx, y - 0.56) < 0.15) return y > 0.6 ? 0xf59a6c : y > 0.52 ? 0xf8b878 : 0xfcd694
        if (y < 0.3 && w > 100 && rnd(px, py) > 0.997) return 0xf3ecf6
        const cloud = Math.sin(x * 9 + y * 40) + Math.sin(x * 23 - y * 12)
        const c = ramp(['#1d1c48', '#2c2860', '#4a3676', '#7b4888', '#b55c86', '#e07f78', '#f4a872'], y / sea, dither(px, py))
        return cloud > 1.45 && y > 0.25 && y < 0.55 ? mix(c, 0xf4a872, 0.35) : c
      }
      const t = (y - sea) / (1 - sea)
      const glint = Math.abs(cx) < 0.05 + t * 0.13 && Math.sin(py * 1.9 + Math.sin(px * 0.35) * 2) > 0.1 - (1 - t) * 0.4
      return glint ? (t < 0.4 ? 0xf8b878 : 0xd97f80) : ramp(['#7a4a80', '#55397a', '#3a2f68', '#292656', '#1d1c48'], t, dither(px, py))
    },
  },
  hills: {
    name: 'Night hills',
    paint(x, y, px, py, w) {
      if (Math.hypot((x - 0.72) * 1.78, y - 0.24) < 0.08) return Math.hypot((x - 0.695) * 1.78, y - 0.22) < 0.07 ? 0x25305e : 0xf6ecc8
      const layers = [[0.52, 0x3a4a80], [0.62, 0x2c5a72], [0.73, 0x23495c], [0.86, 0x18323f]]
      let c = ramp(['#141a40', '#1c2450', '#25305e', '#3a4a80', '#5a689c'], y / 0.6, dither(px, py))
      if (y < 0.45 && w > 100 && rnd(px, py, 2) > 0.996) c = 0xf3ecf6
      for (const [i, [h, col]] of layers.entries()) if (y > h + ridge(x * 1.3, i * 2.1)) c = y < h + ridge(x * 1.3, i * 2.1) + 0.012 ? mix(col, 0x8fc0b8, 0.3) : col
      return Math.abs(x - 0.31) < 0.012 && Math.abs(y - 0.74) < 0.012 ? 0xfcd694 : c
    },
  },
  city: {
    name: 'Last train',
    paint(x, y, px, py, w) {
      let c = ramp(['#17153a', '#2a2358', '#493070', '#7c437c', '#b05a7c'], y / 0.8, dither(px, py))
      for (let l = 0; l < 3; l++) {
        const n = 13 + l * 5
        const b = Math.floor(x * n + l * 0.4)
        const top = 0.38 + l * 0.14 + rnd(b, l) * 0.22
        if (y < top) continue
        c = [0x3c2f66, 0x2a2450, 0x1a1838][l]
        const [wx, wy] = [Math.floor(x * n * 6), Math.floor(y * 60)]
        if (w > 30 && wx % 2 && wy % 2 && rnd(wx, wy, l) > 0.72) c = [0xb87a80, 0xe8a070, 0xfcd694][l]
      }
      if (y > 0.83 && y < 0.88) c = x > 0.2 && x < 0.75 ? (Math.floor(x * 60) % 3 ? 0xfcd694 : 0x7c437c) : 0x120f2a
      return y >= 0.88 ? 0x120f2a : c
    },
  },
  meadow: {
    name: 'Morning field',
    paint(x, y, px, py) {
      const hill = 0.66 + ridge(x, 1)
      if (y < hill) {
        const cl = Math.sin(x * 7) * 0.05 + Math.sin(x * 19) * 0.03
        if (Math.abs(y - 0.28 + cl) < 0.05 && Math.sin(x * 6 + 1) > 0.1) return 0xfff6ea
        return ramp(['#7fa8d8', '#94b8e0', '#b4cce6', '#d8dcea', '#f4e0dc'], y / hill, dither(px, py))
      }
      if (rnd(px, py, 4) > 0.985) return [0xf6ecc8, 0xe08a94, 0xffffff][px % 3]
      return ramp(['#9cc48a', '#7fb07c', '#649a70', '#4d8464'], (y - hill) / 0.34, dither(px, py))
    },
  },
  plain: { name: 'Plain dusk', paint: (_, y, px, py) => ramp(['#2a2750', '#30295a', '#3b2d64'], y, dither(px, py)) },
}

const cache = new Map<string, HTMLCanvasElement>()
export function wallpaperCanvas(id: string, w: number, h: number) {
  const key = `${id}:${w}`
  let c = cache.get(key)
  if (!c) {
    c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d')!
    const img = g.createImageData(w, h)
    const { paint } = WALLPAPERS[id] ?? WALLPAPERS.horizon
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = paint((x + 0.5) / w, (y + 0.5) / h, x, y, w)
      img.data.set([v >> 16, (v >> 8) & 255, v & 255, 255], (y * w + x) * 4)
    }
    g.putImageData(img, 0, 0)
    cache.set(key, c)
  }
  return c
}
