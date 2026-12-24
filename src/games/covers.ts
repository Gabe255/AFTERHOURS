import type { GameId } from '../core/store'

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
