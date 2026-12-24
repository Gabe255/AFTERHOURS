import { STATIONS } from '../core/audio'
import type { GameId } from '../core/store'
import { cover } from '../games/covers'
import { BOOKS } from '../room/books'
import { hex, lighten, N, rnd, type Color, type Raster } from '../room/render'
import { board, borrow, cabinet, cafe, counter, FLAT, folk, framed, hang, PANE, pendant, planks, put, SCENERY, SCREEN, shell, shelves, stool, tiles, type Glow, type Scene, type Thing } from './kit'

export type PlaceId = 'town' | 'bakery' | 'arcade' | 'books' | 'noodles' | 'records' | 'cinema'
const point = (x: number, y: number, z: number, reach: number, rgb: number[], night = false): Glow => ({ light: { kind: 'point', x, y, z, reach }, rgb, night })
const ALL = { u0: -Infinity, u1: Infinity, z0: -Infinity, z1: Infinity }
const WARM = [1.7, 1.15, 0.62]

// ---- The town: nine little plots with roads between them
const ROADS = [[46, 65], [111, 130]]
const onRoad = (a: number) => ROADS.findIndex(([p, q]) => a >= p && a < q)
const ground = (u: number, v: number): Color => {
  const [a, b] = [onRoad(u), onRoad(v)]
  if (a >= 0 || b >= 0) {
    if (a >= 0 && b >= 0) return rnd(u, v) > 0.9 ? 0x625e78 : 0x5a566e
    const [across, along] = a >= 0 ? [u - ROADS[a][0], v] : [v - ROADS[b][0], u]
    const gap = [46, 65, 111, 130].map((e) => (e === 46 || e === 111 ? e - along : along - e + 1)).filter((d) => d > 0).sort((p, q) => p - q)[0] ?? 99
    if (across < 1 || across > 17) return 0xcabdb8
    if (gap > 2 && gap < 8 && across % 4 < 2) return 0xe6dfe0 // crossing
    if (across === 9 && gap > 10 && along % 8 < 4) return 0xe8d49a
    return rnd(u, v) > 0.9 ? 0x625e78 : 0x5a566e
  }
  const [px, py] = [u < 46 ? 0 : u < 111 ? 1 : 2, v < 46 ? 0 : v < 111 ? 1 : 2]
  if (px === 1 && py === 1) {
    const [x, y] = [u - 88, v - 88]
    if (Math.max(Math.abs(x), Math.abs(y)) > 19) return (u + v) % 6 === 0 ? 0xa8969a : 0xb8a8a6
    if (Math.abs(Math.abs(x) - Math.abs(y)) < 3 || Math.hypot(x, y) < 11) return rnd(u, v) > 0.7 ? 0xd8c09a : 0xe0cca6
    return rnd(u, v) > 0.75 ? 0x7cb070 : rnd(u, v, 2) > 0.97 ? 0xffd0e0 : 0x6aa064
  }
  return u % 7 === 0 || v % 7 === 0 ? 0xa8969a : rnd(u >> 3, v >> 3) > 0.7 ? 0xc0b0ac : 0xb8a8a6
}

interface House { wall: Color; dark: Color; roof: Color; sign: string; ink: Color; back: Color; awning?: [Color, Color]; boards?: boolean }
/** A shop with a front on every side, so it looks right however you turn the town. */
function house(r: Raster, id: number, x: number, y: number, w: number, h: number, c: House, more?: () => void) {
  put(r, id, x, y, w, w, 0, () => {
    const brick = (shade: number) => (u: number, v: number) => (c.boards ? v % 4 === 3 : v % 3 === 2 || (u + (Math.floor(v / 3) % 2) * 3) % 6 === 0) ? lighten(c.dark, shade) : lighten(c.wall, shade)
    r.box(0, 0, 0, w, w, h, { top: (u, v) => (rnd(u, v) > 0.8 ? lighten(c.roof, 0.08) : c.roof), left: brick(0), right: brick(-0.1), back: brick(0), side: brick(-0.1) })
    // Parapet
    for (const [a, b, q, d] of [[-1, -1, w + 2, 2], [-1, w - 1, w + 2, 2], [-1, -1, 2, w + 2], [w - 1, -1, 2, w + 2]]) r.box(a, b, h, q, d, 3, lighten(c.wall, 0.3), { cast: false })
    /** A flat patch on one side, u from its left as you face it. */
    const on = (s: number, u: number, z: number, ww: number, hh: number, tex: Color | ((u: number, v: number) => Color), o = {}, out = 0) => {
      const opts = { ...FLAT, ...o }
      if (s === 0) r.box(u, w + out, z, ww, 1, hh, { left: tex }, opts)
      else if (s === 1) r.box(w + out, w - u - ww, z, 1, ww, hh, { right: tex }, opts)
      else if (s === 2) r.box(w - u - ww, -1 - out, z, ww, 1, hh, { back: tex }, opts)
      else r.box(-1 - out, u, z, 1, ww, hh, { side: tex }, opts)
    }
    for (let s = 0; s < 4; s++) {
      on(s, 4, 0, 9, 14, (u, v) => (u < 1 || u > 7 || v < 1 ? 0x2a1e2c : u === 6 && v === 8 ? 0xf2c46b : lighten(c.ink, -0.45)))
      on(s, 6, 6, 5, 6, 0xffffff, { surf: PANE }, 0.5)
      on(s, 15, 3, w - 19, 12, 0x2a1e2c)
      on(s, 16, 4, w - 21, 10, 0xffffff, { surf: PANE + 1 }, 0.5)
      for (let z = 28; z < h - 8; z += 13) for (let u = 4; u + 6 < w - 1; u += 10) {
        on(s, u - 1, z - 1, 8, 10, 0xf2e6d2)
        on(s, u, z, 6, 8, 0xffffff, { surf: PANE + ((u * 3 + z + s * 5 + id) % 4 ? 0 : 2) }, 0.5)
      }
      const sw = Math.min(w, c.sign.length * 4 + 5)
      on(s, Math.floor((w - sw) / 2), 18, sw, 9, board(c.sign, sw, 9, c.ink, c.back), { glow: 0.55 }, 1)
    }
    if (c.awning) {
      const [p, q] = c.awning
      const stripe = (u: number) => (Math.floor(u / 3) % 2 ? p : q)
      const m = { left: stripe, right: stripe }
      for (let k = 0; k < 4; k++) {
        r.box(14, w + k, 16 - k, w - 17, 1, 2, { ...m, top: (u) => stripe(u) }, FLAT); r.box(14, -1 - k, 16 - k, w - 17, 1, 2, { ...m, top: (u) => stripe(u) }, FLAT)
        r.box(w + k, 3, 16 - k, 1, w - 17, 2, { ...m, top: (_, v) => stripe(v) }, FLAT); r.box(-1 - k, 3, 16 - k, 1, w - 17, 2, { ...m, top: (_, v) => stripe(v) }, FLAT)
      }
    }
    more?.()
  })
}
const tree = (r: Raster, x: number, y: number, s = 1, c = 0x4f9068) => {
  r.current = SCENERY
  r.cone(x, y, 0, 1.6, 1.2, 9 * s, 0x6a4838)
  const leaf = (k: number) => (u: number, v: number) => (rnd(u >> 4, v >> 4, k) > 0.6 ? lighten(c, 0.18) : c)
  r.ball(x, y, 14 * s, 6 * s, 6 * s, 6 * s, leaf(1), { cast: false }); r.ball(x + 2, y - 2, 20 * s, 4.5 * s, 4.5 * s, 5 * s, leaf(2), { cast: false })
  r.shadow(x - 4, y - 4, 8, 8, 22 * s)
}
const LAMPS: [number, number][] = [[43, 68], [68, 43], [108, 43], [133, 68], [43, 108], [68, 133], [108, 133], [133, 108]]

