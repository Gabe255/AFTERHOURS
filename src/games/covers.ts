import type { GameId } from '../core/store'
import { pim } from './biscuit'

export const BLOCKS = ['#f2b56b', '#e0708a', '#7f9ae8', '#6fc0a0', '#a678dc', '#f0e4d8']
const SKY = ['#33306e', '#59408a', '#9a5590', '#dd7f84', '#f8bc84']

/** Box art, drawn at any size. `t` gives it a slow drift. */
export function cover(g: CanvasRenderingContext2D, id: GameId, w: number, h: number, t = 0) {
  if (id === 'skybound') {
    for (let y = 0; y < h; y++) {
      g.fillStyle = SKY[Math.max(0, Math.min(4, Math.round((y / h) * 4)))]
      g.fillRect(0, y, w, 1)
    }
    g.fillStyle = '#fff0c4'
    const r = h * 0.17
    for (let y = -r; y <= r; y++) { const half = Math.sqrt(r * r - y * y); g.fillRect(Math.round(w * 0.7 - half), Math.round(h * 0.34 + y), Math.round(half * 2), 1) }
    const island = (x: number, y: number, s: number) => {
      for (let i = 0; i < s; i++) {
        const deep = Math.round(Math.sin((i / s) * Math.PI) * s * 0.42 + (i % 3))
        g.fillStyle = '#4a3468'
        g.fillRect(Math.round(x + i), Math.round(y), 1, deep)
        g.fillStyle = i % 4 ? '#6fb88c' : '#8fd0a0'
        g.fillRect(Math.round(x + i), Math.round(y - 1), 1, Math.max(2, h * 0.03))
      }
    }
    const bob = Math.sin(t * 1.2) * h * 0.02
    island(w * 0.05, h * 0.62 + bob, w * 0.42)
    island(w * 0.58, h * 0.78 - bob, w * 0.36)
    island(w * 0.52, h * 0.45 + bob, w * 0.14)
    hero(g, Math.round(w * 0.24), Math.round(h * 0.62 + bob - 1), Math.max(1, Math.round(h / 60)), 1, 0)
    return
  }
  if (id === 'biscuit') {
    const u = h / 100
    const box = (c: string, x: number, y: number, bw: number, bh: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.ceil(bw), Math.ceil(bh)) }
    ;['#6fc3c8', '#8fd3cc', '#b8e2cc', '#e4eecb'].forEach((c, i) => box(c, 0, (h * i) / 4, w, h / 4))
    for (let x = 0; x < w; x++) box('#66b08e', x, h * 0.62 - Math.sin((x / w) * 7 + 1) * h * 0.09, 1, h)
    box('#b8683e', 0, h * 0.82, w, h * 0.18)
    box('#f6d58a', 0, h * 0.8, w, h * 0.06)
    for (let i = 0; i < 3; i++) {
      const [x, y, s] = [w * 0.55 + i * 17 * u, h * 0.3 - (i === 1 ? Math.abs(Math.sin(t * 2)) * 5 * u : 0), 16 * u]
      box('#204a5c', x, y, s, s)
      box('#4aa8b4', x + u, y + u, s - 2 * u, s - 2 * u)
      box('#fff2d8', x + 5 * u, y + 5 * u, 6 * u, 6 * u)
    }
    pim(g, Math.round(w * 0.3), Math.round(h * 0.8), Math.max(1, Math.round(h / 34)), 1, Math.floor(t * 5) % 2 ? 1 : 2, false, t * 3)
    return
  }
  if (id === 'noodle') {
    const box = (c: string, x: number, y: number, bw: number, bh: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.ceil(bw), Math.ceil(bh)) }
    box('#d8584c', 0, 0, w, h)
    for (let i = 0; i < 9; i++) box('#ffe6b0', (i * w) / 9 + w * 0.02, h * 0.04, w / 16, h * 0.04)
    box('#e8a850', w * 0.05, h * 0.13, w * 0.9, h * 0.8)
    const s = h * 0.12
    for (let i = 0; i < 34; i++) {
      const [x, y] = [w * 0.14 + (i / 34) * w * 0.58, h * 0.52 + Math.sin(i * 0.36 + t) * h * 0.22]
      box('#b87830', x, y + s * 0.25, s, s)
      box('#fff0b8', x, y, s, s)
      if (i === 33) { box('#2a1a2c', x + s * 0.6, y + s * 0.15, s * 0.2, s * 0.25); box('#2a1a2c', x + s * 0.6, y + s * 0.6, s * 0.2, s * 0.25) }
    }
    box('#fffaf0', w * 0.8, h * 0.4, h * 0.17, h * 0.2)
    box('#f08a2c', w * 0.8 + h * 0.04, h * 0.45, h * 0.09, h * 0.1)
    return
  }
  g.fillStyle = '#241f4a'
  g.fillRect(0, 0, w, h)
  const s = Math.max(4, Math.round(h / 5))
  for (let y = -1; y * s < h + s; y++) for (let x = -2; x * s < w + s; x++) {
    const slide = y === 2 ? (Math.floor(t * 6) % (s * 6)) : 0
    const c = Math.floor(Math.abs(Math.sin(x * 12.9 + y * 78.2) * 437.5) % 5)
    block(g, ((((x * s + slide) % (w + s * 2)) + w + s * 2) % (w + s * 2)) - s, y * s, s, c)
  }
}

