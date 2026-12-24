import { dither, rnd } from '../room/render'
import { at, BAKES, findIn, hard, near, ROWS, run, runner, T, type Runner } from './bakery'
import { GH, GW, type Game, type Input, type Play } from './types'

export interface BiscuitSave { level: number; unlocked: number; tarts: Record<number, number[]>; cookies: number; big: boolean; check: boolean; done: boolean }
export const TARTS = BAKES.length * 3
export const tartCount = (s: BiscuitSave) => Object.values(s.tarts).reduce((n, a) => n + a.length, 0)

const valid = (s: unknown): s is BiscuitSave => {
  const v = s as BiscuitSave
  return !!v && Number.isInteger(v.level) && !!BAKES[v.level] && Number.isInteger(v.unlocked) && Number.isFinite(v.cookies)
    && !!v.tarts && typeof v.tarts === 'object' && Object.values(v.tarts).every(Array.isArray)
}

const LOOKS = {
  day: { sky: ['#6fc3c8', '#8fd3cc', '#b8e2cc', '#e4eecb', '#fbe9c0'], hill: ['#8cc9a8', '#66b08e'], top: '#f6d58a', lip: '#d99a52', dirt: '#b8683e', deep: '#96502f' },
  dusk: { sky: ['#4a3a78', '#84508c', '#c8688a', '#f0907c', '#fcc88a'], hill: ['#a8587c', '#7c4270'], top: '#ffb88a', lip: '#d0685c', dirt: '#8c3f58', deep: '#6c2e4c' },
  cellar: { sky: ['#241826', '#2e1e2c', '#3a2430', '#4a2a30', '#643430'], hill: ['#4a2c34', '#38222c'], top: '#c08a68', lip: '#8a5648', dirt: '#5e3a3e', deep: '#482c34' },
  night: { sky: ['#141a40', '#1c2654', '#283a6c', '#3c5684', '#5c7c98'], hill: ['#2c4468', '#203252'], top: '#a8c8d8', lip: '#6888a8', dirt: '#46557c', deep: '#364468' },
}
const backs: Partial<Record<keyof typeof LOOKS, HTMLCanvasElement>> = {}
function backdrop(look: keyof typeof LOOKS) {
  const had = backs[look]
  if (had) return had
  const c = Object.assign(document.createElement('canvas'), { width: GW, height: GH })
  const g = c.getContext('2d')!
  const { sky } = LOOKS[look]
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    g.fillStyle = sky[Math.max(0, Math.min(4, Math.round((y / GH) * 4.4 + dither(x, y) * 0.6)))]
    if (look === 'night' && y < 100 && rnd(x, y, 5) > 0.996) g.fillStyle = '#f0ecd8'
    g.fillRect(x, y, 1, 1)
  }
  if (look !== 'cellar') {
    const [r, col] = look === 'day' ? [15, '#fff6d4'] : look === 'dusk' ? [24, '#ffe6b0'] : [17, '#f4f0dc']
    g.fillStyle = col
    for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); g.fillRect(248 - w, (look === 'dusk' ? 96 : 38) + y, w * 2, 1) }
  }
  return (backs[look] = c)
}