const town: Scene = {
  name: 'Town', ambient: 'sky',
  build(r) {
    r.current = 0
    r.box(0, 0, -9, N, N, 9, { top: ground, left: (_, v) => (v < 2 ? 0xa8969a : v < 4 ? 0x5a4a58 : 0x6a5048), right: (_, v) => (v < 2 ? 0x988890 : v < 4 ? 0x4c3e4c : 0x584038) }, FLAT)
    house(r, 2, 7, 7, 33, 72, { wall: 0xa85a4c, dark: 0x8a4440, roof: 0x5a5470, sign: 'NO 24', ink: 0xf6e4c4, back: 0x5a3a3c }, () => { // home, with its water tank
      for (const [a, b] of [[8, 8], [14, 8], [8, 14], [14, 14]]) r.box(a, b, 72, 1, 1, 6, 0x3a3450, FLAT)
      r.cone(11.5, 11.5, 78, 6, 6, 9, 0x8a6a58, 0x6a4e44); r.cone(11.5, 11.5, 87, 6.5, 0.5, 4, 0x5a5470)
      r.box(22, 18, 72, 7, 9, 5, 0xc8c0cc)
      for (const [a, b, col] of [[20, 5, 0xe0708a], [24, 6, 0xffd070], [27, 5, 0x8fa8e0]]) { r.cone(a, b, 72, 1.8, 2, 3, 0xc97a5c); r.ball(a, b, 77, 2, 2, 2, col, { cast: false }) }
    })
    house(r, 3, 72, 6, 32, 40, { wall: 0x6a5488, dark: 0x544070, roof: 0x3a3258, sign: 'RECORDS', ink: 0x8ae0f0, back: 0x2a2050 }, () => { // a record the size of a car
      r.box(8, 15, 40, 16, 2, 3, 0x3a3450)
      r.box(6, 15, 42, 20, 2, 20, { left: (u, v) => { const d = Math.hypot(u - 9.5, v - 9.5); return d > 10 ? -1 : d < 1.5 ? 0xffffff : d < 4 ? 0xff7ab8 : d % 2.4 < 0.8 ? 0x4a4470 : 0x1c1a34 }, back: (u, v) => { const d = Math.hypot(u - 9.5, v - 9.5); return d > 10 ? -1 : d < 1.5 ? 0xffffff : d < 4 ? 0xff7ab8 : d % 2.4 < 0.8 ? 0x4a4470 : 0x1c1a34 } }, { ...FLAT, glow: 0.3 })
    })
    house(r, 4, 137, 6, 32, 46, { wall: 0x4f7a6c, dark: 0x3c6258, roof: 0x6a4438, sign: 'BOOKS', ink: 0xf6e4b8, back: 0x2c4a42, boards: true, awning: [0x3c6258, 0xf6e4c4] }, () => { // an open book on the roof
      r.box(5, 10, 46, 11, 14, 3, { top: (u, v) => (v % 3 === 1 && u > 1 && u < 9 ? 0xb8a898 : 0xfff6e4), left: 0xe6dcc4, right: 0xc8584c }); r.box(16, 10, 46, 11, 14, 3, { top: (u, v) => (v % 3 === 1 && u > 1 && u < 9 ? 0xb8a898 : 0xfff6e4), left: 0xe6dcc4, right: 0xc8584c })
    })
    house(r, 5, 6, 72, 32, 44, { wall: 0x3c3670, dark: 0x2c2858, roof: 0x26224a, sign: 'ARCADE', ink: 0xff7ab8, back: 0x1a1638 }, () => { // a joystick
      r.box(8, 8, 44, 16, 16, 4, 0x1c1836); r.cone(16, 16, 48, 1.5, 1.5, 11, 0xd8d0e8); r.ball(16, 16, 61, 4.5, 4.5, 4.5, 0xff4a6c, { glow: 0.35 })
      for (const [a, b] of [[10, 21], [20, 21]]) r.cone(a, b, 48, 1.8, 1.8, 1, 0xffd070, undefined, { glow: 0.6 })
    })
    house(r, 6, 137, 72, 32, 32, { wall: 0xe8c8a0, dark: 0xd0a880, roof: 0xc8584c, sign: 'BAKERY', ink: 0xffe6a8, back: 0x7a3c34, awning: [0xd8584c, 0xfff4e0] }, () => { // a cupcake
      r.cone(16, 16, 32, 7, 10, 8, 0xd89a50, 0xffb0c8); r.ball(16, 16, 42, 10, 10, 5, 0xffb0c8); r.ball(16, 16, 47, 6.5, 6.5, 4.5, 0xffd0dc); r.ball(16, 16, 53, 2.6, 2.6, 2.6, 0xe83c50)
      r.box(25, 4, 32, 4, 4, 10, 0xa86a50)
    })
    house(r, 7, 5, 137, 34, 42, { wall: 0xb8707c, dark: 0x985460, roof: 0x5a3448, sign: 'CINEMA', ink: 0xffe080, back: 0x2a1e2c }, () => { // a film camera and a strip
      r.box(8, 13, 42, 15, 8, 11, 0x2c2946); r.box(23, 15, 45, 5, 4, 5, 0x5a5674)
      for (const a of [11, 20]) r.box(a - 5, 15, 53, 11, 2, 11, { left: (u, v) => { const d = Math.hypot(u - 5, v - 5); return d > 5.4 ? -1 : d < 1.5 || (d > 2.4 && d < 4 && (Math.abs(u - 5) < 1 || Math.abs(v - 5) < 1)) ? 0x2c2946 : 0xffd070 }, back: (u, v) => (Math.hypot(u - 5, v - 5) > 5.4 ? -1 : 0xffd070) }, FLAT)
    })
    house(r, 8, 72, 137, 32, 30, { wall: 0x8a4a4c, dark: 0x6c363c, roof: 0x4a3040, sign: 'NOODLES', ink: 0xfff0d8, back: 0xb03c40, boards: true, awning: [0xc8504c, 0xa83c40] }, () => { // a bowl, with steam added live
      r.cone(16, 16, 30, 6, 12, 9, 0xe8503c, 0xffe0a0); r.cone(16, 16, 38, 12, 12, 1, 0xfff0d8, 0xf6cf88)
      r.ball(12, 18, 39, 3, 3, 1.6, 0xfffaf0); r.ball(12, 18, 40, 1.4, 1.4, 1.2, 0xf08a2c); r.box(17, 12, 39, 6, 4, 1, 0x3f8a5c, FLAT)
      for (let i = 0; i < 16; i++) { r.box(18 + (i >> 1), 20 - (i >> 1), 40 + i, 1, 1, 1, 0x7a4a34, FLAT); r.box(21 + (i >> 1), 21 - (i >> 1), 40 + i, 1, 1, 1, 0x7a4a34, FLAT) }
    })
    // The square: a fountain, a bench, a pond and trees
    put(r, 9, 77, 77, 22, 22, 0, () => { r.cone(11, 11, 0, 10, 10, 4, 0xa8a0b0, 0xc8c0cc); r.cone(11, 11, 3, 8.4, 8.4, 1, 0x6fb0d0, 0x7cc0dc); r.cone(11, 11, 4, 1.6, 1.6, 8, 0xc8c0cc); r.cone(11, 11, 12, 2, 5, 2, 0xa8a0b0, 0x8fd0e4) })
    put(r, 10, 70, 100, 13, 9, 0, () => { r.cone(6.5, 4.5, -0.5, 4.8, 4.8, 1, 0x5a94b4, 0x6fb0d0) })
    put(r, 11, 94, 70, 12, 5, 0, () => { r.box(0, 1, 3, 12, 4, 1, 0xa8704e); r.box(0, 0, 4, 12, 1, 4, 0x8a5a40); for (const k of [1, 10]) r.box(k, 1, 0, 1, 3, 3, 0x3a3a48) })
    tree(r, 74, 74); tree(r, 103, 90, 1.1, 0x5f9c60); tree(r, 88, 104, 0.9, 0xd88a5c); tree(r, 104, 104, 0.8)
    // The low corner: a bus stop and a drinks machine
    put(r, 12, 137, 140, 30, 10, 0, () => { for (const [a, b] of [[1, 1], [28, 1], [1, 8], [28, 8]]) r.box(a, b, 0, 1, 1, 18, 0x5a6484, FLAT); r.box(0, 0, 18, 30, 10, 2, 0x6a7ca8); r.box(2, 1, 5, 26, 1, 11, { left: 0xa8c8d8, back: 0xa8c8d8 }, FLAT); r.box(4, 3, 4, 18, 3, 1, 0xa8704e); r.box(24, 9, 10, 5, 1, 7, { left: board('B', 5, 7, 0x3a4468, 0xffd070), back: 0xffd070 }, { ...FLAT, glow: 0.4 }) })
    put(r, 13, 155, 156, 10, 9, 0, () => r.box(0, 0, 0, 10, 9, 20, { top: 0xf0ecf6, right: 0xd8506c, back: 0xd8506c, side: 0xd8506c, left: (u, v) => (v < 4 ? 0xd8506c : u > 0 && u < 9 && v < 14 ? (v % 4 === 1 || u % 3 === 0 ? 0xe8f4ff : [0x5cc8f0, 0xff7a9c, 0xffd070][(u + v) % 3]) : 0xc8c0d0) }, { glow: 0.35 }))
    tree(r, 142, 166, 0.9, 0xe0a0b4)
    r.current = SCENERY
    for (const [x, y] of LAMPS) { r.box(x, y, 0, 1, 1, 17, 0x3a3650, FLAT); r.box(x - 1, y - 1, 17, 3, 3, 3, 0xfff0c4, { ...FLAT, glow: 1 }); r.box(x - 1, y - 1, 20, 3, 3, 1, 0x3a3650, FLAT) }
    for (const [x, y, c] of [[42, 42, 0xc8504c], [133, 42, 0x4a6a9c], [42, 134, 0x4a5a58], [133, 133, 0xc8504c]]) r.box(x, y, 0, 3, 3, 7, c)
    for (const [x, y] of [[69, 69], [106, 69], [69, 106], [106, 106], [170, 40], [40, 172]]) { r.box(x, y, 0, 4, 4, 3, 0x8a5a40); r.ball(x + 2, y + 2, 4, 2.4, 2.4, 2.4, rnd(x, y) > 0.5 ? 0xff9ab0 : 0xffd070, { cast: false }) }
  },
  glows: [
    { light: { kind: 'sun', dir: [-0.62, -0.3, 0.66], left: ALL, right: ALL }, rgb: [0.62, 0.56, 0.42] },
    ...LAMPS.map(([x, y]) => point(x + 0.5, y + 0.5, 16, 44, [1.5, 1, 0.5], true)),
  ],
  things: [
    { id: 2, name: 'Home', hint: 'Go home', act: 'home' }, { id: 5, name: 'Arcade', hint: 'Go into the arcade', act: 'to:arcade' }, { id: 6, name: "Pim's Bakery", hint: "Go into Pim's Bakery", act: 'to:bakery' },
    { id: 4, name: 'The Slow Page', hint: 'Go into the bookshop', act: 'to:books' }, { id: 8, name: 'Noodle Bar', hint: 'Go into the noodle bar', act: 'to:noodles' }, { id: 3, name: 'Late Bus Records', hint: 'Go into the record shop', act: 'to:records' },
    { id: 7, name: 'The Meridian', hint: 'Go into the cinema', act: 'to:cinema' }, { id: 9, name: 'Fountain', hint: 'Toss a coin', act: 'say:water:wish' }, { id: 10, name: 'Duck pond', hint: 'Feed the ducks', act: 'say:water:ducks' },
    { id: 11, name: 'Bench', hint: 'Sit for a bit', act: 'say:soft:bench' }, { id: 12, name: 'Bus stop', hint: 'Wait for the bus', act: 'time' }, { id: 13, name: 'Drinks machine', hint: 'Press a button', act: 'say:stomp:drink' },
  ],
}

