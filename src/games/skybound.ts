import { dither, rnd } from '../room/render'
import { hero } from './covers'
import { LEVELS } from './levels'
import { body, fellOut, findAll, move, onThorns, PH, T, tile, touches, type Body } from './physics'
import { GH, GW, type Game, type Input, type Play } from './types'

export interface SkySave { level: number; unlocked: number; stars: Record<number, number[]>; at: { x: number; y: number } | null; done: boolean }
export const totalStars = LEVELS.reduce((n, l) => n + findAll(l.map, '*').length, 0)
export const starCount = (s: SkySave) => Object.values(s.stars).reduce((n, a) => n + a.length, 0)

const valid = (s: unknown): s is SkySave => {
  const v = s as SkySave
  return !!v && Number.isInteger(v.level) && !!LEVELS[v.level] && Number.isInteger(v.unlocked) && typeof v.stars === 'object' && v.stars !== null
}
const SKY = ['#2f2c68', '#4a3880', '#7c4a90', '#b86488', '#e88c80', '#f8bc84']
let backdrop: HTMLCanvasElement | undefined

function sky() {
  if (backdrop) return backdrop
  backdrop = Object.assign(document.createElement('canvas'), { width: GW, height: GH })
  const g = backdrop.getContext('2d')!
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    g.fillStyle = SKY[Math.max(0, Math.min(5, Math.round((y / GH) * 5.4 + dither(x, y) * 0.7)))]
    if (y < 80 && rnd(x, y, 5) > 0.997) g.fillStyle = '#e8dcf0'
    g.fillRect(x, y, 1, 1)
  }
  g.fillStyle = '#fff0c4'
  for (let y = -22; y <= 22; y++) { const w = Math.round(Math.sqrt(484 - y * y)); g.fillRect(222 - w, 112 + y, w * 2, 1) }
  return backdrop
}

