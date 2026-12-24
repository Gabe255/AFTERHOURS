import { GH, GW, type Game, type Input, type Play } from './types'

export interface BricksSave { level: number; wall: string; score: number; best: number; lives: number; over: boolean }
// Digits are how many hits a brick takes.
export const WALLS = [
  ['..............', '...11111111...', '..1111111111..', '.111111111111.', '..1111111111..'],
  ['11..11..11..11', '11..11..11..11', '..22..22..22..', '11..11..11..11', '11..11..11..11'],
  ['......22......', '.....1111.....', '....112211....', '...11222211...', '....112211....', '.....1111.....'],
  ['1.1.1.1.1.1.1.', '.2.2.2.2.2.2.2', '1.1.1.1.1.1.1.', '.1.1.1.1.1.1.1', '2.2.2.2.2.2.2.'],
  ['2............2', '12..111111..21', '1112......2111', '..1112..2111..', '....111111....', '......33......'],
  ['33.33.33.33.33', '11111111111111', '2.2.2.2.2.2.2.', '11111111111111', '.2.2.2.2.2.2.2', '11111111111111'],
].map((w) => w.join(''))
const [COLS, BW, BH, X0, Y0, PY] = [14, 20, 9, 20, 26, 164]
const ROWS = ['#ff7a9c', '#ff9a6a', '#ffd070', '#7fd8a0', '#6fc0f0', '#a88cf0']
const HARD = ['', '', '#c8d0e8', '#8a92b8']

interface Ball { x: number; y: number; vx: number; vy: number }
interface Gift { x: number; y: number; kind: 'wide' | 'balls' | 'slow' }
const fresh = (best = 0, level = 0): BricksSave => ({ level, wall: WALLS[level], score: 0, best, lives: 3, over: false })
const valid = (s: unknown): s is BricksSave => {
  const v = s as BricksSave
  return !!v && !!WALLS[v.level] && typeof v.wall === 'string' && v.wall.length === WALLS[v.level].length && /^[.0-3]+$/.test(v.wall) && [v.score, v.best, v.lives].every(Number.isFinite)
}