// ---- The shops
const loaf = (r: Raster, x: number, y: number, z: number, c: Color) => r.ball(x, y, z + 1.6, 3.4, 2.2, 2.2, (u) => (Math.abs(u % 30) < 5 ? lighten(c, 0.3) : c), { cast: false })
const bun = (r: Raster, x: number, y: number, z: number, c: Color, top: Color) => { r.cone(x, y, z, 2, 2.4, 2, c, c, { cast: false }); r.ball(x, y, z + 2.5, 2.3, 2.3, 1.6, top, { cast: false }) }
const play = (id: number, game: GameId, name: string, hint: string): Thing => ({ id, name, hint, act: `game:${game}` })
const show = (id: GameId) => ({ w: 20, h: 15, paint: (g: CanvasRenderingContext2D, t: number) => cover(g, id, 20, 15, t) })

const bakery: Scene = {
  name: "Pim's Bakery", ambient: [0.62, 0.52, 0.5],
  build(r) {
    shell(r, { wall: 0xf0d0a4, trim: 0xb85a4c, floor: tiles(0xf4e4c8, 0xd89a78), paper: (u, v, c) => ((u + (Math.floor(v / 12) % 2) * 8) % 16 === 0 && v % 12 < 2 ? 0xe89a80 : c) })
    hang(r, 0, 'y0', 58, 78, 60, 18, board("PIMS", 60, 18, 0xffe6a8, 0x7a3c34, 2), { glow: 0.4 })
    hang(r, 0, 'x0', 118, 54, 40, 30, framed(40, 30, (u, v) => (v % 6 === 3 && u > 4 && u < 26 - (v % 5) ? 0xf6ecd6 : u > 28 && v % 6 === 3 && u < 33 ? 0xffd070 : 0x2c3a3c), 0x8a5a3c))
    hang(r, 0, 'yN', 40, 50, 44, 34, framed(44, 34, (u, v) => (Math.hypot(u - 20, v - 16) < 11 ? (Math.hypot(u - 20, v - 16) < 4 ? 0x9cc8d8 : 0xe0a050) : 0x9cc8d8)))
    hang(r, 0, 'xN', 60, 52, 30, 38, framed(30, 38, (u, v) => (v > 24 ? 0xd89a50 : Math.abs(u - 13) < 9 - (24 - v) / 3 ? 0xffb0c8 : 0xfff0d8)))
    put(r, 4, 8, 0, 40, 26, 0, () => { // brick oven
      const b = (u: number, v: number) => (v % 5 === 4 || (u + (Math.floor(v / 5) % 2) * 5) % 10 === 0 ? 0x8a4a40 : 0xb8685a)
      r.box(0, 0, 0, 40, 24, 46, { top: 0x9a5a4c, left: b, right: b })
      r.box(10, 0, 46, 20, 16, 50, { top: 0x8a4a40, left: b, right: b })
      r.box(6, 24, 16, 28, 1, 18, { left: (u, v) => (Math.hypot((u - 14) / 14, (v - 17) / 16) > 1 ? -1 : 0x2a1a20) }, FLAT)
      r.box(12, 24, 17, 16, 1, 12, { left: 0xff9a4a }, { ...FLAT, surf: 12, glow: 1 })
      r.box(4, 23, 13, 32, 5, 3, 0xd8c8b8)
    })
    folk(r, 2, 78, 14, 0, { top: 0xfaf4ea, apron: 0xe0708a, panda: true, hat: 0xfaf4ea })
    put(r, 3, 58, 38, 80, 18, 0, () => {
      counter(r, 80, 18, 26, 0xd87860, 0xf6ead8)
      r.box(6, 3, 26, 46, 12, 1, 0xfff6e4, FLAT); r.box(6, 3, 38, 46, 12, 1, 0xf6ead8, FLAT)
      for (const x of [6, 51]) r.box(x, 3, 27, 1, 12, 11, 0xd8e8ec, FLAT)
      for (let i = 0; i < 7; i++) { bun(r, 11 + i * 6, 11, 27, 0xc87a3c, [0xffb0c8, 0xfff0d8, 0x9a5a3c][i % 3]); bun(r, 11 + i * 6, 6, 27, 0xd89a50, [0xe83c50, 0xffd070][i % 2]) }
      for (let i = 0; i < 4; i++) loaf(r, 13 + i * 10, 9, 39, i % 2 ? 0xc88040 : 0xa8602c)
      r.box(60, 4, 26, 12, 9, 10, { top: 0x5a8a9c, left: (u, v) => (v < 4 && u > 1 && u < 10 ? 0xc0f0c0 : (u + v) % 2 ? 0x4a7888 : 0x5a8a9c), right: 0x4a7888 }) // the till
    })
    put(r, 9, 8, 60, 24, 24, 1, () => { // a very tall cake
      r.cone(12, 12, 0, 8, 7, 18, 0x8a5a3c, 0xf6ead8)
      for (const [z, q, c] of [[18, 10, 0xffc0d0], [27, 7.5, 0xfff0e0], [35, 5, 0xffc0d0]]) { r.cone(12, 12, z, q, q, 8, c, lighten(c, 0.3)); for (let i = 0; i < 8; i++) r.ball(12 + Math.cos(i * 0.785) * q, 12 + Math.sin(i * 0.785) * q, z + 8, 1.2, 1.2, 1.2, 0xffffff, { cast: false }) }
      r.ball(12, 12, 45, 2.4, 2.4, 2.4, 0xe83c50)
    })
    put(r, 6, 146, 0, 28, 13, 0, () => shelves(r, 28, 70, 4, 0x9a5a3a, (r, z, i) => { for (let k = 0; k < 3; k++) i === 3 ? r.cone(7 + k * 7, 7, z, 2.6, 2.6, 9, [0xe89a50, 0xc8504c, 0x8a63b0][k], 0xf6ead8, { cast: false }) : (loaf(r, 7 + k * 7, 7, z, [0xc88040, 0xa8602c, 0xe0a860][(k + i) % 3]), loaf(r, 7 + k * 7, 5, z + 4, 0xb87038)) }))
    cabinet(r, 5, 2, 92, 1, 0xe0705c, SCREEN)
    for (const [i, x, y] of [[7, 44, 104], [8, 96, 118]]) {
      cafe(r, i, x, y, 0xfff0e0, () => { r.cone(9, 10, 21, 2, 2.5, 4, 0xf6f0fa, 0x7a4a34, { cast: false }); r.cone(17, 15, 21, 4, 4.4, 1, 0xf6f0fa, undefined, { cast: false }); bun(r, 17, 15, 22, 0xc87a3c, 0xffb0c8) })
      stool(r, SCENERY, x - 14, y + 8, 0xe0705c); stool(r, SCENERY, x + 28, y + 6, 0xe0705c)
    }
    borrow(r, SCENERY, 'plant', 10, 150); borrow(r, SCENERY, 'plant', 152, 70)
    pendant(r, 78, 48, 74, 0xc8504c); pendant(r, 116, 48, 74, 0xc8504c); pendant(r, 86, 118, 74, 0xc8504c)
  },
  glows: [point(97, 56, 70, 120, WARM), point(86, 118, 70, 120, WARM), point(28, 34, 22, 80, [2, 0.9, 0.3])],
  screens: { [SCREEN]: show('biscuit') },
  things: [{ id: 2, name: 'Pim', hint: 'Talk to Pim', act: 'say:soft:pim' }, { id: 3, name: 'Counter', hint: 'Choose a cake', act: 'say:check:cake' }, { id: 4, name: 'Oven', hint: 'Look in the oven', act: 'say:chime:oven' }, { id: 9, name: 'Tall cake', hint: 'Poke the tall cake', act: 'say:soft:tall' }, { id: 6, name: 'Bread shelf', hint: 'Squeeze the bread', act: 'say:soft:bread' }, { id: 7, name: 'Table', hint: 'Have some tea', act: 'say:water:tea' }, play(5, 'biscuit', 'Biscuit Run', 'Play Biscuit Run')],
}

