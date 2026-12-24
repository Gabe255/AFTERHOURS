import { defaults } from '../core/store'
import { hex, lighten, mix, N, rnd, WALL, type Color, type Light, type Mat, type Raster, type Tex } from '../room/render'
import { itemById, PALETTES, wallShown } from '../room/scene'

// What the town and its shops are built from. Ids: 2-179 stand on the floor, 180 is scenery that does nothing, 200+ hangs on a wall.
export const SCENERY = 180
export const PANE = 30 // surfaces filled in live: windows that light up after dark
export const SCREEN = 40 // 40 and up: a scene's own little screens

/** What clicking does: a word the city understands, with a detail after the colon. */
export interface Thing { id: number; name: string; hint: string; act: string }
export interface Screen { w: number; h: number; paint: (g: CanvasRenderingContext2D, t: number) => void }
export interface Glow { light: Light; rgb: number[]; night?: boolean }
export interface Scene {
  name: string
  /** Light that comes from everywhere; the open air follows the time of day instead. */
  ambient: number[] | 'sky'
  build: (r: Raster) => void
  glows: Glow[]
  things: Thing[]
  screens?: Record<number, Screen>
}
export const FLAT = { edge: false, cast: false }

// 3x5 letters, five rows of three bits each
const FONT: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552',
  P: '65644', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', Y: '55222', '2': '61247', '4': '55711',
}
export const wide = (s: string, k = 1) => (s.length * 4 - 1) * k
/** Is this spot part of a letter? */
export const inked = (s: string, u: number, v: number, k = 1) => {
  const [x, y] = [Math.floor(u / k), Math.floor(v / k)]
  return u >= 0 && v >= 0 && y < 5 && x % 4 < 3 && !!(+(FONT[s[x >> 2]]?.[y] ?? 0) & (4 >> (x % 4)))
}
export const board = (s: string, w: number, h: number, ink: Color, back: Color, k = 1) => (u: number, v: number): Color =>
  inked(s, u - Math.floor((w - wide(s, k)) / 2), v - Math.floor((h - 5 * k) / 2), k) ? ink : u === 0 || v === 0 || u === w - 1 || v === h - 1 ? lighten(back, 0.25) : back

/** Put one piece down, turned as asked; draw it in its own coordinates. */
export function put(r: Raster, id: number, x: number, y: number, w: number, d: number, rot: number, draw: () => void) {
  r.current = id
  Object.assign(r, { ox: x, oy: y, spin: rot, fw: w, fd: d })
  draw()
  Object.assign(r, { ox: 0, oy: 0, spin: 0, fw: N, fd: N })
}
const { room } = defaults()
/** Furniture borrowed from the bedroom. */
export function borrow(r: Raster, id: number, item: string, x: number, y: number, rot = 0, look: { wood?: Color; rug?: Color } = {}) {
  const i = itemById(item)!
  put(r, id, x, y, i.w, i.d, rot, () => i.build(r, { wood: 0x9a5a3a, rug: 0x35607c, bed: 0x4f7a5c, curtain: 0xb8505c, led: hex(room.led), room, ...look }))
}
export const wood = (c: Color): Mat => {
  const g = (c: Color) => (u: number, v: number) => (rnd(v, Math.floor(u / 13 + rnd(v, 3) * 4)) > 0.7 ? lighten(c, -0.1) : c)
  return { top: g(lighten(c, 0.1)), left: g(c), right: g(lighten(c, -0.1)) }
}

