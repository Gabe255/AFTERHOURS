import { daylight, goldenHour } from '../core/time'
import type { TimeMode } from '../core/store'
import { dither, hex, mix, rnd, type Color } from './render'

const NIGHT = ['#0c0e26', '#12142f', '#1a1b40', '#262350', '#352a5c'].map(hex)
const DAY = ['#5f8cc8', '#78a2d4', '#94b6de', '#b0c8e4', '#ccd8e8'].map(hex)
const GOLD = ['#3a3570', '#6a4a86', '#a85c84', '#dc8078', '#f2b078'].map(hex)
const WET = [0x3a4060, 0x444a6c, 0x505678, 0x5e6484, 0x6c7090]

function skyColor(t: number, h: number, rain: boolean, d: number): Color {
  const i = Math.max(0, Math.min(4, Math.round(t * 4 + d * 0.9)))
  const base = mix(mix(NIGHT[i], DAY[i], daylight(h)), GOLD[i], goldenHour(h) * 0.85)
  return rain ? mix(base, mix(NIGHT[i], WET[i], 0.3 + daylight(h) * 0.7), 0.55) : base
}

/** Paint sky, stars and a skyline. Returns how far down the sky is open at each column. */
export function paintSky(img: ImageData, hour: number, rain: boolean, seed: number, tall: number) {
  const { width: w, height: h, data } = img
  const day = daylight(hour)
  const tops = [0, 1].map((l) => {
    const out: number[] = []
    for (let x = 0, b = 0; x < w; b++) {
      const bw = 7 + Math.floor(rnd(b, l, seed + 1) * (l ? 15 : 11))
      const bh = tall * (0.25 + rnd(b, l, seed + 2) * (l ? 0.5 : 0.75))
      for (let i = 0; i < bw && x < w; i++, x++) out.push(Math.round(h - bh + (i === 0 ? 1 : 0)))
    }
    return out
  })
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = skyColor(y / (h * 0.95), hour, rain, dither(x, y))
    if (day < 0.3 && y < h * 0.7 && rnd(x, y, 3) > 0.9965) c = mix(c, 0xe8e0f6, (rain ? 0.3 : 1) * (0.3 + rnd(x, y, 6) * 0.7))
    for (let l = 0; l < 2; l++) {
      if (y < tops[l][x]) continue
      const wall = mix(l ? 0x14122e : 0x201d44, l ? 0x5a6488 : 0x8492b0, day * 0.85)
      const lit = x % 3 === 1 && y % 4 === 2 && y > tops[l][x] + 2 && rnd(x, y, 8 + l) > 0.62 + day * 0.4
      c = lit ? (rnd(x, y, 11) > 0.4 ? 0xe8a868 : 0x8a78b8) : wall
    }
    data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * w + x) * 4)
  }
  return tops[0].map((a, x) => Math.min(a, tops[1][x]))
}

const isDay = (hour: number) => hour >= 5.5 && hour < 19.8
/** How far across the sky the sun or moon has got, 0..1. Fast days follow their own clock;
 *  otherwise one crossing takes four minutes, since nobody can see the real thing move. */
export function crossing(mode: TimeMode, hour: number, now = Date.now()) {
  if (mode !== 'cycle') return (now / 240_000) % 1
  return isDay(hour) ? (hour - 5.5) / 14.3 : ((hour - 19.8 + 24) % 24) / 9.7
}

/** The sun or moon on its arc, going down behind the rooftops. */
export function paintOrb(g: CanvasRenderingContext2D, open: number[], hour: number, rain: boolean, across: number, r: number) {
  const { width: w, height: h } = g.canvas
  const sun = isDay(hour)
  const cx = Math.round(-r * 2 + across * (w + r * 4))
  const cy = Math.round(h * (0.72 - Math.sin(across * Math.PI) * 0.56))
  const disc = (rad: number, color: string, bite = false) => {
    g.fillStyle = color
    for (let dx = -Math.floor(rad); dx <= rad; dx++) {
      const x = cx + dx
      if (x < 0 || x >= w) continue
      const half = Math.round(Math.sqrt(rad * rad - dx * dx))
      let top = -half
      if (bite) { // the moon's dark side
        const d = dx - rad * 0.45
        const cut = rad * 0.85
        if (Math.abs(d) < cut) top = Math.max(top, Math.round(-rad * 0.25 + Math.sqrt(cut * cut - d * d)))
      }
      const bottom = Math.min(half, open[x] - cy)
      if (bottom > top) g.fillRect(x, cy + top, 1, bottom - top)
    }
  }
  // Rain clouds dim it but never hide it.
  g.globalAlpha = rain ? 0.12 : 0.2
  disc(r * 1.7, sun ? '#ffd890' : '#c8d0f0')
  disc(r * 1.3, sun ? '#ffd890' : '#c8d0f0')
  g.globalAlpha = rain ? 0.55 : 1
  disc(r, sun ? '#fff0c4' : '#f0e6d0', !sun)
  g.globalAlpha = 1
}