const GAMES: [GameId, string, Color][] = [['skybound', 'Skybound', 0x7a5ac0], ['bricks', 'Brickglow', 0xc84a78], ['comet', 'Comet Post', 0x3a5ab0], ['blockshift', 'Blockshift', 0x2f9080], ['biscuit', 'Biscuit Run', 0xd8703c], ['noodle', 'Noodle', 0xc8504c]]
const arcade: Scene = {
  name: 'VANTA Arcade', ambient: [0.42, 0.36, 0.66],
  build(r) {
    shell(r, { wall: 0x4a3c84, trim: 0x241f4e, floor: (u, v) => { const k = rnd(u >> 3, v >> 3, 5); const [a, b] = [u % 8, v % 8]; return k > 0.82 && Math.abs(a - 4) + Math.abs(b - 4) < 3 ? [0xff7ab8, 0x5cc8f0, 0xffd070][Math.floor(k * 100) % 3] : k < 0.1 && a === b ? 0x8a6ae0 : 0x2c2858 }, paper: (u, v, c) => ((u + v) % 40 < 3 ? 0xff7ab8 : (u - v + 400) % 40 < 2 ? 0x5cc8f0 : c) })
    hang(r, 0, 'y0', 44, 80, 90, 20, board('ARCADE', 90, 20, 0xff7ab8, 0x1a1638, 3), { glow: 0.9 })
    hang(r, 0, 'x0', 60, 82, 74, 18, board('VANTA', 74, 18, 0xb08aff, 0x1a1638, 3), { glow: 0.9 })
    hang(r, 0, 'xN', 50, 60, 76, 20, board('INSERT', 76, 20, 0xffd070, 0x1a1638, 3), { glow: 0.9 })
    hang(r, 0, 'yN', 60, 60, 64, 20, board('COIN', 64, 20, 0x6fe0c8, 0x1a1638, 3), { glow: 0.9 })
    GAMES.forEach(([, , c], i) => cabinet(r, 2 + i, i < 3 ? 40 + i * 32 : 2, i < 3 ? 2 : 38 + (i - 3) * 32, i < 3 ? 0 : 1, c, SCREEN + i))
    put(r, 8, 138, 6, 30, 26, 0, () => { // claw machine
      r.box(0, 0, 0, 30, 26, 24, { top: 0x5a2c6a, left: (u, v) => (u > 18 && u < 27 && v > 8 && v < 19 ? 0x1a1230 : 0xe05a9a), right: 0xc84a88 })
      for (const [x, y] of [[0, 0], [28, 0], [0, 24], [28, 24]]) r.box(x, y, 24, 2, 2, 34, 0xffb0d8, FLAT)
      r.box(0, 0, 58, 30, 26, 8, { top: 0xff8ac0, left: (u) => (u % 6 < 3 ? 0xffe080 : 0xe05a9a), right: 0xc84a88 }, { glow: 0.5 })
      for (let i = 0; i < 14; i++) r.ball(5 + ((i * 7) % 21), 4 + ((i * 5) % 18), 27 + (i % 3) * 2, 3, 3, 3, [0xffd070, 0x6fc0f0, 0xff8aa0, 0x8fe0b0, 0xf6f0fa][i % 5], { cast: false })
      r.box(15, 13, 46, 1, 1, 12, 0xd8d0e8, FLAT); for (const k of [-3, 0, 3]) r.box(15 + k, 13, 41, 1, 1, 5, 0xd8d0e8, FLAT); r.box(12, 12, 45, 7, 3, 2, 0xb8b0c8, FLAT)
    })
    put(r, 9, 148, 62, 24, 18, 0, () => { // jukebox
      r.box(0, 0, 0, 24, 15, 40, { top: 0xb8683c, left: (u, v) => (v > 20 ? (u % 3 ? 0x6a3a2c : 0xffc070) : u < 3 || u > 20 ? [0xff7a8a, 0xffd070, 0x6fe0c8][(v >> 2) % 3] : v < 11 ? 0xfff0c4 : 0x3a2438), right: 0xa85a34 }, { glow: 0.3 })
      r.ball(12, 7, 40, 11, 7, 8, (u, v) => (v > 70 ? 0xffd070 : 0xe07048), { glow: 0.3 })
    })
    put(r, 10, 116, 134, 52, 18, 2, () => {
      counter(r, 52, 18, 24, 0x6a4ac0, 0x2c2858)
      for (let i = 0; i < 5; i++) { r.ball(8 + i * 9, 9, 28, 3.4, 3, 4, [0xff8aa0, 0xffd070, 0x8fe0b0, 0x6fc0f0, 0xf6f0fa][i], { cast: false }); r.ball(8 + i * 9, 9, 33, 2.6, 2.4, 2.4, [0xff8aa0, 0xffd070, 0x8fe0b0, 0x6fc0f0, 0xf6f0fa][i], { cast: false }) }
    })
    folk(r, 11, 134, 156, 2, { top: 0x2c2858, apron: 0x9d7bff, hair: 0x6fe0c8, skin: 0xc88c64 })
    borrow(r, SCENERY, 'beanbag', 66, 78); borrow(r, SCENERY, 'plant', 8, 150)
  },
  glows: [point(86, 40, 60, 100, [1.1, 0.45, 1.3]), point(40, 86, 60, 100, [0.4, 0.8, 1.4]), point(140, 100, 70, 110, [1.4, 0.8, 0.9])],
  screens: Object.fromEntries(GAMES.map(([g], i) => [SCREEN + i, show(g)])),
  things: [...GAMES.map(([g, n], i) => play(2 + i, g, n, `Play ${n}`)), { id: 8, name: 'Claw machine', hint: 'Try the claw machine', act: 'say:shift:claw' }, { id: 9, name: 'Jukebox', hint: 'Change the song', act: 'skip' }, { id: 10, name: 'Prizes', hint: 'Look at the prizes', act: 'say:soft:prize' }, { id: 11, name: 'Attendant', hint: 'Talk to the attendant', act: 'say:soft:arcade' }],
}

