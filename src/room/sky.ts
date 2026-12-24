import { daylight, goldenHour } from '../core/time'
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

/** Paint sky, stars, moon or sun and a skyline. `horizon` is where the city's feet are, 0..1. */
export function paintSky(img: ImageData, hour: number, rain: boolean, seed: number, tall: number) {
  const { width: w, height: h, data } = img
  const day = daylight(hour)
  const orb = day > 0.35 ? 0xfff0c4 : 0xf0e6d0
  const [ox, oy, or] = [w * 0.72, h * 0.2, Math.min(w, h) * (seed ? 0.11 : 0.045)]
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
    if (!rain || day < 0.3) {
      const r = Math.hypot(x - ox, y - oy)
      if (r < or && !(day <= 0.35 && Math.hypot(x - ox - or * 0.45, y - oy + or * 0.25) < or * 0.85)) c = rain ? mix(c, orb, 0.4) : orb
      else if (day < 0.3 && y < h * 0.7 && rnd(x, y, 3) > 0.9965) c = mix(c, 0xe8e0f6, (rain ? 0.3 : 1) * (0.3 + rnd(x, y, 6) * 0.7))
    }
    for (let l = 0; l < 2; l++) {
      if (y < tops[l][x]) continue
      const wall = mix(l ? 0x14122e : 0x201d44, l ? 0x5a6488 : 0x8492b0, day * 0.85)
      const lit = x % 3 === 1 && y % 4 === 2 && y > tops[l][x] + 2 && rnd(x, y, 8 + l) > 0.62 + day * 0.4
      c = lit ? (rnd(x, y, 11) > 0.4 ? 0xe8a868 : 0x8a78b8) : wall
    }
    data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * w + x) * 4)
  }
}