// ---- Pim, a red panda with a bakery to run. '.' is empty.
const HAT = ['....wwww....', '...wwwwww...', '...hhhhhh...']
const HEAD = ['.d.rrrrrr.d.', '.drrrrrrrrd.', '..rrrcwwcw..', '..rrccwkcwk.', '...rcccckc..']
const BODY = ['...raaaaa...', '..rraaaaar..', '..rraaaaar..']
const FEET = [['...dd..dd...', '...dd..dd...'], ['..dd...dd...', '..d.....dd..'], ['....dddd....', '....dd.dd...'], ['..dd..dd....', '.dd....dd...']]
const INK: Record<string, string> = { w: '#fffaf0', h: '#d8cfe0', r: '#d4623c', d: '#5a2a30', c: '#ffe4c4', k: '#2a1a2c', a: '#6fb8c8' }
export function pim(g: CanvasRenderingContext2D, x: number, y: number, s: number, face: number, leg: number, big = false, wag = 0) {
  const rows = big ? [HAT[0], HAT[1], HAT[1], HAT[1], HAT[2], ...HEAD, '...rkkkkk...', BODY[0], BODY[1], BODY[1], BODY[1], BODY[2], BODY[2], ...FEET[leg], FEET[leg][1]] : [...HAT, ...HEAD, ...BODY, ...FEET[leg]]
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 ? INK.d : INK.r
    g.fillRect(x - face * (4 + i) * s - (face < 0 ? 0 : s), y + (-5 - i * 0.7 + Math.round(Math.sin(wag + i * 0.7))) * s, s * 1.5, 3 * s)
  }
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return
    g.fillStyle = INK[ch]
    g.fillRect(x + (face > 0 ? i - 6 : 5 - i) * s, y + (j - rows.length) * s, s, s)
  }))
}

interface Foe { kind: 'e' | 'n'; x: number; y: number; vx: number; vy: number; state: 'walk' | 'curl' | 'roll' | 'flat' | 'tossed'; t: number; awake: boolean }