const spines = (r: Raster, z: number, w: number, k: number) => { for (let x = 3; x < w - 5;) { const b = 2 + Math.floor(rnd(x, z, k) * 2); const h = 9 + Math.floor(rnd(x, z, k + 1) * 4); if (rnd(x, z, k + 2) > 0.08) r.box(x, 4, z, b, 8, h, [0xc9566f, 0x5f86d8, 0xf2b56b, 0x8a63b0, 0xe6dcc4, 0x3f7a6c, 0x9c5a3c][Math.floor(rnd(x, z, k + 3) * 7)], FLAT); x += b } }
const books: Scene = {
  name: 'The Slow Page', ambient: [0.56, 0.48, 0.48],
  build(r) {
    shell(r, { wall: 0x5f8a78, trim: 0x6a4430, floor: planks(0xa8683c), paper: (u, v, c) => (Math.hypot((u % 20) - 10, (v % 20) - 10) < 2.4 ? lighten(c, 0.25) : c) })
    BOOKS.forEach((b, i) => {
      put(r, 2 + i, i < 2 ? 34 + i * 48 : 0, i < 2 ? 0 : 22 + (i - 2) * 48, 44, 13, i < 2 ? 0 : 1, () => { shelves(r, 44, 78, 5, 0x7a4a30, (r, z) => spines(r, z, 44, i * 9)); r.box(12, 13, 78 - 47, 13, 2, 15, { top: 0xfbf3e6, left: (u, v) => (u < 1 || v < 1 || u > 11 || v > 13 ? 0xf2c46b : v === 5 || v === 7 ? 0xfbf3e6 : hex(b.color)), right: hex(b.color) }, FLAT) })
    })
    hang(r, 0, 'y0', 134, 62, 38, 28, framed(38, 28, (u, v) => (v > 14 + Math.sin(u / 4) * 3 ? 0x3f7a6c : 0xf2b56b)))
    hang(r, 0, 'xN', 40, 66, 96, 18, board('SLOW PAGE', 96, 18, 0xf6e4b8, 0x2c4a42, 2), { glow: 0.3 })
    hang(r, 0, 'yN', 60, 54, 50, 34, framed(50, 34, (u, v) => (Math.abs(u - 23) < 1 ? 0xb8a898 : v % 4 === 2 && u % 24 > 3 && u % 24 < 20 ? 0xa89888 : 0xfbf3e6)))
    borrow(r, 6, 'stove', 142, 0)
    borrow(r, SCENERY, 'rug', 62, 60, 0, { rug: 0x9c4a50 })
    borrow(r, 7, 'beanbag', 54, 78); borrow(r, SCENERY, 'floorlamp', 48, 118)
    borrow(r, 8, 'cat', 96, 84)
    put(r, 9, 120, 106, 20, 52, 0, () => { counter(r, 20, 52, 26, 0x6a4430, 0xb87c4c); for (let i = 0; i < 5; i++) r.box(4, 6 + (i % 2), 26 + i * 3, 12, 9, 3, [0xc9566f, 0x5f86d8, 0xf2b56b, 0x3f7a6c, 0x8a63b0][i], FLAT); r.cone(10, 26, 26, 2, 2.5, 4, 0xf6f0fa, 0x7a4a34, { cast: false }); r.cone(9, 40, 26, 3, 3, 1, 0xf2c46b); r.ball(9, 40, 28, 2.5, 2.5, 2.5, 0xf2c46b) })
    folk(r, 10, 148, 122, 1, { top: 0x3f5a7c, apron: 0xe6dcc4, hair: 0xd8d0dc })
    put(r, 11, 10, 142, 24, 20, 0, () => { // a table of bargains
      r.box(0, 0, 14, 24, 20, 2, 0x9a5a3a); for (const [x, y] of [[1, 1], [21, 1], [1, 17], [21, 17]]) r.box(x, y, 0, 2, 2, 14, 0x7a4a30, FLAT)
      for (let i = 0; i < 7; i++) r.box(2 + (i % 3) * 7, 2 + Math.floor(i / 3) * 6, 16, 6, 5, 2 + (i % 3) * 2, [0xc9566f, 0x5f86d8, 0xf2b56b, 0x3f7a6c][i % 4], FLAT)
    })
    borrow(r, SCENERY, 'plant', 150, 40); pendant(r, 74, 40, 80, 0x3f7a6c); pendant(r, 124, 130, 72, 0x3f7a6c)
  },
  glows: [point(74, 44, 74, 120, WARM), point(124, 126, 66, 110, WARM), point(153, 24, 15, 110, [2.2, 1, 0.35]), point(56, 126, 56, 90, WARM)],
  things: [...BOOKS.map((b, i): Thing => ({ id: 2 + i, name: b.title, hint: `Read ${b.title}`, act: `book:${b.id}` })), { id: 6, name: 'Stove', hint: 'Warm your hands', act: 'say:soft:stove' }, { id: 7, name: 'Reading cushion', hint: 'Sink into the cushion', act: 'say:soft:cushion' }, { id: 8, name: 'Shop cat', hint: 'Pet the shop cat', act: 'say:purr:cat' }, { id: 9, name: 'Desk bell', hint: 'Ring the bell', act: 'say:chime:bell' }, { id: 10, name: 'Bookseller', hint: 'Talk to the bookseller', act: 'say:soft:books' }, { id: 11, name: 'Bargains', hint: 'Dig through the bargains', act: 'say:page:bargain' }],
}

