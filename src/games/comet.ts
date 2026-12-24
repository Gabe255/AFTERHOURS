import { GH, GW, type Game, type Input, type Play } from './types'

export interface CometSave { score: number; best: number; hearts: number; far: number; bag: number; over: boolean }
type Kind = 'rock' | 'mail' | 'box' | 'heart'
export interface Thing { kind: Kind; x: number; y: number; r: number; vx: number; vy: number; look: number }
const PLANETS = [['#e0708a', '#b8506c', '#ff9ab0'], ['#5fa8c8', '#407c9c', '#9ad8ec'], ['#e8a850', '#b87c34', '#ffd48a'], ['#7fb070', '#5a8a54', '#b0dc98']]

const fresh = (best = 0): CometSave => ({ score: 0, best, hearts: 3, far: 0, bag: 0, over: false })
const valid = (s: unknown): s is CometSave => { const v = s as CometSave; return !!v && [v.score, v.best, v.hearts, v.far, v.bag].every((n) => Number.isFinite(n) && n >= 0) }
/** Full bags are worth far more, so it pays to be brave. */
export const pay = (bag: number) => bag * (bag + 1) * 5

/** A little mail rocket: gather letters, fly past a planet's mailbox to deliver, mind the rocks. */
export function comet(saved: unknown, play: Play, luck: () => number = Math.random): Game & { things: () => Thing[]; at: () => { x: number; y: number } } {
  let s: CometSave = valid(saved) ? { ...saved } : fresh()
  let [x, y, vx, vy] = [70, 95, 0, 0]
  let things: Thing[] = []
  let zaps: { x: number; y: number }[] = []
  let bits: { x: number; y: number; vx: number; vy: number; t: number; c: string }[] = []
  let [t, safe, cool, over, was, note, noteAt] = [0, 90, 0, 0, false, '', 0]
  const pace = () => 1.1 + Math.min(1.5, s.far / 9000)
  const pop = (at: { x: number; y: number }, c: string, n = 8) => { for (let i = 0; i < n; i++) bits.push({ ...at, vx: Math.random() * 3 - 1.5, vy: Math.random() * 3 - 1.5, t: 24, c }) }
  const add = (kind: Kind, r: number, vx = 0, vy = 0, yy = 34 + luck() * (GH - 60)) => things.push({ kind, x: GW + r + 14, y: yy, r, vx, vy, look: Math.floor(luck() * 4) })
  const restart = () => { s = fresh(s.best); things = []; zaps = []; x = 70; y = 95; vx = vy = 0; safe = 90 }

  return {
    step({ pad, hit, pointer }: Input) {
      t++
      const tap = pointer.down && !was
      was = pointer.down
      for (const b of bits) { b.x += b.vx; b.y += b.vy; b.t-- }
      bits = bits.filter((b) => b.t > 0)
      if (s.over) { if (++over > 40 && (hit.a || tap)) restart(); return }
      const go = pace()
      s.far += go
      safe = Math.max(0, safe - 1)
      cool = Math.max(0, cool - 1)
      let [dx, dy] = [Number(pad.right) - Number(pad.left), Number(pad.down) - Number(pad.up)]
      if (pointer.down) { dx = Math.max(-1, Math.min(1, (pointer.x + 18 - x) / 14)); dy = Math.max(-1, Math.min(1, (pointer.y - y) / 14)) }
      vx += (dx * 2.5 - vx) * 0.16
      vy += (dy * 2.5 - vy) * 0.16
      x = Math.max(16, Math.min(GW - 20, x + vx))
      y = Math.max(28, Math.min(GH - 12, y + vy))
      // A finger is busy steering, so it zaps by itself
      if (cool === 0 && (pad.a || pointer.down)) { zaps.push({ x: x + 12, y }); cool = pad.a ? 14 : 22; play('soft', 1.8) }

      if (t % Math.round(74 - go * 14) === 0) { const r = 6 + luck() * 8; add('rock', r, -luck() * 0.8, (luck() - 0.5) * 0.5) }
      if (t % 70 === 20) add('mail', 6)
      if (t % 560 === 300) add('box', 30, 0, 0, luck() < 0.5 ? 58 : GH - 32)
      if (t % 1900 === 1500 && s.hearts < 3) add('heart', 6)

      for (const z of zaps) z.x += 6
      for (const o of things) {
        o.x += o.vx - go
        o.y += o.vy
        if (o.kind === 'rock') for (const z of zaps) if (Math.hypot(z.x - o.x, z.y - o.y) < o.r + 3) {
          z.x = 999
          pop(o, '#b8a8c8')
          play('stomp', 1.3)
          s.score += 2
          if (o.r > 10) o.r = 6; else o.x = -999
        }
        if (Math.hypot(o.x - x, o.y - y) > o.r + (o.kind === 'rock' ? 5 : 9)) continue
        if (o.kind === 'mail') { o.x = -999; if (s.bag < 6) s.bag++; else s.score += 5; play('check', 0.8 + s.bag * 0.08); pop({ x, y }, '#fff2d8', 4) }
        else if (o.kind === 'heart') { o.x = -999; s.hearts++; play('chime') }
        else if (o.kind === 'box') { if (s.bag) { const p = pay(s.bag); s.score += p; note = `+${p}`; noteAt = t; s.bag = 0; play('win'); pop({ x, y }, '#ffd070', 16) } }
        else if (!safe) {
          o.x = -999
          s.hearts--
          s.bag = Math.floor(s.bag / 2)
          safe = 100
          pop({ x, y }, '#ff8a6a', 14)
          play('hurt')
          if (s.hearts <= 0) { s.over = true; over = 0 }
        }
      }
      things = things.filter((o) => o.x > -60)
      zaps = zaps.filter((z) => z.x < GW + 10)
      s.best = Math.max(s.best, s.score)
    },
    draw(g) {
      const box = (c: string, bx: number, by: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(bx), Math.round(by), w, h) }
      const disc = (c: string, cx: number, cy: number, r: number) => { for (let j = -Math.floor(r); j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); box(c, Math.round(cx) - w, Math.round(cy) + j, w * 2, 1) } }
      box('#141034', 0, 0, GW, GH)
      for (const [i, c] of ['#1c1648', '#261c5a', '#34236a'].entries()) box(c, 0, GH - 66 + i * 22, GW, 66)
      for (let i = 0; i < 70; i++) { const d = 1 + (i % 3); box(['#5a52a0', '#9a92d8', '#fff2d8'][d - 1], (((i * 97 - s.far * d * 0.16) % GW) + GW) % GW, 18 + ((i * 53) % 160), d === 3 && i % 2 ? 2 : 1, 1) }
      disc('#3a2a74', 250 - ((s.far * 0.03) % 420), 60, 26); disc('#46348a', 244 - ((s.far * 0.03) % 420), 55, 19)
      for (const o of things) {
        if (o.kind === 'box') {
          const [c, d, l] = PLANETS[o.look]
          disc(d, o.x, o.y, 22); disc(c, o.x - 2, o.y - 2, 19); disc(l, o.x - 8, o.y - 9, 5); box(d, o.x - 4, o.y + 4, 12, 3); box(d, o.x + 4, o.y - 8, 6, 2)
          box('#5a4a58', o.x - 1, o.y - 30, 2, 9); box('#d8506c', o.x - 6, o.y - 37, 12, 8); box('#ff8aa0', o.x - 6, o.y - 37, 12, 2); box('#fff2d8', o.x - 3, o.y - 33, 6, 1); box('#ffd070', o.x + 6, o.y - 39, 2, 5) // the mailbox
          g.fillStyle = s.bag ? '#ffd070' : '#8a82c8'
          for (let i = 0; i < 28; i++) if ((i + (t >> 3)) % 4 < 2) { const a = (i / 28) * Math.PI * 2; g.fillRect(Math.round(o.x + Math.cos(a) * 34), Math.round(o.y + Math.sin(a) * 34), 2, 2) }
        } else if (o.kind === 'rock') { disc('#5a4a72', o.x, o.y, o.r); disc('#8a7a9c', o.x - 1, o.y - 1, o.r - 2); box('#6a5a84', o.x - o.r * 0.4, o.y, 3, 3); box('#6a5a84', o.x + 1, o.y - o.r * 0.5, 2, 2); box('#b0a0c0', o.x - o.r * 0.5, o.y - o.r * 0.6, 3, 1) }
        else if (o.kind === 'mail') { const b = Math.sin(t * 0.1 + o.look) * 2; box('#0e0b24', o.x - 7, o.y - 4 + b, 14, 10); box('#fff6e4', o.x - 6, o.y - 4 + b, 12, 8); box('#d8c4a8', o.x - 6, o.y - 4 + b, 12, 1); for (let i = 0; i < 4; i++) { box('#d8c4a8', o.x - 5 + i, o.y - 3 + i + b, 2, 1); box('#d8c4a8', o.x + 3 - i, o.y - 3 + i + b, 2, 1) } box('#e8506c', o.x - 1, o.y + b, 2, 2) }
        else { box('#ff7a9c', o.x - 5, o.y - 4, 4, 5); box('#ff7a9c', o.x + 1, o.y - 4, 4, 5); box('#ff7a9c', o.x - 4, o.y - 1, 8, 4); box('#ff7a9c', o.x - 2, o.y + 3, 4, 2) }
      }
      for (const z of zaps) { box('#7af0e0', z.x - 5, z.y - 1, 9, 2); box('#fff', z.x + 2, z.y - 1, 3, 2) }
      if (!s.over && (!safe || safe % 10 < 6)) {
        const f = 4 + (t % 6 < 3 ? 3 : 0) + Math.max(0, vx * 2)
        box('#ff8a4c', x - 12 - f, y - 2, f, 4); box('#ffe080', x - 12 - f / 2, y - 1, f / 2, 2)
        box('#d8506c', x - 11, y - 8, 6, 4); box('#d8506c', x - 11, y + 4, 6, 4)
        box('#f4ecdc', x - 11, y - 5, 18, 10); box('#c8bcb8', x - 11, y + 2, 18, 3); box('#d8506c', x + 7, y - 4, 3, 8); box('#d8506c', x + 10, y - 2, 3, 4)
        box('#3a3470', x - 2, y - 4, 7, 6); box('#9ad8ec', x - 1, y - 3, 5, 4); box('#fff', x, y - 3, 1, 1)
        for (let i = 0; i < s.bag; i++) box('#fff6e4', x - 16 - (i % 3) * 5, y - 9 - Math.floor(i / 3) * 4 + Math.sin(t * 0.12 + i), 4, 3)
      }
      for (const b of bits) box(b.c, b.x, b.y, 2, 2)
      if (note && t - noteAt < 60) { g.fillStyle = '#ffd070'; g.font = '12px Pixelify Sans, monospace'; g.fillText(note, Math.round(x) - 8, Math.round(y - 14 - (t - noteAt) * 0.3)) }
    },
    save: () => ({ ...s, far: Math.round(s.far) }),
    hud: () => [s.over ? 'Rocket down! Zap or tap to fly again' : `Letters ${s.bag} of 6`, `Hearts ${s.hearts}`, `Score ${s.score}`, `Best ${s.best}`],
    menu: () => [{ label: 'New flight', run: restart }],
    things: () => things,
    at: () => ({ x, y }),
  }
}