export function bricks(saved: unknown, play: Play): Game {
  let s: BricksSave = valid(saved) ? { ...saved } : fresh()
  let px = GW / 2
  let balls: Ball[] = [] // none in play: one waits on the paddle
  let gifts: Gift[] = []
  let bits: { x: number; y: number; vx: number; vy: number; c: string; t: number }[] = []
  let [wide, slow, t, was, chain, seen, over] = [0, 0, 0, false, 0, NaN, 0]
  const half = () => (wide ? 30 : 21)
  const reset = () => { balls = []; gifts = []; wide = slow = chain = over = 0 }
  const speed = () => 2.1 + s.level * 0.1 + Math.min(0.5, t / 14400)

  /** Breaks or cracks the brick at a point; true if there was one. */
  const hitAt = (x: number, y: number) => {
    const [c, r] = [Math.floor((x - X0) / BW), Math.floor((y - Y0) / BH)]
    const i = r * COLS + c
    if (c < 0 || c >= COLS || r < 0 || !/[1-3]/.test(s.wall[i] ?? '.')) return false
    const left = +s.wall[i] - 1
    s.wall = s.wall.slice(0, i) + (left || '.') + s.wall.slice(i + 1)
    s.score += 1 + Math.min(9, chain++)
    s.best = Math.max(s.best, s.score)
    play(left ? 'switch' : 'star', 0.7 + Math.min(12, chain) * 0.06)
    if (!left) {
      for (let k = 0; k < 6; k++) bits.push({ x, y, vx: Math.random() * 2 - 1, vy: Math.random() * -1.5, c: ROWS[r % 6], t: 26 })
      if (Math.random() < 0.13) gifts.push({ x: X0 + c * BW + BW / 2, y: Y0 + r * BH, kind: (['wide', 'balls', 'slow'] as const)[Math.floor(Math.random() * 3)] })
    }
    return true
  }

  return {
    step({ pad, hit, pointer }: Input) {
      t++
      const tap = pointer.down && !was
      was = pointer.down
      if (s.over) { if (++over > 30 && (hit.a || tap)) { s = fresh(s.best); reset() } return }
      if (pointer.x !== seen) { if (!Number.isNaN(seen) || pointer.down) px = pointer.x; seen = pointer.x }
      px += (Number(pad.right) - Number(pad.left)) * (pad.b ? 6.5 : 4.2)
      px = Math.max(half() + 6, Math.min(GW - half() - 6, px))
      wide = Math.max(0, wide - 1)
      slow = Math.max(0, slow - 1)
      if (!balls.length && (hit.a || tap)) { const v = speed(); balls.push({ x: px, y: PY - 4, vx: v * 0.35 * (Math.random() < 0.5 ? -1 : 1), vy: -v * 0.94 }); play('jump') }
      for (const b of balls) for (let k = 0; k < 2; k++) { // two half steps, so nothing is skipped
        const m = (slow ? 0.7 : 1) / 2
        b.x += b.vx * m
        if (b.x < 9 || b.x > GW - 9) { b.x = b.x < 9 ? 9 : GW - 9; b.vx *= -1; play('soft') } else if (hitAt(b.x + Math.sign(b.vx) * 3, b.y)) { b.vx *= -1; b.x += b.vx * m }
        b.y += b.vy * m
        if (b.y < 22) { b.y = 22; b.vy = Math.abs(b.vy); play('soft') } else if (hitAt(b.x, b.y + Math.sign(b.vy) * 3)) { b.vy *= -1; b.y += b.vy * m }
        if (b.vy > 0 && b.y > PY - 3 && b.y < PY + 4 && Math.abs(b.x - px) < half() + 3) {
          // Where it lands on the paddle decides where it goes
          const a = ((b.x - px) / (half() + 3)) * 1.05
          b.vx = Math.sin(a) * speed()
          b.vy = -Math.cos(a) * speed()
          b.y = PY - 3
          chain = 0
          play('spring', 1.2)
        }
      }
      for (const f of gifts) {
        f.y += 0.8
        if (Math.abs(f.y - PY) < 6 && Math.abs(f.x - px) < half() + 7) {
          f.y = 999
          play('check')
          if (f.kind === 'wide') wide = 900
          else if (f.kind === 'slow') slow = 600
          else balls.push(...balls.slice(0, 3).flatMap((b) => [-0.45, 0.45].map((d) => ({ ...b, vx: b.vx * Math.cos(d) - b.vy * Math.sin(d), vy: -Math.abs(b.vx * Math.sin(d) + b.vy * Math.cos(d)) || -1 }))))
        }
      }
      gifts = gifts.filter((f) => f.y < GH)
      for (const b of bits) { b.x += b.vx; b.y += b.vy; b.vy += 0.09; b.t-- }
      bits = bits.filter((b) => b.t > 0)
      const flying = balls.length
      balls = balls.filter((b) => b.y < GH + 4)
      if (!/[1-3]/.test(s.wall)) {
        const level = (s.level + 1) % WALLS.length
        s = { ...s, level, wall: WALLS[level], score: s.score + 50, best: Math.max(s.best, s.score + 50), lives: Math.min(5, s.lives + 1) }
        reset()
        play('win')
      } else if (flying && !balls.length) {
        gifts = []; chain = 0
        play('hurt')
        if (--s.lives <= 0) { s.over = true; over = 0 }
      }
    },
    draw(g) {
      const box = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h) }
      box('#1c1840', 0, 0, GW, GH)
      for (let i = 0; i < 40; i++) box(i % 5 ? '#3a3470' : '#6a62a8', (i * 83) % GW, 24 + ((i * 47) % 140), 1, 1)
      for (let i = 0; i < 9; i++) box('#282258', i * 38 - 4, GH - 30 - ((i * 37) % 34), 30, 80) // rooftops
      box('#4a4290', 0, 18, 6, GH); box('#4a4290', GW - 6, 18, 6, GH); box('#4a4290', 0, 17, GW, 3); box('#6e64c0', 5, 20, 1, GH); box('#6e64c0', GW - 6, 20, 1, GH)
      ;[...s.wall].forEach((n, i) => {
        if (n === '.' || n === '0') return
        const [x, y, row] = [X0 + (i % COLS) * BW, Y0 + Math.floor(i / COLS) * BH, Math.floor(i / COLS)]
        box('#0e0b24', x + 1, y + 1, BW - 1, BH - 1)
        box(+n > 1 ? HARD[+n] : ROWS[row % 6], x, y, BW - 1, BH - 1)
        box('#ffffff66', x, y, BW - 1, 1); box('#0000002e', x, y + BH - 3, BW - 1, 2)
        if (+n > 1) { box('#4a5078', x + 2, y + 3, 1, 2); box('#4a5078', x + BW - 4, y + 3, 1, 2) }
      })
      for (const f of gifts) { box('#fff2d8', f.x - 6, f.y - 4, 12, 8); box({ wide: '#6fc0f0', balls: '#ff7a9c', slow: '#7fd8a0' }[f.kind], f.x - 5, f.y - 3, 10, 6); if (f.kind === 'wide') box('#fff', f.x - 3, f.y - 1, 6, 2); else if (f.kind === 'balls') { box('#fff', f.x - 3, f.y - 1, 2, 2); box('#fff', f.x + 1, f.y - 1, 2, 2) } else box('#fff', f.x - 1, f.y - 2, 2, 4) }
      for (const b of bits) box(b.c, b.x, b.y, 2, 2)
      const h = half()
      box('#0e0b24', px - h, PY + 2, h * 2, 6); box('#f2b56b', px - h, PY, h * 2, 6); box('#ffe0a0', px - h, PY, h * 2, 2); box('#ff7a9c', px - h, PY, 5, 6); box('#ff7a9c', px + h - 5, PY, 5, 6)
      for (const b of balls.length || s.over ? balls : [{ x: px, y: PY - 4, vx: 0, vy: 0 }]) {
        for (let i = 1; i < 5; i++) { g.globalAlpha = 0.3 - i * 0.06; box('#ffe0a0', b.x - b.vx * i * 1.6 - 2, b.y - b.vy * i * 1.6 - 2, 4, 4) }
        g.globalAlpha = 1
        box('#fff6dc', b.x - 2, b.y - 3, 4, 6); box('#fff6dc', b.x - 3, b.y - 2, 6, 4); box('#ffffff', b.x - 1, b.y - 2, 2, 2)
      }
    },
    save: () => ({ ...s }),
    hud: () => [s.over ? 'Out of lights! Launch or tap to go again' : `Wall ${s.level + 1} of ${WALLS.length}`, `Lights ${s.lives}`, `Score ${s.score}`, `Best ${s.best}`],
    menu: () => [{ label: 'Start over', run: () => { s = fresh(s.best); reset() } }],
  }
}