export function biscuit(saved: unknown, play: Play): Game {
  const s: BiscuitSave = valid(saved) ? structuredClone(saved) : { level: 0, unlocked: 0, tarts: {}, cookies: 0, big: false, check: false, done: false }
  let map: string[][]
  let me: Runner
  let tarts: { x: number; y: number }[]
  let foes: Foe[]
  let buns: { x: number; y: number; vx: number; vy: number; rise: number }[]
  const bumps = new Map<string, number>()
  let cam = { x: 0, y: 0 }
  let [t, face, dead, won, title, safe, frozen] = [0, 1, 0, 0, 0, 0, 0]
  const dots: { x: number; y: number; vx: number; vy: number; life: number; c: string; size: number }[] = []
  const burst = (x: number, y: number, n: number, c: string, v = 1.4, size = 2) => {
    for (let i = 0; i < n; i++) dots.push({ x, y, vx: (Math.random() - 0.5) * v * 2, vy: -Math.random() * v - 0.3, life: 22 + Math.random() * 16, c, size })
  }
  const tall = () => (s.big ? 22 : 13)
  const look = () => LOOKS[BAKES[s.level].look]

  function load(level: number, check = false) {
    s.level = level
    s.check = check
    map = BAKES[level].map.map((r) => [...r])
    const p = findIn(map, check ? 'C' : 'P')[0]
    me = runner(p.x * T + 8, (p.y + 1) * T)
    tarts = findIn(map, 'J')
    foes = (['e', 'n'] as const).flatMap((kind) => findIn(map, kind).map((f): Foe => ({ kind, x: f.x * T + 8, y: (f.y + 1) * T, vx: -0.5, vy: 0, state: 'walk', t: 0, awake: false })))
    buns = []
    bumps.clear()
    dead = won = frozen = 0
    safe = 60
    title = 130
    face = 1
    cam = aim()
  }
  const aim = () => ({ x: Math.max(0, Math.min(map[0].length * T - GW, me.x - GW / 2 + face * 28)), y: Math.max(-16, Math.min(ROWS * T - GH, me.y - GH * 0.62)) })
  const cookie = (x: number, y: number) => { s.cookies++; play('star', 0.8 + (s.cookies % 8) * 0.05); burst(x, y, 4, '#ffe6b0', 0.9) }
  const die = () => { if (dead) return; dead = 1; s.big = false; play('hurt'); burst(me.x, me.y - 8, 16, '#fffaf0', 2) }
  const hurt = () => {
    if (safe) return
    if (!s.big) return die()
    s.big = false
    safe = 100
    play('hurt', 1.3)
  }
  const toss = (f: Foe, dir: number) => { f.state = 'tossed'; f.vx = dir; f.vy = -3.6; play('stomp', 1.3) }

  function bump(tx: number, ty: number) {
    const c = at(map, tx, ty)
    const [x, y] = [tx * T + 8, ty * T]
    if (c === '#' || c === 'X') return play('shift', 0.7)
    bumps.set(`${tx},${ty}`, 9)
    for (const f of foes) if (f.state !== 'tossed' && f.state !== 'flat' && Math.abs(f.x - x) < 13 && Math.abs(f.y - y) < 3) toss(f, Math.sign(f.x - x) || 1)
    if (at(map, tx, ty - 1) === 'o') { map[ty - 1][tx] = '.'; cookie(x, y - 8) }
    if (c === 'B') {
      if (!s.big) return play('shift')
      map[ty][tx] = '.'
      play('stomp', 0.7)
      return burst(x, y + 8, 12, '#d8a060', 2.2, 3)
    }
    map[ty][tx] = 'X'
    if (c === 'T') { cookie(x, y - 10); dots.push({ x, y: y - 6, vx: 0, vy: -3, life: 24, c: '#d8924c', size: 6 }) }
    else { buns.push({ x, y: y + 14, vx: 0.75, vy: 0, rise: 28 }); play('spring', 0.8) }
  }
  /** Walk something along the ground; it turns at walls. Returns true when it hit one. */
  const crawl = (f: { x: number; y: number; vx: number; vy: number }, careful = false) => {
    f.vy = Math.min(5, f.vy + 0.35)
    const wall = hard(at(map, Math.floor((f.x + f.vx + Math.sign(f.vx) * 6) / T), Math.floor((f.y - 5) / T)))
    if (wall) f.vx *= -1
    else f.x += f.vx
    f.y += f.vy
    const row = Math.floor(f.y / T)
    const under = at(map, Math.floor(f.x / T), row)
    if (f.vy >= 0 && (hard(under) || (under === '=' && f.y - f.vy <= row * T + 0.01))) {
      f.y = row * T
      f.vy = 0
      if (careful && !hard(at(map, Math.floor((f.x + Math.sign(f.vx) * 8) / T), row))) f.vx *= -1
    }
    return wall
  }
  load(s.level, s.check === true)

  return {
    step(i: Input) {
      t++
      if (title) title--
      if (safe) safe--
      for (const d of dots) { d.x += d.vx; d.y += d.vy; d.vy += 0.12; d.life-- }
      for (let k = dots.length - 1; k >= 0; k--) if (dots[k].life <= 0) dots.splice(k, 1)
      for (const [k, v] of bumps) if (v > 1) bumps.set(k, v - 1); else bumps.delete(k)
      if (dead) { if (++dead > 50) load(s.level, s.check); return }
      if (won) {
        if (++won < 120) return
        const next = (s.level + 1) % BAKES.length
        if (!next) s.done = true
        s.unlocked = Math.max(s.unlocked, next)
        return load(next)
      }
      if (frozen) { frozen--; return }

      const did = run(map, me, i.pad, tall())
      if (i.pad.left !== i.pad.right) face = i.pad.right ? 1 : -1
      if (did.jump) play('jump', s.big ? 0.8 : 1)
      if (did.bounce) { play('spring'); burst(me.x, me.y, 8, '#e0708a') }
      if (did.bump) bump(...did.bump)
      if (me.ground && Math.abs(me.vx) > 2.2 && t % 6 === 0) burst(me.x - face * 5, me.y, 1, '#fff2d8', 0.5)

      for (let ty = Math.floor((me.y - tall()) / T) - 1; ty <= Math.floor(me.y / T); ty++) for (let tx = Math.floor(me.x / T) - 1; tx <= Math.floor(me.x / T) + 1; tx++) {
        const c = at(map, tx, ty)
        if (!'oJCF'.includes(c) || !near(me, tx, ty, tall())) continue
        const [x, y] = [tx * T + 8, ty * T + 8]
        if (c === 'o') { map[ty][tx] = '.'; cookie(x, y) }
        if (c === 'J') {
          const got = (s.tarts[s.level] ??= [])
          const k = tarts.findIndex((q) => q.x === tx && q.y === ty)
          map[ty][tx] = '.'
          if (!got.includes(k)) got.push(k)
          play('check', 1.3)
          burst(x, y, 16, '#ff7a94', 2)
        }
        if (c === 'C' && !s.check) { s.check = true; play('check'); burst(x, y - 6, 12, '#f2b56b') }
        if (c === 'F') { won = 1; play('win'); burst(x, y - 10, 34, '#ffe6b0', 2.8); return }
      }

      for (const b of buns) {
        if (b.rise) { b.y -= 0.5; b.rise--; if (!b.rise) b.y = Math.floor(b.y / T) * T; continue }
        crawl(b)
        if (Math.abs(b.x - me.x) < 12 && b.y > me.y - tall() && b.y - 12 < me.y) {
          b.y = 9999
          play('clear')
          burst(me.x, me.y - 12, 14, '#fff2d8', 1.8)
          if (s.big) for (let k = 0; k < 5; k++) s.cookies++
          else { s.big = true; frozen = 14 }
        }
      }
      buns = buns.filter((b) => b.y < ROWS * T + 40)

      for (const f of foes) {
        f.t++
        if (f.state === 'flat') continue
        if (f.state === 'tossed') { f.x += f.vx; f.y += f.vy; f.vy += 0.25; continue }
        if (!f.awake) { if (Math.abs(f.x - me.x) < 210) f.awake = true; else continue }
        if (f.state === 'roll') {
          if (crawl(f)) play('shift', 0.6)
          for (const o of foes) if (o !== f && o.awake && (o.state === 'walk' || o.state === 'curl') && Math.abs(o.x - f.x) < 12 && Math.abs(o.y - f.y) < 12) { toss(o, Math.sign(f.vx) * 1.4); s.cookies++ }
        } else if (f.state === 'walk') crawl(f, f.kind === 'n')
        else if (f.t > 330) { f.state = 'walk'; f.vx = f.x > me.x ? -0.5 : 0.5 } else { f.vx = 0; crawl(f) }

        if (Math.abs(f.x - me.x) > 11 || me.y < f.y - 12 || me.y - tall() > f.y) continue
        const above = me.vy > 0.3 && me.y < f.y - 3
        if (f.state === 'curl' && f.t > 8) {
          f.state = 'roll'
          f.t = 0
          f.vx = (me.x < f.x ? 1 : -1) * 3.1
          play('stomp', 1.5)
          if (above) me.vy = -3.4
        } else if (above) {
          me.vy = i.pad.a ? -6 : -4
          me.coyote = 0
          f.t = 0
          play('stomp')
          if (f.kind === 'e') { f.state = 'flat'; burst(f.x, f.y - 4, 8, '#6a4038') } else { f.state = 'curl'; f.vx = 0 }
        } else if (f.state === 'walk' || (f.state === 'roll' && f.t > 14)) hurt()
        if (dead) return
      }
      foes = foes.filter((f) => f.y < ROWS * T + 60 && !(f.state === 'flat' && f.t > 28))

      if (me.y > ROWS * T + 24) die()
      const to = aim()
      cam.x += (to.x - cam.x) * 0.11
      cam.y += (to.y - cam.y) * 0.08
    },

    draw(g) {
      const l = look()
      const kind = BAKES[s.level].look
      const [cx, cy] = [Math.round(cam.x), Math.round(cam.y)]
      g.drawImage(backdrop(kind), 0, 0)
      // Far things: rolling hills with mills on them, or shelves of glowing ovens underground
      for (let layer = 0; layer < 2; layer++) {
        const off = cx * (0.15 + layer * 0.2)
        g.fillStyle = l.hill[layer]
        if (kind === 'cellar') {
          for (let k = -1; k < 5; k++) {
            const x = Math.round(k * 96 - (off % 96))
            g.fillStyle = l.hill[layer]
            g.fillRect(x + layer * 40, 58 + layer * 24, 44, 130)
            g.fillStyle = Math.sin(t * 0.08 + k + layer) > 0 ? '#f08a48' : '#d86a3c'
            g.fillRect(x + layer * 40 + 12, 92 + layer * 24, 20, 12)
          }
          continue
        }
        for (let x = 0; x < GW; x++) {
          const u = x + off
          const h = 44 - layer * 14 + Math.sin(u * 0.021 + layer * 2) * 14 + Math.sin(u * 0.047) * 5
          g.fillRect(x, Math.round(GH - h - 22 - cy * 0.1), 1, GH)
        }
        if (!layer) for (let k = 0; k < 4; k++) {
          const x = Math.round((((k * 150 - off) % 600) + 600) % 600) - 60
          const y = Math.round(94 - cy * 0.1 + Math.sin(k * 3.15) * 6)
          g.fillRect(x - 6, y, 12, 40)
          g.fillRect(x - 4, y - 4, 8, 4)
          for (let a = 0; a < 4; a++) for (let q = 2; q < 17; q++) { const w = t * 0.012 + (a * Math.PI) / 2; g.fillRect(Math.round(x + Math.cos(w) * q), Math.round(y + Math.sin(w) * q), 2, 2) }
        }
      }

      for (const b of buns) {
        const [x, y] = [Math.round(b.x) - cx, Math.round(b.y) - cy]
        g.fillStyle = '#a85a30'; g.fillRect(x - 7, y - 8, 14, 8); g.fillRect(x - 5, y - 11, 10, 3)
        g.fillStyle = '#f0b060'; g.fillRect(x - 6, y - 8, 12, 6); g.fillRect(x - 4, y - 10, 8, 2)
        g.fillStyle = '#fff2d8'; g.fillRect(x - 3, y - 9, 6, 2); g.fillRect(x - 1, y - 7, 2, 2)
      }
      for (let ty = 0; ty < ROWS; ty++) for (let tx = Math.floor(cx / T); tx <= Math.floor((cx + GW) / T); tx++) {
        const c = at(map, tx, ty)
        if ('.Pen'.includes(c)) continue
        const x = tx * T - cx
        const y = ty * T - cy - Math.round(Math.sin(((bumps.get(`${tx},${ty}`) ?? 0) / 9) * Math.PI) * 6)
        const box = (col: string, a: number, b: number, w: number, h: number) => { g.fillStyle = col; g.fillRect(x + a, y + b, w, h) }
        if (c === '#') {
          const [up, lt, rt] = [at(map, tx, ty - 1) !== '#', at(map, tx - 1, ty) !== '#', at(map, tx + 1, ty) !== '#']
          box(l.dirt, 0, 0, 16, 16)
          // Baked brick, laid in courses
          for (let r = 0; r < 2; r++) { box(l.deep, 0, r * 8 + 7, 16, 1); box(l.deep, (ty + r) % 2 ? 4 : 12, r * 8, 1, 7) }
          if (lt) box(l.deep, 0, 0, 1, 16)
          if (rt) box(l.deep, 15, 0, 1, 16)
          if (up) { box(l.lip, 0, 0, 16, 6); box(l.top, 0, 0, 16, 4); for (let k = 0; k < 4; k++) box(l.top, k * 4 + 1, 4, 2, Math.floor(rnd(tx, k) * 4)) }
        } else if (c === 'B') {
          box('#7a4a34', 0, 0, 16, 16); box('#d8a060', 1, 1, 14, 14); box('#b87c48', 1, 5, 14, 1); box('#b87c48', 1, 10, 14, 1); box('#f0c484', 1, 1, 14, 1); box('#7a4a34', 3, 2, 1, 2); box('#7a4a34', 12, 12, 1, 2)
        } else if (c === 'T' || c === 'U') {
          const shine = (t + tx * 5) % 110 < 14
          box('#204a5c', 1, 0, 14, 16); box('#204a5c', 0, 1, 16, 14); box(shine ? '#7ad0d4' : '#4aa8b4', 1, 1, 14, 14); box('#a8e4dc', 2, 1, 12, 1); box('#2f7f90', 1, 13, 14, 2)
          box('#fff2d8', 5, 4, 6, 7); box('#fff2d8', 4, 5, 8, 5); box('#a85a30', 6, 6, 1, 1); box('#a85a30', 9, 5, 1, 1); box('#a85a30', 8, 8, 1, 1)
        } else if (c === 'X') { box('#4a4460', 1, 0, 14, 16); box('#4a4460', 0, 1, 16, 14); box('#7a7490', 1, 1, 14, 14); box('#5e5878', 4, 4, 8, 8) }
        else if (c === '=') { box('#fff2d8', 0, 0, 16, 3); box('#e0708a', tx % 2 ? 0 : 8, 0, 8, 3); box('#0003', 0, 3, 16, 1); box('#c8a878', 2, 3, 1, 3); box('#c8a878', 13, 3, 1, 3) }
        else if (c === 'o') {
          const w = [10, 8, 4, 8][Math.floor(t / 9 + tx) % 4]
          box('#a85a30', 8 - w / 2, 3, w, 10); box('#e0a058', 9 - w / 2, 4, Math.max(1, w - 2), 8)
          if (w > 6) { box('#5a2a30', 6, 5, 2, 2); box('#5a2a30', 9, 8, 2, 2) }
        } else if (c === 'J') {
          const b = Math.round(Math.sin(t * 0.07) * 1.5)
          const had = (s.tarts[s.level] ?? []).includes(tarts.findIndex((q) => q.x === tx && q.y === ty))
          g.globalAlpha = had ? 0.45 : 1
          box('#a85a30', 1, 5 + b, 14, 8); box('#f0b868', 2, 4 + b, 12, 7); box('#d83c60', 4, 3 + b, 8, 6); box('#ff9ab0', 5, 4 + b, 2, 2); box('#fff2d8', 3, 11 + b, 1, 2); box('#fff2d8', 8, 11 + b, 1, 2)
          g.globalAlpha = 1
        } else if (c === 'S') {
          const low = Math.abs(me.x - x - cx - 8) < 14 && me.vy < -5
          box('#6a2440', 1, 6, 14, 10); box('#d83c60', 2, 7, 12, 8); box('#ff9ab0', 3, 8, 2, 5); box('#fff2d8', 1, low ? 1 : 4, 14, 3); box('#e0708a', 3, low ? 1 : 4, 2, 3); box('#e0708a', 9, low ? 1 : 4, 2, 3)
        } else if (c === 'C') {
          box('#5a2a30', 7, -12, 2, 28); box('#7a4a34', 1, -12, 14, 9); box(s.check ? '#f2b56b' : '#c8bcd0', 2, -11, 12, 7); box('#5a2a30', 4, -9, 8, 1); box('#5a2a30', 5, -7, 6, 1)
        } else if (c === 'F') {
          // The bakery: lit window, striped awning, open door
          box('#7a4a34', -26, -36, 60, 52); box('#f4dcb4', -24, -34, 56, 50)
          for (let k = 0; k < 8; k++) { box(k % 2 ? '#fffaf0' : '#d8584c', -28 + k * 8, -28, 8, 9); box(k % 2 ? '#e4d8d0' : '#a83c40', -28 + k * 8, -19, 8, 2) }
          box('#a83c40', -30, -42, 68, 8); box('#d8584c', -24, -48, 56, 6)
          box('#5a2a30', 0, -12, 18, 28); box('#ffd884', 2, -10, 14, 26)
          box('#5a2a30', -20, -12, 16, 14); box('#ffe6a8', -19, -11, 14, 12); box('#c87a3c', -17, -4, 4, 3); box('#c87a3c', -11, -4, 4, 3)
        }
      }

      for (const f of foes) {
        const [x, y] = [Math.round(f.x) - cx, Math.round(f.y) - cy]
        if (x < -20 || x > GW + 20) continue
        const d = f.vx > 0 ? 1 : -1
        const box = (col: string, a: number, b: number, w: number, h: number) => { g.fillStyle = col; g.fillRect(x + (d > 0 ? a : -a - w), y + (f.state === 'tossed' ? -b - h - 13 : b), w, h) }
        if (f.kind === 'e') {
          if (f.state === 'flat') { box('#3a2028', -7, -4, 14, 4); box('#7a4a40', -6, -4, 12, 2); continue }
          const st = Math.floor(f.t / 8) % 2
          box('#e8b070', -6 + st, -2, 5, 2); box('#e8b070', 1 + st, -2, 5, 2)
          box('#3a2028', -7, -10, 14, 8); box('#3a2028', -5, -12, 10, 2); box('#7a4a40', -6, -10, 12, 6); box('#9a6450', -4, -11, 7, 2)
          box('#fffaf0', 0, -8, 2, 3); box('#fffaf0', 4, -8, 2, 3); box('#2a1a2c', 1, -7, 1, 2); box('#2a1a2c', 5, -7, 1, 2); box('#2a1a2c', 0, -9, 2, 1); box('#2a1a2c', 4, -9, 2, 1)
        } else {
          const curled = f.state !== 'walk'
          if (!curled) { box('#ffe4c4', -8, -3, 16, 3); box('#ffe4c4', 5, -9, 3, 7); box('#2a1a2c', 7, -8, 1, 2); box('#ffe4c4', 5, -11, 1, 2) }
          const shake = f.state === 'curl' && f.t > 250 ? (f.t % 4 < 2 ? 1 : 0) : 0
          const y0 = curled ? 0 : -2
          box('#7a3c28', -7 + shake, y0 - 10, 12, 10); box('#7a3c28', -5 + shake, y0 - 12, 8, 12)
          box('#e0a058', -6 + shake, y0 - 10, 10, 9); box('#e0a058', -4 + shake, y0 - 11, 6, 1)
          const spin = f.state === 'roll' ? Math.floor(f.t / 3) % 2 : 0
          box('#a85a30', -4 + spin, y0 - 8, 6, 1); box('#a85a30', 1, y0 - 8, 1, 5); box('#a85a30', -4, y0 - 4, 5, 1); box('#a85a30', -4 + spin, y0 - 6, 1, 3); box('#fffaf0', -3, y0 - 11, 3, 1)
        }
      }
      const leg = !me.ground ? 3 : Math.abs(me.vx) > 0.25 ? [1, 0, 2, 0][Math.floor((t * Math.max(0.6, Math.abs(me.vx) / 1.6)) / 5) % 4] : 0
      const big = frozen ? Math.floor(frozen / 3) % 2 === 0 : s.big
      if (!dead && !won && (!safe || title > 60 || safe % 6 < 4)) pim(g, Math.round(me.x) - cx, Math.round(me.y) - cy, 1, face, leg, big, t * 0.12)
      for (const d of dots) { g.fillStyle = d.c; g.fillRect(Math.round(d.x - d.size / 2) - cx, Math.round(d.y) - cy, d.size, d.size) }
    },
    save: () => structuredClone(s),
    hud: () => [title || won ? `${s.level + 1}. ${BAKES[s.level].name}` : `Street ${s.level + 1} of ${BAKES.length}`, won ? 'Fresh from the oven!' : `Cookies ${s.cookies}`, `Tarts ${(s.tarts[s.level] ?? []).length}/3`],
    menu: () => [
      { label: 'Restart street', run: () => load(s.level) },
      ...BAKES.slice(0, s.unlocked + 1).map((b, i) => ({ label: `${i + 1}. ${b.name}`, run: () => load(i) })),
    ],
  }
}