export function skybound(saved: unknown, play: Play): Game {
  const s: SkySave = valid(saved) ? structuredClone(saved) : { level: 0, unlocked: 0, stars: {}, at: null, done: false }
  let map: string[]
  let me: Body
  let spawn: { x: number; y: number }
  let stars: { x: number; y: number }[]
  let slimes: { x: number; y: number; dir: number; flat: number }[]
  let cam = { x: 0, y: 0 }
  let t = 0
  let face = 1
  let dead = 0
  let won = 0
  let title = 0
  let safe: { x: number; y: number } | null = null
  let flags = new Set<string>()
  const dots: { x: number; y: number; vx: number; vy: number; life: number; c: string }[] = []
  const puff = (x: number, y: number, n: number, c: string, v = 1.4) => {
    for (let i = 0; i < n; i++) dots.push({ x, y, vx: (Math.random() - 0.5) * v * 2, vy: -Math.random() * v, life: 20 + Math.random() * 16, c })
  }

  function load(level: number, at: SkySave['at'] = null) {
    s.level = level
    map = LEVELS[level].map
    const p = findAll(map, 'P')[0]
    spawn = { x: p.x * T + 8, y: (p.y + 1) * T }
    stars = findAll(map, '*')
    slimes = findAll(map, 'e').map((e) => ({ x: e.x * T + 8, y: (e.y + 1) * T, dir: -1, flat: 0 }))
    flags = new Set()
    // Only trust a saved spot that has ground under it.
    if (at && Number.isFinite(at.x) && Number.isFinite(at.y) && '#='.includes(tile(map, Math.floor(at.x / T), Math.floor((at.y + 2) / T)))) {
      for (const c of findAll(map, 'C')) if (c.x * T <= at.x) { flags.add(`${c.x}`); spawn = { x: c.x * T + 8, y: (c.y + 1) * T } }
      me = body(at.x, at.y)
    } else me = body(spawn.x, spawn.y)
    safe = null
    dead = won = 0
    title = 130
    cam = target()
  }
  const target = () => ({
    x: Math.max(0, Math.min(map[0].length * T - GW, me.x - GW / 2 + face * 24)),
    y: Math.max(-24, Math.min(map.length * T - GH, me.y - GH * 0.6)),
  })
  const die = () => { if (dead) return; dead = 1; play('hurt'); puff(me.x, me.y - 6, 14, '#ff8a7a', 2.2) }
  load(s.level, s.at)

  return {
    step(i: Input) {
      t++
      if (title) title--
      for (const d of dots) { d.x += d.vx; d.y += d.vy; d.vy += 0.08; d.life-- }
      for (let k = dots.length - 1; k >= 0; k--) if (dots[k].life <= 0) dots.splice(k, 1)
      if (dead) {
        if (++dead > 34) { me = body(spawn.x, spawn.y); dead = 0 }
        return
      }
      if (won) {
        if (++won < 100) return
        const next = (s.level + 1) % LEVELS.length
        if (!next) s.done = true
        s.unlocked = Math.max(s.unlocked, next)
        return load(next)
      }
      const e = move(map, me, { ...i.pad, a: i.pad.a || i.pad.up })
      if (i.pad.left !== i.pad.right) face = i.pad.right ? 1 : -1
      if (e === 'jump') { play('jump'); puff(me.x, me.y, 4, '#e8dcf0', 0.7) }
      if (e === 'spring') { play('spring'); puff(me.x, me.y, 8, '#8fd0a0') }
      if (e === 'land') puff(me.x, me.y, 3, '#e8dcf0', 0.6)
      if (me.ground) safe = { x: me.x, y: me.y }

      const got = (s.stars[s.level] ??= [])
      stars.forEach((st, k) => {
        if (got.includes(k) || !touches(me, st.x, st.y)) return
        got.push(k)
        play('star', 1 + got.length * 0.06)
        puff(st.x * T + 8, st.y * T + 8, 12, '#ffe0a0')
      })
      for (const c of findAll(map, 'C')) if (!flags.has(`${c.x}`) && touches(me, c.x, c.y, 14)) {
        flags.add(`${c.x}`)
        spawn = { x: c.x * T + 8, y: (c.y + 1) * T }
        play('check')
        puff(spawn.x, spawn.y - 16, 10, '#f2b56b')
      }
      for (const m of slimes) {
        if (m.flat) { m.flat++; continue }
        const ahead = Math.floor((m.x + m.dir * 8) / T)
        const row = Math.floor((m.y - 1) / T)
        if (tile(map, ahead, row + 1) !== '#' || '#^S'.includes(tile(map, ahead, row))) m.dir *= -1
        else m.x += m.dir * 0.45
        if (Math.abs(m.x - me.x) < 10 && me.y > m.y - 11 && me.y - PH < m.y) {
          if (me.vy > 0.5 && me.y < m.y - 2) { m.flat = 1; me.vy = -5; play('stomp'); puff(m.x, m.y - 4, 8, '#a678dc') } else die()
        }
      }
      if (onThorns(map, me) || fellOut(map, me)) die()
      for (const f of findAll(map, 'F')) if (touches(me, f.x, f.y, 13)) { won = 1; safe = null; play('win'); puff(f.x * T + 8, f.y * T, 30, '#ffe0a0', 2.6) }
      const to = target()
      cam.x += (to.x - cam.x) * 0.1
      cam.y += (to.y - cam.y) * 0.08
    },

    draw(g) {
      const [cx, cy] = [Math.round(cam.x), Math.round(cam.y)]
      g.drawImage(sky(), 0, 0)
      // Two layers of drifting cloud banks
      for (let l = 0; l < 2; l++) for (let i = 0; i < 9; i++) {
        const w = 40 + rnd(i, l) * 50
        const x = ((((i * 71 + rnd(i, l, 2) * 40 - cx * (0.12 + l * 0.18) + t * 0.05 * (l + 1)) % 460) + 460) % 460) - 90
        const y = 62 + l * 44 + rnd(i, l, 4) * 40 - cy * 0.1
        g.fillStyle = l ? '#d08a98' : '#a8648e'
        g.fillRect(Math.round(x), Math.round(y), Math.round(w), 5)
        g.fillRect(Math.round(x + w * 0.2), Math.round(y - 4), Math.round(w * 0.5), 4)
        g.fillRect(Math.round(x + w * 0.35), Math.round(y - 7), Math.round(w * 0.2), 3)
      }
      const [x0, x1] = [Math.floor(cx / T), Math.floor((cx + GW) / T)]
      for (let ty = 0; ty < map.length; ty++) for (let tx = x0; tx <= x1; tx++) {
        const c = tile(map, tx, ty)
        const [x, y] = [tx * T - cx, ty * T - cy]
        if (c === '#') {
          const up = tile(map, tx, ty - 1) !== '#'
          const down = tile(map, tx, ty + 1) !== '#'
          g.fillStyle = '#4b3a72'
          const cut = (k: number) => (down ? Math.floor(rnd(tx * 4 + k, ty) * 5) : 0)
          for (let k = 0; k < 4; k++) g.fillRect(x + k * 4, y, 4, 16 - cut(k))
          g.fillStyle = '#5e4a88'
          for (let k = 0; k < 4; k++) g.fillRect(x + Math.floor(rnd(tx, ty, k) * 13), y + 4 + Math.floor(rnd(tx, ty, k + 9) * 8), 3, 2)
          g.fillStyle = '#382a5a'
          if (tile(map, tx - 1, ty) !== '#') g.fillRect(x, y, 1, 13)
          if (tile(map, tx + 1, ty) !== '#') g.fillRect(x + 15, y, 1, 13)
          if (up) {
            g.fillStyle = '#4f9a7c'
            g.fillRect(x, y, 16, 4)
            for (let k = 0; k < 4; k++) g.fillRect(x + k * 4 + 1, y + 4, 2, 1 + Math.floor(rnd(tx, k) * 3))
            g.fillStyle = '#86cc94'
            g.fillRect(x, y, 16, 2)
            if (rnd(tx, ty, 3) > 0.6) { g.fillRect(x + 5, y - 2, 1, 2); g.fillRect(x + 7, y - 3, 1, 3) }
            if (rnd(tx, ty, 4) > 0.8) { g.fillStyle = '#ffb0a8'; g.fillRect(x + 10, y - 2, 2, 2) }
          }
        } else if (c === '=') {
          g.fillStyle = '#fbe6e4'
          g.fillRect(x, y, 16, 4)
          g.fillStyle = '#e4b4c8'
          g.fillRect(x + (tile(map, tx - 1, ty) === '=' ? 0 : 2), y + 4, tile(map, tx + 1, ty) === '=' ? 16 : 12, 3)
        } else if (c === '^') {
          for (let k = 0; k < 3; k++) for (let h = 0; h < 8; h++) { g.fillStyle = h > 5 ? '#ffc0c0' : '#c04a70'; const w = h > 5 ? 1 : h > 2 ? 2 : 4; g.fillRect(x + 1 + k * 5 + ((4 - w) >> 1), y + 15 - h, w, 1) }
        } else if (c === 'S') {
          const near = Math.abs(me.x - (tx * T + 8)) < 14 && me.vy < -5
          g.fillStyle = '#f2b56b'
          g.fillRect(x + 1, y + (near ? 3 : 9), 14, 3)
          g.fillStyle = '#8a5a7a'
          g.fillRect(x + 4, y + (near ? 6 : 12), 2, near ? 10 : 4)
          g.fillRect(x + 10, y + (near ? 6 : 12), 2, near ? 10 : 4)
        } else if (c === 'C' || c === 'F') {
          const on = c === 'F' || flags.has(`${tx}`)
          g.fillStyle = '#fbe6e4'
          g.fillRect(x + 4, y - 14, 2, 30)
          g.fillStyle = c === 'F' ? '#ffe0a0' : on ? '#f2b56b' : '#8a7aa8'
          for (let k = 0; k < 11; k++) g.fillRect(x + 6 + k, y - 13 + Math.round(on ? Math.sin(t * 0.12 - k * 0.6) : k * 0.5), 1, c === 'F' ? 9 : 7)
          if (c === 'F') { g.fillStyle = '#e0708a'; for (let k = 0; k < 11; k++) if (k % 4 < 2) g.fillRect(x + 6 + k, y - 11 + Math.round(Math.sin(t * 0.12 - k * 0.6)), 1, 3) }
        }
      }
      const got = s.stars[s.level] ?? []
      stars.forEach((st, k) => {
        const [x, y] = [st.x * T + 8 - cx, st.y * T + 8 - cy + Math.round(Math.sin(t * 0.07 + st.x) * 2)]
        if (got.includes(k)) { g.fillStyle = '#ffffff55'; g.fillRect(x - 1, y - 1, 2, 2); return }
        g.fillStyle = '#c97a4c'
        for (const [dx, dy, w, h] of [[-1, -6, 2, 12], [-6, -1, 12, 2], [-3, -4, 6, 8], [-4, -3, 8, 6]]) g.fillRect(x + dx, y + dy, w, h)
        g.fillStyle = '#ffe0a0'
        for (const [dx, dy, w, h] of [[-1, -5, 2, 9], [-5, -1, 10, 2], [-2, -3, 4, 6]]) g.fillRect(x + dx, y + dy, w, h)
        if ((t + st.x * 20) % 90 < 8) { g.fillStyle = '#fff'; g.fillRect(x - 2, y - 3, 2, 2) }
      })
      for (const m of slimes) {
        if (m.flat > 24) continue
        const [x, y] = [Math.round(m.x) - cx, m.y - cy]
        const sq = m.flat ? 4 : 8 + Math.round(Math.sin(t * 0.15))
        g.fillStyle = '#5b3f96'
        g.fillRect(x - 7, y - sq, 14, sq)
        g.fillRect(x - 5, y - sq - 1, 10, 1)
        g.fillStyle = '#a678dc'
        g.fillRect(x - 6, y - sq, 12, sq - 1)
        if (!m.flat) { g.fillStyle = '#fff'; g.fillRect(x - 3 + m.dir, y - sq + 2, 2, 3); g.fillRect(x + 1 + m.dir, y - sq + 2, 2, 3); g.fillStyle = '#241c44'; g.fillRect(x - 3 + m.dir + (m.dir > 0 ? 1 : 0), y - sq + 3, 1, 2); g.fillRect(x + 1 + m.dir + (m.dir > 0 ? 1 : 0), y - sq + 3, 1, 2) }
      }
      if (!dead) hero(g, Math.round(me.x) - cx, Math.round(me.y) - cy, 1, face, !me.ground ? 3 : Math.abs(me.vx) > 0.4 ? [1, 0, 2, 0][Math.floor(t / 6) % 4] : 0, t * 0.2)
      for (const d of dots) { g.fillStyle = d.c; g.fillRect(Math.round(d.x) - cx, Math.round(d.y) - cy, 2, 2) }
    },
    save: (): SkySave => structuredClone({ ...s, at: safe ?? s.at ?? null }),
    hud: () => [title || won ? `${s.level + 1}. ${LEVELS[s.level].name}` : `Island ${s.level + 1} of ${LEVELS.length}`, won ? 'Island cleared!' : `★ ${(s.stars[s.level] ?? []).length}/${stars.length}`],
    menu: () => [
      { label: 'Restart island', run: () => { s.at = null; load(s.level) } },
      ...LEVELS.slice(0, s.unlocked + 1).map((l, i) => ({ label: `${i + 1}. ${l.name}`, run: () => { s.at = null; load(i) } })),
    ],
  }
}