const noodles: Scene = {
  name: 'Noodle Bar', ambient: [0.54, 0.42, 0.46],
  build(r) {
    shell(r, { wall: 0x9c5048, trim: 0x4a2c34, floor: planks(0x8a5a40), paper: (u, _v, c) => (u % 16 < 2 ? 0x6a3a34 : c) })
    hang(r, 0, 'y0', 54, 78, 72, 18, board('NOODLES', 72, 18, 0xfff0d8, 0xb03c40, 2), { glow: 0.5 })
    for (let i = 0; i < 6; i++) { hang(r, 0, 'x0', 30 + i * 20, 52, 12, 32, (u, v) => (v < 2 ? 0x5a3428 : u > 3 && u < 9 && v % 6 > 2 && v > 5 && (u + v * (i + 1)) % 3 ? 0x3a2430 : 0xfbeed2)); hang(r, 0, 'yN', 30 + i * 20, 52, 12, 32, (u, v) => (v < 2 ? 0x5a3428 : u > 3 && u < 9 && v % 6 > 2 && v > 5 && (u + v * (i + 2)) % 3 ? 0x3a2430 : 0xfbeed2)) }
    hang(r, 0, 'xN', 60, 46, 60, 40, framed(60, 40, (u, v) => { const wave = 22 + Math.sin(u / 7) * 6; return Math.hypot(u - 42, v - 9) < 6 ? 0xe8503c : v > wave ? (v < wave + 2 ? 0xffffff : 0x3f6a9c) : 0xf6e4c4 }))
    put(r, 3, 36, 2, 100, 16, 0, () => { // stove line
      counter(r, 100, 16, 26, 0x8a8a9c, 0xb8b8c8)
      for (const [x, c] of [[14, 0x8a8a9c], [38, 0x6a6a80]] as const) { r.cone(x, 8, 26, 7, 7.5, 12, c, 0xf0c878); r.cone(x, 8, 37, 7.5, 7.5, 1, lighten(c, 0.3), 0xf0c878) }
      for (let i = 0; i < 4; i++) { r.cone(62 + i * 9, 8, 26, 2.4, 4, 3, 0xe8503c, 0xfff0d8, { cast: false }); r.cone(62 + i * 9, 8, 29, 2.4, 4, 3, 0xf6f0fa, 0xfff0d8, { cast: false }) }
    })
    folk(r, 2, 78, 24, 0, { top: 0xf6f0ea, apron: 0x3a4a7c, hair: 0x2a2028, hat: 0xf6f0ea })
    put(r, 4, 26, 50, 120, 16, 0, () => {
      counter(r, 120, 16, 30, 0x6a3a30, 0xc88a58)
      for (const x of [18, 52, 88]) { r.cone(x, 9, 30, 3, 5.5, 5, 0xe8503c, 0xf6cf88, { cast: false }); r.ball(x - 1, 10, 35, 1.8, 1.8, 1, 0xfffaf0, { cast: false }); r.box(x + 7, 5, 30, 1, 9, 1, 0x5a3428, FLAT); r.box(x + 9, 5, 30, 1, 9, 1, 0x5a3428, FLAT) }
      r.cone(70, 8, 30, 2, 2, 6, 0x3a2430, 0xe8503c, { cast: false })
    })
    put(r, 5, 128, 52, 12, 12, 0, () => { // the lucky cat, waving
      r.ball(6, 6, 35, 5, 4.5, 5.5, 0xfbf3e6); r.ball(6, 6, 43, 4.5, 4, 4, 0xfbf3e6); for (const k of [3, 9]) r.ball(k, 6, 47, 1.3, 1, 1.8, 0xe8705c, { cast: false })
      r.ball(10, 8, 45, 1.5, 1.5, 4, 0xfbf3e6, { cast: false }); r.cone(6, 10, 35, 2, 2, 3, 0xf2c46b, undefined, { cast: false }); r.box(3, 9, 39, 6, 1, 1, 0xe8503c, FLAT)
      for (const k of [4.5, 7.5]) r.ball(k, 10, 43.5, 0.8, 0.8, 0.8, 0x2a1a24, { cast: false })
    })
    for (const x of [34, 60, 86, 112]) stool(r, SCENERY, x, 72, 0xc8504c)
    cabinet(r, 6, 2, 76, 1, 0xc8504c, SCREEN)
    borrow(r, 7, 'fishtank', 8, 120, 3); borrow(r, 8, 'fridge', 150, 6)
    for (const [x, y] of [[60, 118], [104, 130]]) { cafe(r, 9, x, y, 0xa8683c, () => { r.cone(13, 13, 21, 3, 5, 4, 0xe8503c, 0xf6cf88, { cast: false }); r.box(7, 18, 21, 9, 1, 1, 0x5a3428, FLAT) }); stool(r, SCENERY, x - 13, y + 8, 0xc8504c); stool(r, SCENERY, x + 27, y + 6, 0xc8504c) }
    r.current = 10
    for (const [x, y] of [[40, 60], [86, 60], [132, 60], [72, 130], [116, 142]]) { r.box(x, y, 88, 1, 1, 24, 0x2a2438, FLAT); r.ball(x, y, 80, 7, 7, 8, (_, v) => (Math.floor((v + 100) / 14) % 2 ? 0xe8503c : 0xff7a54), { cast: false, glow: 0.85 }); for (const z of [72, 87]) r.cone(x, y, z, 3.5, 3.5, 2, 0x2a1e2c, undefined, { cast: false }) }
    borrow(r, SCENERY, 'plant', 8, 154)
  },
  glows: [point(62, 60, 72, 110, [1.9, 0.95, 0.5]), point(116, 60, 72, 110, [1.9, 0.95, 0.5]), point(92, 136, 72, 120, [1.9, 0.95, 0.5])],
  screens: { [SCREEN]: show('noodle') },
  things: [{ id: 2, name: 'Cook', hint: 'Talk to the cook', act: 'say:soft:cook' }, { id: 3, name: 'Pots', hint: 'Smell the soup', act: 'say:water:soup' }, { id: 4, name: 'Counter', hint: 'Order a bowl', act: 'say:check:bowl' }, { id: 5, name: 'Lucky cat', hint: 'Wave back', act: 'say:chime:lucky' }, play(6, 'noodle', 'Noodle', 'Play Noodle'), { id: 7, name: 'Fish tank', hint: 'Feed the fish', act: 'say:water:fish' }, { id: 8, name: 'Fridge', hint: 'Find a cold drink', act: 'say:door:drink' }, { id: 9, name: 'Table', hint: 'Sit down to eat', act: 'say:soft:eat' }, { id: 10, name: 'Lanterns', hint: 'Give a lantern a tap', act: 'say:switch:lantern' }],
}