export interface Shell { wall: Color; trim: Color; floor: (u: number, v: number) => Color; paper?: (u: number, v: number, c: Color) => Color }
export const tiles = (a: Color, b: Color, s = 14) => (u: number, v: number) => (u % s === 0 || v % s === 0 ? lighten(a, -0.25) : (Math.floor(u / s) + Math.floor(v / s)) % 2 ? a : b)
export const planks = (c: Color) => (u: number, v: number) => {
  const row = Math.floor(v / 12)
  const seg = Math.floor((u + rnd(row, 1) * 60) / 44)
  return v % 12 === 0 || Math.floor((u + 1 + rnd(row, 1) * 60) / 44) !== seg ? lighten(c, -0.35) : lighten(c, rnd(row, seg, 5) * 0.2 - 0.1)
}
export function shell(r: Raster, { wall, trim, floor, paper = (_u, _v, c) => c }: Shell) {
  r.current = 0
  r.box(0, 0, -9, N, N, 9, { top: floor, left: (_, v) => (v < 2 ? lighten(trim, 0.2) : 0x2c2750), right: (_, v) => (v < 2 ? trim : 0x231f42) }, FLAT)
  const show = wallShown(r.turn)
  const face = (c: Color) => (u: number, v: number) => {
    const z = WALL - 1 - v
    if (z < 8) return z === 7 ? lighten(trim, 0.3) : z === 0 ? lighten(trim, -0.4) : trim
    if (z > WALL - 8) return z === WALL - 8 ? lighten(trim, -0.4) : z === WALL - 6 ? lighten(trim, 0.2) : trim
    if (z > 34 && z < 38) return z === 37 ? lighten(trim, 0.25) : trim // a rail, with panels below it
    if (z < 35) return (u % 22 === 0 || u % 22 === 21) ? lighten(wall, -0.32) : lighten(wall, -0.18)
    return paper(u, v, c)
  }
  const cool = mix(wall, 0x3f5684, 0.3)
  const dull = lighten(wall, -0.45)
  const caps = { top: lighten(trim, 0.15), left: dull, right: dull, back: dull, side: dull }
  const lead = r.turn < 2 ? -5 : 0
  if (show.y0) r.box(0, -5, 0, N, 5, WALL, { ...caps, left: face(cool) }, FLAT)
  if (show.yN) r.box(0, N, 0, N, 5, WALL, { ...caps, back: face(cool) }, FLAT)
  if (show.x0) r.box(-5, lead, 0, 5, N + 5, WALL, { ...caps, right: face(wall) }, FLAT)
  if (show.xN) r.box(N, lead, 0, 5, N + 5, WALL, { ...caps, side: face(wall) }, FLAT)
}
/** Hang something on a wall: a = along it, z = up it. `tex` reads as you face it. */
export function hang(r: Raster, id: number, on: 'x0' | 'y0' | 'xN' | 'yN', a: number, z: number, w: number, h: number, tex: Tex, o = {}) {
  if (!wallShown(r.turn)[on]) return
  r.current = id
  const opts = { ...FLAT, ...o }
  if (on === 'y0') r.box(a, 0, z, w, 1, h, { left: tex }, opts)
  else if (on === 'x0') r.box(0, a, z, 1, w, h, { right: tex }, opts)
  else if (on === 'yN') r.box(a, N - 1, z, w, 1, h, { back: tex }, opts)
  else r.box(N - 1, a, z, 1, w, h, { side: tex }, opts)
}
export const framed = (w: number, h: number, art: (u: number, v: number) => Color, frame = 0x5a3428) => (u: number, v: number): Color =>
  u < 2 || v < 2 || u >= w - 2 || v >= h - 2 ? frame : art(u - 2, v - 2)

interface Person { skin?: Color; hair?: Color; top: Color; legs?: Color; apron?: Color; hat?: Color; panda?: boolean }
/** Someone who works here, facing +y before turning. Stands on 16 by 16. */
export function folk(r: Raster, id: number, x: number, y: number, rot: number, p: Person) {
  put(r, id, x, y, 16, 16, rot, () => {
    const o = { cast: false }
    const skin = p.panda ? 0xd8703c : p.skin ?? 0xe8b48c
    r.cone(8, 8, 0, 4.5, 4.5, 15, p.legs ?? 0x3a3560, undefined, o)
    r.cone(8, 8, 13, 6.5, 4.5, 16, p.top, undefined, o)
    if (p.apron) r.box(4, 14, 9, 8, 1, 14, { left: p.apron }, FLAT)
    for (const k of [1.5, 14.5]) { r.ball(k, 9, 21, 2.2, 2.6, 6, p.top, o); r.ball(k, 11, 15, 2, 2, 2, skin, o) }
    r.ball(8, 8, 36, 7, 6.5, 7, skin, o)
    if (p.panda) {
      for (const k of [2.5, 13.5]) { r.ball(k, 7, 43, 2.6, 1.6, 3, 0x7a3428, o); r.ball(k + (k < 8 ? 1.5 : -1.5), 12, 34, 2.8, 2.4, 2.6, 0xfbeee0, o) }
      r.ball(8, 14, 34.5, 2.6, 2, 2, 0xfbeee0, o)
      r.ball(8, 16, 35.5, 1.1, 1, 0.9, 0x2a1a24, o)
      r.ball(8, 0, 12, 3, 5, 4, (_, v) => (Math.floor((v + 100) / 26) % 2 ? 0x7a3428 : 0xd8703c), o)
    } else r.ball(8, 6, 38, 7.4, 6.4, 7, p.hair ?? 0x4a2c34, o)
    for (const k of [5.3, 10.7]) r.ball(k, 14, 37, 1, 1, 1.4, 0x241c34, o)
    if (p.hat) { r.cone(8, 8, 42, 6, 6, 3, p.hat, undefined, o); r.ball(8, 8, 47, 7, 7, 4, lighten(p.hat, 0.2), o) }
    r.shadow(3, 3, 10, 10, 40)
  })
}