export function block(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: number) {
  g.fillStyle = '#1a1638'
  g.fillRect(x, y, s, s)
  g.fillStyle = BLOCKS[color]
  g.fillRect(x + 1, y + 1, s - 2, s - 2)
  const k = Math.max(1, Math.round(s / 10))
  g.fillStyle = 'rgba(255,248,232,.38)'
  g.fillRect(x + 1, y + 1, s - 2, k)
  g.fillRect(x + 1, y + 1, k, s - 2)
  g.fillStyle = 'rgba(26,16,56,.3)'
  g.fillRect(x + 1, y + s - 1 - k, s - 2, k)
  if (s < 12) return
  // A different mark on each color, so the game does not rely on color alone
  const m = Math.round(s / 2)
  const u = Math.max(1, Math.round(s / 14))
  const dot = (a: number, b: number, c = 1, d = 1) => g.fillRect(x + m + a * u, y + m + b * u, c * u, d * u)
  g.fillStyle = 'rgba(26,16,56,.55)'
  if (color === 0) dot(-1, -1, 2, 2)
  else if (color === 1) { dot(-3, -1, 6, 2) }
  else if (color === 2) { dot(-1, -3, 2, 6); dot(-3, -1, 6, 2) }
  else if (color === 3) { dot(-3, -3, 2, 2); dot(1, 1, 2, 2) }
  else if (color === 4) { dot(-3, -3, 6, 1); dot(-3, 2, 6, 1); dot(-3, -3, 1, 6); dot(2, -3, 1, 6) }
  else { dot(-3, -3, 2, 2); dot(1, -3, 2, 2); dot(-3, 1, 2, 2); dot(1, 1, 2, 2) }
}

// The Skybound hero: a small traveller with a long scarf. '.' is empty.
const BODY = ['...kkkk..', '..kpppkk.', '..kpppppk', '..kwwewek', '..kwwwwwk', '...rrrrr.', '..kbbbbk.', '..kbbbbk.', '..kbbbbk.']
const LEGS = [['..kb.kb..', '..kk.kk..'], ['.kb...kb.', '.kk...kk.'], ['...kbkb..', '...kkkk..'], ['..kb..kb.', '.kk..kk..']]
const INK: Record<string, string> = { k: '#241c44', p: '#8f6fd0', w: '#ffe6cc', e: '#241c44', r: '#ff8a7a', b: '#4f6fc0' }
/** Drawn with its feet at (x, y). */
export function hero(g: CanvasRenderingContext2D, x: number, y: number, s: number, face: number, leg: number, scarf = 0) {
  ;[...BODY, ...LEGS[leg]].forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return
    g.fillStyle = INK[ch]
    g.fillRect(x + (face > 0 ? i - 4 : 4 - i) * s, y + (j - 11) * s, s, s)
  }))
  g.fillStyle = '#ff8a7a'
  for (let i = 0; i < 5; i++) g.fillRect(x - face * (2 + i) * s, y + (-6 + Math.round(Math.sin(scarf + i * 0.9) * 0.8 + (i > 2 ? 0.5 : 0))) * s, s, s)
}