const disc = (c: Color, w: number) => (u: number, v: number): Color => { const d = Math.hypot(u - w / 2 + 0.5, v - w / 2 + 0.5); return d > w / 2 ? -1 : d < 1.2 ? 0xffffff : d < w * 0.19 ? c : d % 2.6 < 0.8 ? 0x443e66 : 0x1c1a34 }
const TONES = [0xe0708a, 0x6fc0f0, 0xffd070, 0x8a63d0, 0x6fd8a8]
const records: Scene = {
  name: 'Late Bus Records', ambient: [0.5, 0.44, 0.62],
  build(r) {
    shell(r, { wall: 0x5a5a9c, trim: 0x3a2c54, floor: tiles(0x3c3a5c, 0xe0d4e0, 16), paper: (u, v, c) => (Math.abs((v % 30) - 15 - Math.sin(u / 9) * 6) < 1.5 ? lighten(c, 0.25) : c) })
    hang(r, 0, 'y0', 50, 82, 76, 18, board('LATE BUS', 76, 18, 0x8ae0f0, 0x2a2050, 2), { glow: 0.7 })
    for (let i = 0; i < 6; i++) { hang(r, 0, 'x0', 24 + i * 24, i % 2 ? 62 : 48, 20, 20, disc(TONES[i % 5], 20)); hang(r, 0, 'xN', 24 + i * 24, i % 2 ? 48 : 62, 20, 20, disc(TONES[(i + 2) % 5], 20)); hang(r, 0, 'yN', 24 + i * 24, i % 2 ? 60 : 50, 20, 20, (u, v) => (u < 1 || v < 1 || u > 18 || v > 18 ? 0xf0e4d0 : Math.hypot(u - 10, v - 10) < 6 ? TONES[(i + 1) % 5] : lighten(TONES[i % 5], -0.4))) }
    STATIONS.forEach((_, i) => put(r, 2 + i, 6 + (i % 3) * 36 + (i > 2 ? 18 : 0), i < 3 ? 60 : 104, 32, 22, 0, () => { // one bin of records for each station
      const c = TONES[i]
      r.box(0, 0, 0, 32, 22, 18, { top: 0x3a2434, left: (u, v) => (v > 5 && v < 14 && u > 4 && u < 27 ? c : 0x8a5a40), right: 0x7a4c38 })
      for (let k = 0; k < 7; k++) r.box(3, 3 + k * 2.5, 12, 26, 1, 15 + (k % 2), { top: 0xf0e4d0, left: (u, v) => (v < 1 || u < 1 || u > 24 ? 0xf6ecd6 : Math.hypot(u - 13, v - 8) < 5 ? c : lighten(c, -0.55)), right: 0xe0d0b8 }, FLAT)
    }))
    put(r, 7, 68, 8, 60, 20, 0, () => { // the decks
      counter(r, 60, 20, 28, 0x4a3a74, 0x2c2850)
      for (const x of [15, 45]) { r.box(x - 11, 2, 28, 22, 16, 3, 0x5a5480); r.cone(x - 1, 10, 31, 7, 7, 1, 0x1c1a34, 0x2c2a4c, { cast: false }); r.cone(x - 1, 10, 32, 2.4, 2.4, 1, x < 30 ? 0xff7ab8 : 0x6fe0c8, undefined, { cast: false }); r.box(x + 7, 5, 32, 1, 9, 1, 0xd8d0e8, FLAT) }
      r.box(27, 4, 28, 6, 12, 5, { top: (u, v) => (u % 2 && v % 3 ? 0xffd070 : 0x3a3468), left: 0x3a3468, right: 0x2c2858 })
    })
    folk(r, 8, 90, 0, 0, { top: 0xe0708a, hair: 0x8ae0f0, skin: 0x8a5a44 })
    for (const x of [50, 132]) put(r, SCENERY, x, 4, 16, 14, 0, () => r.box(0, 0, 0, 16, 13, 50, { top: 0x3a3650, left: (u, v) => { const [p, q] = [Math.hypot(u - 7.5, v - 34), Math.hypot(u - 7.5, v - 13)]; return p < 6.5 ? (p < 2 ? 0x8a86a8 : 0x4a4668) : q < 4.5 ? (q < 1.5 ? 0x8a86a8 : 0x4a4668) : 0x1c1a34 }, right: 0x26244a }))
    borrow(r, 9, 'guitar', 14, 1); borrow(r, 10, 'lava', 156, 8); borrow(r, 11, 'beanbag', 126, 100)
    put(r, 12, 134, 52, 34, 18, 1, () => { // listening post
      counter(r, 34, 16, 26, 0x6a4a8c, 0xe0d4e0)
      for (const x of [9, 25]) { r.box(x - 1, 6, 26, 2, 2, 10, 0x5a5674, FLAT); r.box(x - 5, 5, 34, 10, 3, 2, 0xffd070, FLAT); r.box(x - 6, 4, 28, 3, 5, 7, 0x2c2946, FLAT); r.box(x + 3, 4, 28, 3, 5, 7, 0x2c2946, FLAT) }
    })
    borrow(r, SCENERY, 'plant', 152, 152); borrow(r, SCENERY, 'plant', 8, 150)
    pendant(r, 98, 34, 78, 0x8ae0f0); pendant(r, 50, 96, 78, 0xff7ab8); pendant(r, 130, 96, 78, 0xffd070)
  },
  glows: [point(98, 40, 74, 110, [1.1, 1.2, 1.6]), point(50, 96, 74, 110, [1.7, 0.9, 1.2]), point(130, 96, 74, 110, WARM)],
  things: [...STATIONS.map((s, i): Thing => ({ id: 2 + i, name: s.title, hint: `Play ${s.title}`, act: `station:${s.id}` })), { id: 7, name: 'Decks', hint: 'Play or pause the music', act: 'toggle' }, { id: 8, name: 'Shopkeeper', hint: 'Talk to the shopkeeper', act: 'say:soft:records' }, { id: 9, name: 'Guitar', hint: 'Strum the guitar', act: 'say:strum:guitar' }, { id: 10, name: 'Lava lamp', hint: 'Stare at the lava lamp', act: 'say:soft:lava' }, { id: 11, name: 'Floor cushion', hint: 'Flop down', act: 'say:soft:cushion' }, { id: 12, name: 'Headphones', hint: 'Try the headphones', act: 'skip' }],
}