export function counter(r: Raster, w: number, d: number, h: number, body: Color, top: Color) {
  r.box(1, 1, 0, w - 2, d - 2, h - 3, { top: body, left: (u, v) => (u % 16 === 0 || v === 2 || v > h - 7 ? lighten(body, -0.3) : u % 16 === 1 ? lighten(body, 0.15) : body), right: (u, v) => (u % 16 === 0 || v === 2 || v > h - 7 ? lighten(body, -0.4) : lighten(body, -0.1)) })
  r.box(0, 0, h - 3, w, d, 3, { top: (u, v) => (rnd(u >> 1, v >> 1) > 0.85 ? lighten(top, 0.15) : top), left: lighten(top, -0.15), right: lighten(top, -0.25) })
}
export function stool(r: Raster, id: number, x: number, y: number, c: Color) {
  put(r, id, x, y, 12, 12, 0, () => { r.cone(6, 6, 0, 4, 4, 1, 0x3a3650); r.cone(6, 6, 1, 1.2, 1.2, 14, 0x8a88a0, undefined, { cast: false }); r.cone(6, 6, 15, 5.5, 5.5, 3, lighten(c, -0.2), c); r.shadow(2, 2, 8, 8, 17) })
}
export function cafe(r: Raster, id: number, x: number, y: number, c: Color, extra: () => void) {
  put(r, id, x, y, 26, 26, 0, () => { r.cone(13, 13, 0, 6, 5, 2, 0x3a3650); r.cone(13, 13, 2, 1.6, 1.6, 17, 0x5a5674, undefined, { cast: false }); r.cone(13, 13, 19, 12, 12, 2, lighten(c, -0.25), c); r.shadow(4, 4, 18, 18, 20); extra() })
}
/** A lamp on a cord from the ceiling. */
export function pendant(r: Raster, x: number, y: number, z: number, c: Color) {
  r.current = SCENERY
  r.box(x, y, z + 8, 1, 1, WALL - z - 8, 0x2a2438, FLAT)
  r.cone(x, y, z, 6, 2.5, 8, c, undefined, { cast: false, glow: 0.4 })
  r.ball(x, y, z, 2.5, 2.5, 2.5, 0xfff0c4, { cast: false, glow: 1 })
}
export function shelves(r: Raster, w: number, h: number, rows: number, c: Color, fill: (r: Raster, z: number, row: number) => void) {
  const m = wood(c)
  r.box(0, 0, 0, w, 2, h, m)
  for (const x of [0, w - 2]) r.box(x, 0, 0, 2, 13, h, m)
  for (let i = 0; i <= rows; i++) { const z = Math.round((i * (h - 3)) / rows); r.box(0, 0, z, w, 13, 3, m, { edge: i === rows }); if (i < rows) fill(r, z + 3, i) }
}
/** A game cabinet, screen facing +y. 24 by 22. */
export function cabinet(r: Raster, id: number, x: number, y: number, rot: number, c: Color, surf: number) {
  put(r, id, x, y, 24, 22, rot, () => {
    const side = (u: number, v: number) => (Math.abs(u - v / 3) < 3 ? lighten(c, 0.35) : c)
    r.box(0, 0, 0, 24, 14, 62, { top: lighten(c, 0.2), left: 0x1d1a36, right: side, side, back: lighten(c, -0.3) })
    r.box(0, 14, 0, 24, 7, 26, { top: 0x2c2850, left: (u, v) => (u > 8 && u < 15 && v > 9 && v < 19 ? (v === 12 ? 0xffd070 : 0x15122a) : lighten(c, -0.12)), right: side, side })
    r.box(1, 14, 26, 22, 6, 2, { top: 0x4a4478, left: 0x3a3468, right: 0x3a3468 }, FLAT)
    r.box(6, 16, 28, 1, 1, 4, 0xd8d0e8, FLAT); r.ball(6.5, 16.5, 33, 1.8, 1.8, 1.8, 0xe8506c, { cast: false })
    for (const [k, col] of [[13, 0xffd070], [17, 0x6fd8c0]]) r.box(k, 16, 28, 2, 2, 1, col, { ...FLAT, glow: 0.6 })
    r.box(2, 14, 32, 20, 1, 15, { left: 0x101020 }, { ...FLAT, surf, glow: 1 })
    r.box(0, 14, 51, 24, 3, 10, { top: lighten(c, 0.3), left: (u, v) => (v < 1 || v > 8 || u < 1 || u > 22 ? lighten(c, 0.4) : rnd(u >> 1, v >> 1, id) > 0.55 ? 0xffe6a0 : lighten(c, 0.15)), right: c }, { ...FLAT, glow: 0.75 })
  })
}
export const pal = PALETTES