export const FILM = { w: 128, h: 58 }
const cinema: Scene = {
  name: 'The Meridian', ambient: [0.42, 0.34, 0.46],
  build(r) {
    shell(r, { wall: 0x7a3448, trim: 0x3a1c2c, floor: (u, v) => ((Math.abs((u % 16) - 8) + Math.abs((v % 16) - 8)) === 6 ? 0xc89a50 : 0x5a2438), paper: (u, _v, c) => (u % 12 < 1 ? lighten(c, -0.3) : c) })
    hang(r, 2, 'y0', 21, 32, 134, 64, 0x1a1020); hang(r, 2, 'y0', 24, 35, FILM.w, FILM.h, 0xffffff, { surf: SCREEN, glow: 1 })
    if (r.turn < 2) { r.current = SCENERY; for (const x of [2, 156]) r.box(x, 1, 0, 18, 4, 104, { top: 0x8a2434, left: (u) => [0xd84a5c, 0xb8384c, 0x98283c][u % 3], right: 0x98283c }, FLAT); r.box(0, 1, 98, N, 6, 8, { top: 0xd84a5c, left: (u, v) => (v > 5 ? 0xf2c46b : [0xd84a5c, 0xb8384c, 0x98283c][(u >> 1) % 3]), right: 0x98283c }, FLAT) }
    for (const [on, a] of [['x0', 60], ['x0', 104], ['xN', 40], ['xN', 84], ['yN', 34], ['yN', 78]] as const) hang(r, on === 'x0' ? 200 : on === 'xN' ? 201 : 202, on, a, 44, 28, 40, framed(28, 40, (u, v) => (v > 29 ? (v % 3 === 1 && u > 3 && u < 20 ? 0xf6e4c4 : 0x241c34) : a % 8 ? (Math.hypot(u - 12, v - 12) < 7 ? 0xffd070 : v > 20 ? 0x3f7a6c : 0x5f86d8) : Math.abs(u - 12) < 9 - Math.abs(v - 16) / 2 ? 0xe8503c : 0x2c2858), 0xd8a850), { glow: 0.3 })
    for (let row = 0; row < 3; row++) for (let k = 0; k < 5; k++) put(r, 3, 28 + k * 22 + (k > 2 ? 8 : 0), 50 + row * 30, 18, 18, 2, () => { // velvet seats, facing the screen
      const c = 0xc83c50
      r.box(1, 4, 0, 16, 12, 9, { top: lighten(c, 0.15), left: c, right: lighten(c, -0.2) }); r.box(1, 0, 0, 16, 5, 25, { top: lighten(c, 0.25), left: c, right: lighten(c, -0.2), back: (u, v) => (v === 7 && u === 8 ? 0xf2c46b : lighten(c, -0.3)) })
      for (const x of [0, 16]) r.box(x, 3, 9, 2, 12, 4, 0x4a2c34, FLAT)
    })
    put(r, 4, 150, 44, 22, 20, 0, () => { // popcorn
      r.box(0, 0, 0, 22, 18, 20, { top: 0x8a2434, left: (u) => (Math.floor(u / 3) % 2 ? 0xfff4e0 : 0xd8384c), right: 0xb82c40 })
      for (const [x, y] of [[0, 0], [20, 0], [0, 16], [20, 16]]) r.box(x, y, 20, 2, 2, 22, 0xf2c46b, FLAT)
      for (let i = 0; i < 26; i++) r.ball(4 + ((i * 5) % 15), 3 + ((i * 7) % 12), 21 + (i % 4) * 2, 1.8, 1.8, 1.8, i % 3 ? 0xfff0c4 : 0xffd880, { cast: false, glow: 0.3 })
      r.box(0, 0, 42, 22, 18, 6, { top: 0xd8384c, left: (u) => (u % 4 < 2 ? 0xffe080 : 0xd8384c), right: 0xb82c40 }, { glow: 0.5 })
    })
    put(r, 5, 134, 142, 36, 16, 2, () => { counter(r, 36, 16, 26, 0x8a3444, 0xf2c46b); for (let i = 0; i < 3; i++) { r.cone(7 + i * 8, 8, 26, 2, 2.8, 8, [0xe8503c, 0x5f86d8, 0xffd070][i], 0x3a2430, { cast: false }); r.box(7 + i * 8, 8, 34, 1, 1, 4, 0xffffff, FLAT) } })
    folk(r, 6, 146, 158, 2, { top: 0xc83c50, hair: 0xc8784a, hat: 0xc83c50 })
    put(r, 7, 76, 146, 22, 24, 2, () => { // projector
      for (const [x, y] of [[2, 4], [18, 4], [10, 18]]) r.box(x, y, 0, 2, 2, 34, 0x4a4660, FLAT)
      r.box(1, 2, 34, 20, 16, 14, 0x5a5674); r.cone(11, 20, 38, 3.5, 3.5, 6, 0x2c2946, 0xffffff)
      for (const y of [4, 14]) r.box(9, y - 5, 48, 2, 13, 13, { right: (u, v) => (Math.hypot(u - 6, v - 6) < 6.4 ? (Math.hypot(u - 6, v - 6) % 3 < 1 ? 0x2c2946 : 0xb8b0c8) : -1), side: (u, v) => (Math.hypot(u - 6, v - 6) < 6.4 ? 0xb8b0c8 : -1) }, FLAT)
    })
    r.current = SCENERY; for (let i = 0; i < 8; i++) for (const x of [22, 146]) r.ball(x, 46 + i * 15, 1, 1.2, 1.2, 1.2, 0xffe0a0, { cast: false, glow: 1 })
    borrow(r, SCENERY, 'plant', 6, 152)
  },
  glows: [{ light: { kind: 'point', x: 88, y: 6, z: 62, reach: 170, dir: [0, 1, -0.3] }, rgb: [0.9, 1, 1.5] }, point(158, 60, 60, 80, WARM), point(150, 146, 70, 90, WARM), point(20, 100, 70, 90, [1.3, 0.7, 0.5])],
  things: [{ id: 2, name: 'Big screen', hint: 'Watch a movie', act: 'movies' }, { id: 3, name: 'Seats', hint: 'Take a seat', act: 'movies' }, { id: 4, name: 'Popcorn', hint: 'Grab some popcorn', act: 'say:check:popcorn' }, { id: 5, name: 'Drinks', hint: 'Get a drink', act: 'say:water:drink' }, { id: 6, name: 'Usher', hint: 'Talk to the usher', act: 'say:soft:usher' }, { id: 7, name: 'Projector', hint: 'Fiddle with the projector', act: 'say:switch:projector' }, { id: 200, name: 'Posters', hint: 'Read the posters', act: 'say:page:poster' }, { id: 201, name: 'Posters', hint: 'Read the posters', act: 'say:page:poster' }, { id: 202, name: 'Posters', hint: 'Read the posters', act: 'say:page:poster' }],
}
export const SCENES: Record<PlaceId, Scene> = { town, bakery, arcade, books, noodles, records, cinema }

export const LINES: Record<string, string[]> = {
  wish: ['Plip. Wish made.', 'Plop. It skips once first.', "You hit someone else's coin. Shared wish."], ducks: ['The ducks have opinions about your bread.', 'Quack.', 'One duck is clearly in charge.'],
  bench: ['You sit. The town hums along.', 'Somebody left a warm spot.'], drink: ['Melon soda. Extremely green.', 'Warm lemon tea. Perfect.', 'It gives you two. Lucky night.', 'Hot cocoa in a can.'],
  pim: ['"Everything here is made with too much jam."', '"I ran all the way from the market. Again."', '"The tall cake is for looking. Mostly."'], cake: ['A cherry bun. Gone in two bites.', 'A pink one. It tastes pink.', 'The last jam tart. Worth it.'], oven: ['Ding! The rolls are golden.', 'Not yet. Four more minutes.'],
  tall: ['It wobbles. Everyone holds their breath.', 'You get icing on your finger.'], bread: ['It squeaks. Very fresh.', 'Still warm in the middle.'], tea: ['Peppermint. Your shoulders drop.', 'Two sugars, one biscuit.'],
  claw: ['So close! It drops at the last second.', 'You win a small round bear!', 'It grabs the glass. Nothing.', 'A duck! You win a duck!'], prize: ['4,000 tickets for the big bear. You have 12.', 'The bouncy balls are only 5 tickets.'], arcade: ['"Brickglow sticks if you blink."', '"High scores stay up all night here."'],
  stove: ['Toasty.', 'The logs snap and settle.'], cushion: ['You may never get up.', 'Fwump.'], cat: ['Mrrp.', 'Purrrr.', 'It moves one inch closer.'], bell: ['Ding! "Yes, I am right here."', 'Ding!'], books: ['"Take your time. That is the name of the place."', '"The cat picks the window display."'], bargain: ['Half price: a map of somewhere else.', 'A cookbook with only soup in it.'],
  cook: ['"Extra egg? Always extra egg."', '"We never close. I have checked."'], soup: ['Ginger, garlic and a long afternoon.', 'Your glasses fog up. You may not wear glasses.'], bowl: ['Slurp. That fixed everything.', 'Spicy! Spicy!', 'Two eggs. The cook likes you.'], lucky: ['It waves back. It always does.', 'Good luck, for about an hour.'], fish: ['Blub blub.', 'They all come up at once.'], eat: ['You save the egg for last.', 'Best seat in town.'], lantern: ['It swings. The whole room sways.', 'Tap. It glows a bit brighter.'],
  records: ['"Every bin is a different station. Dig in."', '"No, we do not have a bag. Wear it home."'], guitar: ['A perfect G. Probably.', 'Twang.'], lava: ['Bloop.', 'Ten minutes pass.'],
  popcorn: ['Half salty, half sweet. Correct.', 'You drop three on the way back.'], usher: ['"Row F is the good one."', '"Every film here is free. Sit anywhere."'], projector: ['It whirrs, then finds the picture.', 'A moth flies across the screen, enormous.'], poster: ['Tonight, and every night: whatever you like.', 'Coming soon: the one with the dinosaurs.'],
  folk: ['"The last bus is always the best bus."', '"I like your lights, number 24."', '"I am not lost. I am taking the long way."', '"Pim puts too much jam in the tarts. Never tell Pim to stop."'],
}
