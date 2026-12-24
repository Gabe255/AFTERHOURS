import type { State } from '../core/store'
import { hex, lighten, mix, N, quarter, Raster, rnd, rotateVec, RW, WALL, type Color, type Light, type Mat, type Rect } from './render'

type RoomState = State['room']

export const PALETTES = {
  wall: { plum: '#6a5688', midnight: '#414a7e', sage: '#93bda4', clay: '#a06a6c', fog: '#8f8aa6', sakura: '#d9a0ac', sand: '#cbb48c', ink: '#3c3a5c' },
  floor: { walnut: '#8a5a4c', honey: '#c4854a', slate: '#5e5f7c', cherry: '#8c4650', ash: '#b8a48e', moss: '#5f7358' },
  wood: { oak: '#b07a4e', ebony: '#54425a', birch: '#cfae86', snow: '#d8d4e0', pine: '#5c7a68', teak: '#9c5638' },
  rug: { dusk: '#7b4f8e', ocean: '#3d6a94', moss: '#5b7d5a', ember: '#b4584e', blossom: '#cf8aa0', gold: '#c99a4c' },
  bed: { indigo: '#4c55a0', rose: '#b8607f', forest: '#5f9080', cream: '#c9b8a8', plum: '#7a4a84', sun: '#d19a4a' },
  curtain: { rose: '#a8485c', navy: '#3e4684', gold: '#c4934e', lilac: '#8f7bb8', sage: '#7a9a80', white: '#d8d2e0' },
} as const
export const WALL_PATTERNS = { stripes: 'Stripes', plain: 'Plain', stars: 'Stars', checks: 'Checks', bricks: 'Bricks', dots: 'Dots' } as const
export const FLOOR_PATTERNS = { planks: 'Planks', tiles: 'Tiles', carpet: 'Carpet', herringbone: 'Parquet' } as const
export type PaletteKey = keyof typeof PALETTES
/** A named color, or any #rrggbb the person mixed themselves. */
const pick = (k: PaletteKey, name: string): Color => /^#[0-9a-f]{6}$/i.test(name) ? hex(name) : hex((PALETTES[k] as Record<string, string>)[name] ?? Object.values(PALETTES[k])[0])

// Live surfaces, repainted every frame.
export const SURF = { monitor: 1, tv: 2, windowL: 3, windowR: 4, go: 5, tower: 6, vanta: 7, fish: 8, lava: 9, photo: 10, clock: 11, fire: 12 } as const
export const MONITOR = { w: 46, h: 27 }
export const TV = { w: 56, h: 32 }
export const PHOTO = { w: 44, h: 32 }
export const FISH = { w: 32, h: 18 }
export const WIN_L: Rect = { u0: 92, u1: 148, z0: 44, z1: 96 }
export const WIN_R: Rect = { u0: 86, u1: 128, z0: 50, z1: 94 }

export type Action =
  | 'computer' | 'vanta' | 'go' | 'curtains' | 'sleep' | 'guitar' | 'cat' | 'radio' | 'plant' | 'books' | 'chair' | 'cushion' | 'rug'
  | 'fish' | 'teddy' | 'cactus' | 'fridge' | 'bowl' | 'door' | 'clock' | 'photo' | 'poster' | 'records' | 'backpack' | 'slippers' | 'yarn' | 'telescope' | `lamp:${string}`
export interface Item {
  id: string
  label: string
  action?: Action
  hint?: string
  w: number
  d: number
  x: number
  y: number
  /** Hangs flat on the wall, so it can only slide along it. */
  hung?: boolean
  /** Part of another piece: goes where that goes. x and y are then relative to it. */
  on?: string
  /** Can be taken out of the room. */
  optional?: boolean
  /** Lies flat, so other things may stand on it. */
  flat?: boolean
  /** Not in the room until someone adds it. */
  extra?: boolean
  build: (r: Raster, c: Ctx) => void
}
interface Ctx { wood: Color; rug: Color; bed: Color; curtain: Color; led: Color; room: RoomState }

const grain = (c: Color, along = 0) => (u: number, v: number) => {
  const [a, b] = along ? [v, u] : [u, v]
  return rnd(b, Math.floor(a / 13 + rnd(b, 3) * 4)) > 0.7 ? lighten(c, -0.1) : c
}
const wooden = (c: Color): Mat => ({ top: grain(lighten(c, 0.08)), left: grain(c), right: grain(lighten(c, -0.1)) })

const leaf = (r: Raster, x: number, y: number, z: number, s: number, c: Color) => r.ball(x, y, z, s, s * 0.8, s * 0.65, (u, v) => (rnd(u >> 4, v >> 4) > 0.6 ? lighten(c, 0.14) : c), { cast: false })

function lampShade(r: Raster, x: number, y: number, z: number, big: number, on: boolean) {
  r.cone(x, y, z, 5 * big, 3 * big, 7 * big, on ? 0xffd88e : 0xa58a78, on ? 0xfff0c4 : 0x84705f, { glow: on ? 0.92 : 0 })
}

// The wire sags between hooks, turns the corner, then hangs down beside the shelf.
const wireZ = (u: number) => 93 - Math.round(Math.sin(((u % 24) / 24) * Math.PI) * 7)

export const ITEMS: Item[] = [
  {
    id: 'string', label: 'String lights', action: 'lamp:string', w: 0, d: 0, x: 0, y: 0, flat: true, optional: true,
    build(r, { room }) {
      const wire = (u: number, v: number) => (100 - v === wireZ(u) || 100 - v === wireZ(u) + 1 && u % 24 < 2 ? 0x2a2438 : -1)
      const bulbs = (u: number, v: number) => {
        const at = u % 8
        const drop = wireZ(u - at + 4) - (100 - v)
        return at > 2 && at < 6 && drop > 0 && drop < 4 && !(at !== 4 && drop === 3) ? [0xffe9a8, 0xff9a8a, 0xffd070][Math.floor(u / 8) % 3] : -1
      }
      const o = { edge: false, cast: false }
      const lit = { ...o, glow: room.lamps.string ? 1 : 0 }
      r.box(0, 6, 80, 1, 164, 21, { right: wire }, o)
      r.box(0, 6, 80, 1, 164, 21, { right: bulbs }, lit)
      r.box(0, 0, 80, 72, 1, 21, { left: wire }, o)
      r.box(0, 0, 80, 72, 1, 21, { left: bulbs }, lit)
    },
  },
  {
    id: 'rug', label: 'Rug', action: 'rug', hint: 'Change the rug', w: 78, d: 74, x: 82, y: 66, flat: true, optional: true,
    build(r, { rug }) {
      r.box(0, 0, 0, 78, 74, 1, {
        top(u, v) {
          const d = Math.hypot((u - 38.5) / 39, (v - 36.5) / 37)
          if (d > 1) return -1
          if (d > 0.965) return Math.floor(Math.atan2(v - 36.5, u - 38.5) * 40) % 2 ? lighten(rug, 0.5) : -1
          if (d > 0.93) return lighten(rug, 0.4)
          if (d > 0.64 && d < 0.68 || d > 0.44 && d < 0.47) return (u + v) % 3 ? lighten(rug, 0.34) : lighten(rug, -0.2)
          if (d < 0.36 && d > 0.2 && Math.cos(Math.atan2(v - 36.5, u - 38.5) * 8) > 0.55) return lighten(rug, -0.24)
          if (d > 0.84) return lighten(rug, -0.2)
          if (d > 0.78) return lighten(rug, 0.22)
          if (d < 0.2) return lighten(rug, 0.3)
          const a = Math.atan2(v - 36.5, u - 38.5)
          return Math.cos(a * 12) > 0.25 && d > 0.5 && d < 0.7 ? lighten(rug, 0.26) : (u + v) % 4 === 0 ? lighten(rug, -0.1) : rug
        },
      }, { edge: false, cast: false })
    },
  },
  {
    id: 'shelf', label: 'Bookshelf', action: 'books', hint: 'Take out a book', w: 34, d: 15, x: 20, y: 0,
    build(r, { wood }) {
      const h = 92
      const side = grain(lighten(wood, -0.08))
      r.box(0, 0, 0, 34, 2, h, { left: lighten(wood, -0.62), back: grain(lighten(wood, -0.2)) }, { edge: false })
      for (const x of [0, 32]) r.box(x, 0, 0, 2, 14, h, { top: wood, left: lighten(wood, 0.08), right: side, side, back: lighten(wood, -0.2) }, { edge: false })
      for (let k = 0; k < 6; k++) r.box(2, 0, k * 18, 30, 14, 2, { top: grain(lighten(wood, -0.12)), left: lighten(wood, 0.16) }, { edge: false, cast: false })
      r.box(0, 0, h - 2, 34, 15, 2, { top: grain(lighten(wood, 0.1)), left: lighten(wood, 0.2), right: side }, { edge: false })
      // Every book is a real little block: a rounded spine with bands, and page edges on top.
      const covers = [0xc9566f, 0x5f86d8, 0xf2b56b, 0x5f9a82, 0x8a63b0, 0xe6dcc4, 0xb4483e, 0x3f4a94, 0x2f7f7a, 0xd9849a]
      const book = (x: number, y: number, z: number, w: number, tall: number, k: number) => {
        const c = covers[Math.floor(rnd(k, 3) * covers.length)]
        const foil = c === 0xe6dcc4 ? 0x8a4a4a : 0xffe2a0
        const style = Math.floor(rnd(k, 4) * 4)
        r.box(x, y, z, w, 9, tall, {
          top: (u, v) => (u === 0 || u === w - 1 || v === 8 ? c : (u + v) % 3 ? 0xf6ecd6 : 0xdccbaa),
          left(u, v) {
            if (style === 0 && (v === 2 || v === 4)) return foil
            if (style === 1 && v > 2 && v < 6 && u > 0 && u < w - 1) return foil
            if (style === 2 && (v === 2 || v === tall - 3)) return foil
            if (style === 3 && u === Math.floor(w / 2) && v > 2 && v < tall - 4) return foil
            return u === 0 ? lighten(c, 0.28) : u === w - 1 && w > 2 ? lighten(c, -0.35) : c
          },
          right: lighten(c, -0.2),
        }, { edge: false, cast: false })
      }
      for (let row = 0; row < 5; row++) {
        const z = row * 18 + 2
        let x = 2
        const end = row === 1 ? 21 : 32
        if (row === 3) { // a trophy
          r.box(4, 5, z, 6, 6, 2, 0x5a3a34, { cast: false })
          r.cone(7, 8, z + 2, 1, 1, 3, 0xe0a848, 0xe0a848, { cast: false })
          r.cone(7, 8, z + 5, 1.5, 3.5, 5, 0xf2c46b, 0xffe2a0, { cast: false })
          x = 13
        }
        for (let k = row * 20; x < end; k++) {
          // Now and then a few lie flat, or there is a gap.
          if (rnd(k, 9) > 0.86 && end - x > 9) {
            for (let n = 0; n < 3; n++) { const c = covers[Math.floor(rnd(k, n, 5) * covers.length)]; r.box(x + (n === 1 ? 1 : 0), 4, z + n * 3, 8, 9, 3, { top: lighten(c, 0.1), left: (u, v) => (v === 1 && u > 0 && u < 7 ? 0xf6ecd6 : c), right: lighten(c, -0.2) }, { edge: false, cast: false }) }
            x += 9
            continue
          }
          const w = Math.min(end - x, 2 + Math.floor(rnd(k, 1) * 3))
          if (w > 1) book(x, 3 + Math.floor(rnd(k, 6) * 2), z, w, 9 + Math.floor(rnd(k, 2) * 6), k)
          x += Math.max(1, w)
        }
        if (row === 1) { // a globe
          r.cone(27, 8, z, 3, 1, 3, 0xb98450, 0xb98450, { cast: false })
          r.ball(27, 8, z + 8, 4.5, 4.5, 4.5, (u, v) => (rnd(Math.floor(u / 26), Math.floor(v / 30), 4) > 0.55 ? 0x7fae7a : 0x5f98c8), { cast: false })
        }
      }
      r.box(4, 3, h, 9, 8, 7, 0xd8c7b4)
      leaf(r, 8, 7, h + 11, 7, 0x4f8a66)
      leaf(r, 13, 9, h + 8, 5, 0x5f9c70)
      r.box(20, 3, h, 10, 8, 3, 0x8a63b0)
      r.box(21, 4, h + 3, 9, 7, 3, 0xc9768f)
    },
  },
  {
    id: 'tv', label: 'TV and VANTA', action: 'vanta', hint: 'Play on the TV', w: 22, d: 66, x: 0, y: 17,
    build(r, { wood }) {
      r.box(2, 0, 0, 19, 66, 3, lighten(wood, -0.5))
      r.box(1, 0, 3, 21, 66, 15, {
        ...wooden(wood),
        side: grain(lighten(wood, -0.2)),
        right(u, v) {
          if (v < 2 || v > 12 || u < 2 || u > 63) return grain(wood)(u, v)
          if (u % 22 < 2) return wood
          const drawer = Math.floor(u / 22) !== 1
          if (drawer) return Math.abs((u % 22) - 12) < 3 && v === 6 ? 0xf2c46b : lighten(wood, v === 2 ? 0.14 : -0.14)
          return lighten(wood, -0.65)
        },
      })
      // Game cases in the open middle, a controller left on top with its cable, speakers either side
      for (let k = 0; k < 6; k++) r.box(20, 26 + k * 2, 5, 2, 2, 7 + (k % 2), [0xc9566f, 0x5f86d8, 0x6fc0a0, 0xf2b56b, 0x8a63b0, 0xe6dcc4][k], { edge: false, cast: false })
      r.box(17, 34, 18, 5, 9, 2, { top: (u, v) => ((v === 2 && u === 2) || (v === 6 && u === 3) || (v === 7 && u === 1) ? 0xff8fa8 : 0x5a5484), left: 0x3c3860, right: 0x3c3860 }, { edge: false, cast: false })
      r.box(20, 28, 18, 1, 6, 1, 0x1d1b30, { edge: false, cast: false })
      for (const y of [1, 60]) r.box(9, y, 18, 5, 4, 12, { top: 0x4a4570, left: 0x2a2648, right: (u, v) => (Math.hypot(u - 1.5, v - 3) < 1.6 || Math.hypot(u - 1.5, v - 8) < 2 ? 0x8d86a8 : 0x2a2648) }, { edge: false, cast: false })
      // The console sits on top, beside the screen's foot.
      r.box(9, 50, 18, 11, 13, 5, { top: 0x343056, left: 0x2a2648, right: 0x232040 })
      r.box(20, 52, 20, 1, 8, 1, { right: 0xffffff }, { surf: SURF.vanta, glow: 1, edge: false })
      r.box(12, 6, 18, 7, 9, 2, 0x4a4570)
      r.box(6, 26, 18, 9, 16, 2, 0x1d1b30)
      r.box(8, 31, 20, 4, 6, 3, 0x1d1b30)
      r.box(6, 3, 23, 5, 60, 36, { top: 0x302c4a, left: 0x1d1b30, right: 0x161426 })
      r.box(10, 5, 25, 1, TV.w, TV.h, { right: 0x101020 }, { surf: SURF.tv, glow: 1, edge: false })
    },
  },
  {
    id: 'desk', label: 'Computer desk', action: 'computer', hint: 'Use the computer', w: 72, d: 34, x: 102, y: 0,
    build(r, { wood }) {
      const top = wooden(wood)
      for (const [x, y] of [[1, 2], [1, 29], [68, 2], [68, 29]]) r.box(x, y, 0, 3, 3, 30, lighten(wood, -0.25))
      r.box(48, 4, 8, 22, 27, 22, {
        ...top,
        back: grain(lighten(wood, -0.2)),
        left: (u, v) => (v % 11 === 10 ? lighten(wood, -0.5) : Math.abs(u - 11) < 3 && v % 11 === 4 ? 0xf2c46b : grain(lighten(wood, -0.08))(u, v)),
      })
      r.box(0, 0, 30, 72, 34, 3, top)
      // Desk mat, keyboard, mouse
      r.box(22, 17, 33, 44, 15, 1, 0x3c3666, { edge: false, cast: false })
      r.box(26, 20, 34, 27, 9, 2, {
        top: (u, v) => (u % 3 === 2 || v % 3 === 2 ? 0x8d86a8 : v < 3 && u > 23 ? 0xc9768f : 0xe6e0ee), left: 0xaaa2c0, right: 0x8d86a8,
      }, { edge: false })
      r.box(57, 22, 34, 4, 6, 2, 0xe6e0ee, { edge: false })
      // Monitor
      r.box(37, 7, 33, 16, 9, 1, 0x2c2946)
      r.box(43, 9, 34, 5, 3, 7, 0x2c2946)
      r.box(21, 8, 40, MONITOR.w + 4, 4, MONITOR.h + 4, { top: 0x3c3860, left: 0x1f1d34, right: 0x2a2744 })
      r.box(23, 11, 42, MONITOR.w, 1, MONITOR.h, { left: 0x101020 }, { surf: SURF.monitor, glow: 1, edge: false })
      // Pens, a small succulent, speakers, a snack, a photo and notes stuck to the screen
      r.cone(12, 9, 33, 2, 2.5, 5, 0x5f86d8, 0x2a2438, { cast: false })
      for (const [x, y, c] of [[11, 8, 0xf2b56b], [13, 9, 0xe0708a], [12, 10, 0x6fc0a0]]) r.box(x, y, 38, 1, 1, 3, c, { edge: false, cast: false })
      for (const x of [16, 73 - 4]) { if (x < 60) r.box(x, 8, 33, 4, 5, 10, { top: 0x4a4570, left: (u, v) => (Math.hypot(u - 1.5, v - 6) < 1.8 ? 0x8d86a8 : 0x2a2648), right: 0x232040 }, { edge: false, cast: false }) }
      r.cone(68, 6, 33, 2, 2.5, 4, 0xe8dcc4, 0x4a3038, { cast: false })
      for (const [dx, dy] of [[0, 0], [2, 1], [-2, 1], [0, 2]]) r.ball(68 + dx, 6 + dy, 38.5, 1.6, 1.6, 2, dx ? 0x5f9c70 : 0x8fcf90, { cast: false })
      r.box(24, 12, 69, 5, 1, 5, { left: (_, v) => (v === 1 || v === 3 ? 0xc9a050 : 0xffe080) }, { edge: false, cast: false })
      r.box(64, 12, 68, 4, 1, 5, { left: (_, v) => (v === 2 ? 0xb85a78 : 0xff9ab0) }, { edge: false, cast: false })
      r.cone(62, 14, 33, 3.5, 4.5, 2, 0xe8dcc4, 0xd89a50, { cast: false })
      r.box(60, 13, 35, 2, 2, 1, 0xf0c070, { edge: false, cast: false })
      r.box(63, 14, 35, 2, 2, 1, 0xe0a050, { edge: false, cast: false })
      // Headphones on their hook, and cables tidied as well as they ever are
      r.box(72, 20, 22, 1, 7, 9, { right: (u, v) => { const d = Math.hypot(u - 3, v - 3); return (d > 2.4 && d < 3.9 && v < 5) || (v > 4 && (u < 2 || u > 4)) ? 0x2c2946 : -1 } }, { edge: false, cast: false })
      r.box(24, 3, 1, 22, 1, 20, { left: (u, v) => (v === Math.round(16 - Math.sin((u / 22) * 3) * 5) || v === Math.round(10 + Math.sin((u / 22) * 3.1) * 6) ? 0x1a182c : -1) }, { edge: false, cast: false })
      // Mug and a stack of notes
      r.cone(14, 26, 33, 3, 3, 6, 0xe8dcc4, 0x4a2c34, { cast: false })
      r.box(3, 20, 33, 8, 8, 2, 0xe6e0ee)
      r.box(3, 21, 35, 7, 7, 1, 0xf2c46b)
    },
  },
  {
    id: 'tower', label: 'Computer tower', action: 'computer', hint: 'Use the computer', w: 13, d: 24, x: 16, y: 5, on: 'desk',
    build(r) {
      r.box(0, 0, 0, 13, 24, 27, { top: 0x3a3660, left: 0x292645, right: 0x211f3a })
      r.box(2, 23, 5, 9, 1, 19, { left: (u, v) => (Math.hypot(u - 4, (v % 9) - 4) < 4 ? 0xffffff : 0x1a182c) }, { surf: SURF.tower, glow: 1, edge: false })
    },
  },
  {
    id: 'desklamp', label: 'Desk lamp', action: 'lamp:desklamp', w: 10, d: 10, x: 3, y: 4, on: 'desk', optional: true,
    build(r, { room }) {
      r.cone(4, 5, 33, 4, 4, 1, 0x3c3860)
      r.cone(4, 5, 34, 1, 1, 14, 0x8d86a8)
      lampShade(r, 4, 5, 47, 1.25, room.lamps.desklamp)
    },
  },
  {
    id: 'bed', label: 'Bed', action: 'sleep', hint: 'Sleep until morning or evening', w: 84, d: 52, x: 0, y: 94,
    build(r, { wood, bed }) {
      r.box(0, 0, 0, 4, 52, 36, { ...wooden(wood), right: (u, v) => (v > 3 && v < 20 && u > 3 && u < 48 ? lighten(wood, (u % 9 === 0 ? -0.35 : 0.05)) : wood) })
      r.box(4, 0, 4, 79, 52, 7, wooden(wood))
      r.box(8, 3, 0, 4, 4, 4, lighten(wood, -0.4))
      r.box(77, 46, 0, 4, 4, 4, lighten(wood, -0.4))
      r.box(8, 45, 0, 4, 4, 4, lighten(wood, -0.4))
      r.box(4, 1, 11, 78, 50, 8, { top: 0xe8e0ee, left: 0xcfc4dc, right: 0xb9aecb })
      const quilt = (u: number, v: number) => {
        const [a, b] = [Math.floor(u / 8), Math.floor(v / 8)]
        const c = (a + b) % 2 ? bed : lighten(bed, 0.12)
        if (u % 8 === 0 || v % 8 === 0) return lighten(bed, -0.18)
        return (a * 3 + b * 5) % 7 === 0 && Math.abs((u % 8) - 4) + Math.abs((v % 8) - 4) < 3 ? 0xf0c987 : c
      }
      r.box(30, 0, 11, 53, 52, 10, { top: quilt, left: (u, v) => (v > 7 ? lighten(bed, -0.3) : quilt(u, v + 3)), right: (u, v) => (v > 7 ? lighten(bed, -0.35) : quilt(u, v + 3)) })
      r.box(24, 0, 11, 7, 52, 11, { top: lighten(bed, 0.42), left: lighten(bed, 0.3), right: lighten(bed, 0.2) })
      r.ball(14, 14, 23, 8, 11, 5, 0xf3ecf6)
      r.ball(14, 37, 23, 8, 11, 5, 0xf3ecf6)
      r.ball(20, 26, 25, 5, 8, 6, (u, v) => ((u + v) % 40 < 6 ? 0xf0b0c0 : 0xc9768f))
      // A knitted throw over the foot, a rabbit, and a notebook somebody fell asleep on
      r.box(66, 0, 21, 12, 53, 1, { top: (u, v) => (v % 6 < 2 ? 0xf6e4c4 : u % 4 === 0 ? 0xb85a50 : 0xd87860) }, { edge: false, cast: false })
      r.box(66, 52, 9, 12, 1, 13, { left: (u, v) => (v > 10 ? (u % 2 ? 0xf6e4c4 : -1) : u % 4 === 0 ? 0xb85a50 : v % 6 < 2 ? 0xf6e4c4 : 0xd87860) }, { edge: false, cast: false })
      r.ball(13, 25, 29, 3, 3, 3.5, 0xf0e4d8, { cast: false })
      r.ball(14, 25, 34, 2.6, 2.6, 2.6, 0xf0e4d8, { cast: false })
      for (const y of [24, 27]) r.ball(13, y, 38.5, 1, 1, 3, 0xe0c0c0, { cast: false })
      r.box(42, 34, 21, 10, 8, 1, { top: (u, v) => (u === 4 ? 0xb9a890 : v % 2 && u % 5 && v < 6 ? 0x9a94b8 : 0xfbf3e6) }, { edge: false, cast: false })
      r.box(53, 37, 21, 1, 5, 1, 0xf2b56b, { edge: false, cast: false })
    },
  },
  {
    id: 'nightstand', label: 'Bedside lamp', action: 'lamp:nightstand', w: 20, d: 18, x: 0, y: 150, optional: true,
    build(r, { wood, room }) {
      r.box(1, 0, 0, 18, 18, 22, { ...wooden(wood), side: grain(lighten(wood, -0.2)), right: (u, v) => (v === 10 || v === 0 ? lighten(wood, -0.45) : Math.abs(u - 9) < 2 && v % 10 === 5 ? 0xf2c46b : grain(lighten(wood, -0.1))(u, v)) })
      r.cone(9, 9, 22, 3, 2, 6, 0x8fa8e0)
      r.box(12, 2, 22, 5, 4, 4, { top: 0x4a4570, left: 0x2a2648, right: (u, v) => (v > 0 && v < 3 && u !== 1 ? 0xff7a6a : 0x2a2648) }, { edge: false, cast: false })
      r.box(11, 12, 22, 7, 5, 1, 0x3f7a6c, { edge: false, cast: false })
      r.box(12, 12, 23, 6, 5, 1, 0xe0a050, { edge: false, cast: false })
      r.cone(4, 14, 22, 1.5, 1.8, 4, 0xbcd8e8, 0xe4f4fa, { cast: false })
      lampShade(r, 9, 9, 28, 1.5, room.lamps.nightstand)
    },
  },
  {
    id: 'table', label: 'Pixel Go', action: 'go', hint: 'Pick up the Pixel Go', w: 34, d: 28, x: 104, y: 92,
    build(r, { wood }) {
      for (const [x, y] of [[2, 2], [29, 2], [2, 23], [29, 23]]) r.box(x, y, 1, 3, 3, 11, lighten(wood, -0.3))
      r.box(0, 0, 12, 34, 28, 3, wooden(wood))
      // Magazines on the shelf below, a plate of cookies and a pencil
      r.box(3, 3, 4, 28, 22, 1, lighten(wood, -0.2), { edge: false, cast: false })
      r.box(8, 12, 5, 12, 10, 2, { top: (_, v) => (v < 3 ? 0xf2b56b : 0xc9566f), left: 0xe6dcc4, right: 0xe6dcc4 }, { edge: false, cast: false })
      r.cone(28, 22, 15, 4, 4.5, 1, 0xe8e0ee, 0xf6f0f8, { cast: false })
      for (const [x, y] of [[27, 21], [30, 23], [27, 24]]) r.cone(x, y, 16, 1.6, 1.6, 1, 0xa85a30, 0xd89050, { cast: false })
      r.box(5, 3, 15, 8, 1, 1, 0xffd070, { edge: false, cast: false })
      // Pixel Go lying face up
      r.box(5, 8, 15, 24, 13, 2, {
        top(u, v) {
          if ((u === 0 || u === 23) && (v === 0 || v === 12)) return -1
          if (u < 6) return (u === 3 && v > 3 && v < 9) || (v === 6 && u > 0 && u < 6) ? 0x2a2744 : 0xf0e2c8
          if (u > 17) return (u === 20 && v === 7) || (u === 21 && v === 4) ? 0xe0708a : 0xf0e2c8
          return v < 1 || v > 11 ? 0xf0e2c8 : 0x2a2744
        }, left: 0xc4a888, right: 0xb09478,
      }, { edge: false })
      r.box(12, 10, 16, 10, 9, 1, { top: 0xffffff }, { surf: SURF.go, glow: 1, edge: false })
      r.cone(29, 4, 15, 2.5, 2.5, 5, 0x8fa8e0, 0x5a3a34, { cast: false })
    },
  },
  {
    id: 'chair', label: 'Desk chair', action: 'chair', hint: 'Give it a spin', w: 24, d: 24, x: 128, y: 40, optional: true,
    build(r, { curtain }) {
      const c = lighten(curtain, -0.12)
      for (const [x, y] of [[4, 11], [19, 11], [11, 4], [11, 19]]) r.box(x, y, 1, 3, 3, 2, 0x2c2946, { cast: false })
      r.box(5, 12, 3, 16, 2, 2, 0x3c3860, { cast: false })
      r.box(12, 5, 3, 2, 16, 2, 0x3c3860, { cast: false })
      r.cone(13, 13, 4, 1.5, 1.5, 10, 0x8d86a8)
      r.box(3, 3, 14, 20, 20, 4, { top: lighten(c, 0.12), left: c, right: lighten(c, -0.14) })
      r.box(5, 21, 20, 16, 3, 18, { top: lighten(c, 0.2), left: (u, v) => (v === 9 ? lighten(c, -0.3) : c), right: lighten(c, -0.14) })
    },
  },
  {
    id: 'beanbag', label: 'Floor cushion', action: 'cushion', hint: 'Fluff the cushion', w: 40, d: 40, x: 86, y: 130, optional: true,
    build(r) {
      const c = 0x7c3f5e
      r.cone(20, 20, 0, 19, 20, 5, 0x3f2a48, c, { cast: false })
      r.box(0, 0, 5, 40, 40, 2, {
        top(u, v) {
          const [x, y] = [u - 19.5, v - 19.5]
          const d = Math.hypot(x, y)
          if (d > 19) return -1
          if (d < 7) return d < 5 ? 0x8a4664 : 0xc4607a
          const a = ((Math.atan2(y, x) / Math.PI + 1) * 4) % 1
          return d > 17.5 ? 0x5a3050 : a < 0.5 / (d / 7) * 0.35 ? 0x5a3050 : d < 9 ? 0x94506e : c
        },
      }, { edge: false, cast: false })
      r.shadow(6, 6, 28, 28, 6)
      r.box(9, 22, 7, 9, 7, 1, { top: (u, v) => (u === 4 ? 0xa89878 : v % 2 && u % 4 ? 0xb0a898 : 0xfbf3e6) }, { edge: false, cast: false })
    },
  },
  {
    id: 'floorlamp', label: 'Floor lamp', action: 'lamp:floorlamp', w: 16, d: 16, x: 3, y: 0, optional: true,
    build(r, { room }) {
      r.cone(8, 8, 0, 6, 5, 2, 0x3c3860)
      r.cone(8, 8, 2, 1, 1, 48, 0x8d86a8)
      lampShade(r, 8, 8, 48, 2, room.lamps.floorlamp)
    },
  },
  {
    id: 'plant', label: 'Potted plant', action: 'plant', hint: 'Water the plant', w: 18, d: 18, x: 138, y: 146, optional: true,
    build(r, { room }) {
      const { growth } = room.plant
      const dry = isDry(room)
      r.cone(9, 9, 0, 6, 8, 12, 0xc97a5c, dry ? 0x8a6a58 : 0x4a3038)
      r.shadow(4, 4, 10, 10, 12)
      const up = 10 + growth * 3
      r.cone(9, 9, 12, 1, 1, up, 0x5a6a4a)
      const g = dry ? [0x8a8a50, 0x9a9458, 0x7a7a48] : [0x3f7a5c, 0x4f9068, 0x64a878]
      const s = 4.5 + growth * 0.6
      for (let i = 0; i < 4 + growth; i++) {
        const a = i * 2.4
        const spread = i === 3 + growth ? 0 : 6.5
        leaf(r, 9 + Math.cos(a) * spread, 9 + Math.sin(a) * spread, 12 + up * (0.55 + (i / (4 + growth)) * 0.55) - (dry ? 4 : 0), s, g[i % 3])
      }
      if (growth >= 5 && !dry) for (let i = 0; i < 6; i++) r.ball(9 + Math.cos(i * 1.9) * 8, 9 + Math.sin(i * 1.9) * 8, 24 + ((i * 7) % 17), 2, 2, 1.8, i % 2 ? 0xffb0c0 : 0xfff0d8, { cast: false })
    },
  },
  {
    id: 'guitar', label: 'Guitar', action: 'guitar', hint: 'Strum it', hung: true, w: 20, d: 9, x: 57, y: 1, optional: true,
    build(r) {
      const body = (u: number, v: number) => {
          const y = 57 - v
          const [a, b] = [Math.hypot((u - 9.5) / 9.5, (y - 10) / 10), Math.hypot((u - 9.5) / 7.5, (y - 23) / 8)]
          if (Math.hypot(u - 9.5, y - 18) < 3) return 0x2a1a24
          if (Math.abs(u - 9.5) < 1 && y > 8 && y < 52) return 0xf0dcc0
          if (Math.abs(u - 9.5) < 2 && y > 18 && y < 52) return y % 4 === 0 ? 0xa88a78 : 0x4a2c34
          if (Math.abs(u - 9.5) < 3 && y >= 51) return y % 3 ? 0x6a3c3c : 0xd9d3e8
          const m = Math.min(a, b)
          return m > 1 ? -1 : m > 0.86 ? 0x6a3230 : v % 7 === 0 ? 0xc8784a : 0xd6874f
      }
      r.box(0, 5, 0, 20, 3, 58, { left: body, back: body }, { edge: false, cast: false })
    },
  },
  {
    id: 'radio', label: 'Radio', action: 'radio', hint: 'Play or pause music', w: 16, d: 9, x: 156, y: 84, optional: true,
    build(r, { wood }) {
      r.cone(8, 8, 0, 8, 8, 14, lighten(wood, -0.15), lighten(wood, 0.12))
      r.shadow(3, 3, 10, 10, 14)
      r.box(1, 4, 15, 14, 6, 9, { top: 0xc4605e, right: 0x8a3e48, back: 0x8a3e48, left: (u, v) => (u < 7 ? ((u + v) % 2 ? 0x3a2030 : 0xb4584e) : v < 5 && u > 7 && u < 13 ? 0xffd88e : v > 5 && u % 3 === 0 ? 0xf0dcc0 : 0xb4584e) }, { edge: false })
      r.box(13, 5, 24, 1, 1, 8, 0xd9d3e8, { edge: false })
    },
  },
  {
    id: 'cat', label: 'Cat', action: 'cat', hint: 'Pet the cat', w: 18, d: 16, x: 78, y: 48, optional: true,
    build(r) {
      const c = 0x3c3a58
      const fur = (u: number) => (Math.abs(u % 26) < 6 ? 0x302e48 : c)
      r.ball(8, 8, 5, 8, 7, 6, fur)
      r.ball(14, 11, 8, 4.5, 4.5, 4, c)
      r.ball(15, 8, 12, 1.2, 1.2, 2.2, 0x302e48)
      r.ball(12, 13, 12, 1.2, 1.2, 2.2, 0x302e48)
      r.ball(6, 15, 2.5, 7, 2, 2, fur)
      r.ball(17, 14, 8, 1.5, 1.5, 1, 0xe8dcc4)
    },
  },
  {
    id: 'stove', label: 'Wood stove', action: 'lamp:stove', w: 22, d: 18, x: 79, y: 0, optional: true,
    build(r, { room }) {
      const lit = room.lamps.stove !== false
      const iron = 0x4a4460
      for (const [x, y] of [[2, 2], [17, 2], [2, 13], [17, 13]]) r.box(x, y, 0, 3, 3, 5, 0x2e2a42)
      r.box(1, 1, 5, 20, 15, 22, {
        top: lighten(iron, 0.12), right: iron, back: iron,
        left: (u, v) => (u < 2 || u > 17 || v < 3 || v > 16 ? (v === 19 && u > 6 && u < 13 ? 0xd6a45c : iron) : 0x2a2030),
      })
      r.box(3, 16, 11, 16, 1, 13, { left: (u, v) => (u % 5 === 0 || v === 0 || v === 12 ? 0x6a6284 : lit ? 0xff9a4a : 0x201a2c) }, lit ? { surf: SURF.fire, glow: 1, edge: false } : { edge: false })
      r.box(0, 0, 27, 22, 17, 2, lighten(iron, 0.2))
      // Kettle, and a stub of flue running into the wall
      r.cone(7, 9, 29, 4, 3, 6, 0xc4605e, 0xe08a78)
      r.box(15, 3, 29, 4, 4, 11, iron)
      r.box(15, 0, 37, 4, 4, 4, iron)
    },
  },
  {
    id: 'bowl', label: 'Cat bowl', action: 'bowl', hint: 'Fill the bowl', w: 10, d: 10, x: 62, y: 34, optional: true,
    build(r, { room }) {
      r.cone(5, 5, 0, 5, 4, 4, 0xe0708a, Date.now() - room.fedAt < 600_000 ? 0xa8683c : 0x9c3f63)
    },
  },
  {
    id: 'crate', label: 'Crate of records', action: 'records', hint: 'Flip through the records', w: 20, d: 14, x: 152, y: 104, optional: true,
    build(r, { wood }) {
      const slats = (u: number, v: number) => (v % 5 === 4 ? lighten(wood, -0.55) : u < 2 || u > 17 ? lighten(wood, -0.12) : lighten(wood, 0.16))
      r.box(0, 0, 0, 20, 14, 12, { top: lighten(wood, -0.6), left: slats, right: slats })
      for (let k = 0; k < 8; k++) r.box(2 + k * 2, 2, 3, 2, 10, 13 + (k % 3), { top: 0xf0e4d0, left: 0xe0d0b8, right: (u, v) => (Math.hypot(u - 5, v - 5) < 3 ? 0x241c44 : [0xc9566f, 0xf2b56b, 0x5f86d8, 0x6fc0a0][k % 4]), side: [0x8a63b0, 0xe0708a, 0x3f7a6c, 0xe6dcc4][k % 4] }, { edge: false, cast: false })
    },
  },
  {
    id: 'backpack', label: 'Backpack', action: 'backpack', hint: 'Look in the backpack', w: 14, d: 12, x: 160, y: 40, optional: true,
    build(r) {
      const c = 0xd0823c
      r.ball(7, 5, 9, 6.5, 4.5, 10, (u) => (Math.abs(u) < 3 ? 0x9c5a2c : c))
      r.ball(7, 9, 6, 5, 2.5, 5, lighten(c, 0.14))
      r.box(4, 11, 8, 6, 1, 1, 0x5a3428, { edge: false, cast: false })
      r.box(9, 11, 3, 2, 1, 3, 0x6fc0a0, { edge: false, cast: false })
      r.shadow(2, 2, 10, 8, 16)
    },
  },
  {
    id: 'telescope', label: 'Telescope', action: 'telescope', hint: 'Look at the sky', w: 18, d: 18, x: 24, y: 152, optional: true,
    build(r, { wood }) {
      const leg = lighten(wood, -0.1)
      for (let z = 0; z < 26; z++) {
        const k = 1 - z / 26
        for (const [x, y] of [[-7, -5], [7, -5], [0, 7]]) r.box(Math.round(8 + x * k), Math.round(8 + y * k), z, 2, 2, 1, leg, { edge: false, cast: false })
      }
      r.ball(9, 9, 27, 2.5, 2.5, 2.5, 0x4a4570, { cast: false })
      // The tube leans up toward the window
      for (let i = 0; i < 20; i++) r.ball(17 - i, 9, 25 + i * 0.5, 2.6, 2.6, 2.6, i > 16 ? 0xf2c46b : i < 2 ? 0x2a2648 : 0x5f86a8, { cast: false })
      r.shadow(5, 5, 8, 8, 30)
    },
  },
  {
    id: 'slippers', label: 'Slippers', action: 'slippers', hint: 'Try them on', w: 12, d: 14, x: 87, y: 112, flat: true, optional: true,
    build(r) {
      for (const [x, y] of [[0, 1], [6, 0]]) {
        r.box(x, y, 1, 4, 10, 2, { top: (_, v) => (v > 5 ? 0xe89ab0 : 0xf6e4d8), left: 0xb8607f, right: 0xb8607f }, { edge: false, cast: false })
        r.ball(x + 2, y + 8, 3.5, 2.4, 2.6, 2, 0xe89ab0, { cast: false })
      }
    },
  },
  {
    id: 'yarn', label: 'Ball of yarn', action: 'yarn', hint: 'Roll it to the cat', w: 14, d: 10, x: 50, y: 66, flat: true, optional: true,
    build(r) {
      r.ball(5, 5, 3.5, 3.5, 3.5, 3.5, (u, v) => ((u + v * 2 + 400) % 24 < 8 ? 0xffb0a0 : 0xe8705c), { cast: false })
      r.box(8, 5, 0, 6, 5, 1, { top: (u, v) => (v === Math.round(2 + Math.sin(u * 1.3) * 2) ? 0xe8705c : -1) }, { edge: false, cast: false })
    },
  },
  {
    id: 'comics', label: 'Comics', w: 22, d: 20, x: 30, y: 50, flat: true, optional: true,
    build(r) {
      const page = (a: Color, b: Color) => (u: number, v: number) => (u === 0 || v === 0 || u === 9 || v === 11 ? 0xf6ecd6 : v < 4 ? a : (u + v) % 5 === 0 ? 0xffe2a0 : b)
      r.box(1, 2, 0, 10, 12, 1, { top: page(0xffd070, 0x5f86d8), left: 0xd8ccb8, right: 0xd8ccb8 }, { edge: false, cast: false })
      r.box(9, 7, 1, 10, 12, 1, { top: page(0xff8a7a, 0x6fc0a0), left: 0xd8ccb8, right: 0xd8ccb8 }, { edge: false, cast: false })
    },
  },
  {
    id: 'fishtank', label: 'Fish tank', action: 'fish', hint: 'Feed the fish', w: 36, d: 16, x: 134, y: 112, optional: true, extra: true,
    build(r, { wood }) {
      r.box(0, 0, 0, 36, 16, 20, wooden(wood))
      r.box(2, 1, 20, FISH.w, 14, FISH.h, { top: 0x9ad4e4, left: 0, right: 0 }, { surf: SURF.fish, glow: 1, edge: false })
      r.box(1, 0, 38, 34, 16, 2, 0x2c2946)
    },
  },
  {
    id: 'lava', label: 'Lava lamp', action: 'lamp:lava', w: 12, d: 12, x: 26, y: 154, optional: true, extra: true,
    build(r, { wood, room }) {
      r.cone(6, 6, 0, 6, 6, 16, lighten(wood, -0.1), lighten(wood, 0.12))
      r.cone(6, 6, 16, 4, 3, 4, 0xb9b0d0)
      const on = room.lamps.lava !== false
      r.box(3, 3, 20, 6, 6, 16, { top: 0x5a2a6a, left: 0x5a2a6a, right: 0x5a2a6a }, on ? { surf: SURF.lava, glow: 1, edge: false } : { edge: false })
      r.cone(6, 6, 36, 3, 2, 4, 0xb9b0d0)
    },
  },
  {
    id: 'teddy', label: 'Teddy bear', action: 'teddy', hint: 'Give a hug', w: 16, d: 14, x: 60, y: 56, optional: true, extra: true,
    build(r) {
      const c = 0xb07a4e
      r.ball(7, 7, 7, 6, 6, 7, c)
      r.ball(3, 12, 3, 3, 3.5, 3, lighten(c, 0.1))
      r.ball(12, 12, 3, 3, 3.5, 3, lighten(c, 0.1))
      r.ball(8, 8, 17, 5, 5, 5, lighten(c, 0.05))
      r.ball(4, 6, 21, 2, 2, 2, c)
      r.ball(12, 6, 21, 2, 2, 2, c)
      r.ball(10, 12, 16, 2, 2, 2, 0xe8cfa8)
      r.shadow(3, 3, 9, 9, 18)
    },
  },
  {
    id: 'cactus', label: 'Cactus', action: 'cactus', hint: 'Touch the cactus', w: 12, d: 12, x: 160, y: 124, optional: true, extra: true,
    build(r) {
      const c = 0x5f9c70
      r.cone(6, 6, 0, 4, 5, 8, 0xe0b060, 0x6a4a3a)
      const spikes = (u: number, v: number) => ((u + v) % 5 === 0 ? 0xe8f0d0 : c)
      r.ball(6, 6, 18, 4, 4, 11, spikes)
      r.ball(10, 3, 19, 2.5, 2.5, 5, spikes)
      r.ball(6, 6, 30, 2, 2, 1.5, 0xff8fa8)
      r.shadow(3, 3, 6, 6, 26)
    },
  },
  {
    id: 'fridge', label: 'Mini fridge', action: 'fridge', hint: 'Look for a snack', w: 24, d: 22, x: 60, y: 146, optional: true, extra: true,
    build(r) {
      const door = (u: number, v: number) => (v === 13 ? 0x4e8a88 : (u > 17 && u < 20 && ((v > 4 && v < 11) || (v > 17 && v < 27))) ? 0xf0eaf4 : v > 18 && v < 23 && u > 4 && u < 8 ? 0xf2b56b : v > 22 && v < 27 && u > 9 && u < 13 ? 0xe0708a : 0x8fcac4)
      r.box(0, 0, 0, 24, 20, 38, { top: 0xa8dcd4, left: door, right: 0x6aa8a4, back: 0x5a908e })
    },
  },
]

export const itemById = (id: string) => ITEMS.find((i) => i.id === id)
export interface Place { x: number; y: number; rot?: number }
export function placeOf(room: RoomState, i: Item): Required<Place> {
  if (i.on) {
    const p = itemById(i.on)!
    const at = placeOf(room, p)
    const [x, y] = quarter(at.rot, i.x, i.y, i.w, i.d, p.w, p.d)
    return { x: at.x + x, y: at.y + y, rot: at.rot }
  }
  if (i.id === 'cat') return { ...catPlace(room), rot: room.place.cat?.rot ?? 0 }
  const p = room.place[i.id]
  return { x: p?.x ?? i.x, y: p?.y ?? i.y, rot: p?.rot ?? 0 }
}
/** A piece's footprint as it stands, after turning. */
export const sizeOf = (i: Item, rot: number) => (rot % 2 ? { w: i.d, d: i.w } : { w: i.w, d: i.d })
/** Room position of a point on a piece, given in the piece's own coordinates. */
export function spot(room: RoomState, id: string, dx: number, dy: number) {
  const i = itemById(id)!
  const p = placeOf(room, i)
  const [x, y] = quarter(p.rot, dx, dy, 1, 1, i.w, i.d)
  return { x: p.x + x, y: p.y + y }
}

// The cat's favorite places, as (piece, dx, dy, height). The first is its own spot on the floor.
const CAT_SPOTS: [string, number, number, number][] = [['', 0, 0, 0], ['bed', 52, 18, 21], ['beanbag', 11, 12, 7], ['rug', 6, 28, 1], ['bowl', -14, -3, 0], ['stove', 3, 22, 0], ['yarn', 12, -4, 0]]
export function catSpots(room: RoomState) { return CAT_SPOTS.flatMap(([on], i) => (!on || !room.hidden.includes(on) ? [i] : [])) }
function catPlace(room: RoomState) {
  const [on, dx, dy] = CAT_SPOTS[room.catSpot] ?? CAT_SPOTS[0]
  const home = room.place.cat ?? itemById('cat')!
  if (!on || room.hidden.includes(on)) return { x: home.x, y: home.y }
  const host = itemById(on)!
  const p = placeOf(room, host)
  const [x, y] = quarter(p.rot, dx, dy, 18, 16, host.w, host.d)
  return { x: Math.max(0, Math.min(N - 18, p.x + x)), y: Math.max(0, Math.min(N - 18, p.y + y)) }
}
export const catHeight = (room: RoomState) => { const c = CAT_SPOTS[room.catSpot]; return c && !room.hidden.includes(c[0]) ? c[3] : 0 }

export const isDry = (room: RoomState) => Date.now() - room.plant.at > 3 * 86_400_000

/** Keep a piece inside the room, and hung things on their wall. */
export function clampPlace(i: Item, x: number, y: number, rot = 0) {
  const { w, d } = sizeOf(i, rot)
  return { x: Math.round(Math.max(0, Math.min(N - w, x))), y: i.hung ? i.y : Math.round(Math.max(0, Math.min(N - d, y))), rot }
}

export function overlaps(room: RoomState, i: Item, p: Place) {
  if (i.flat || i.on || i.id === 'cat') return false
  const a = sizeOf(i, p.rot ?? 0)
  return ITEMS.some((o) => {
    if (o === i || o.flat || o.on || o.id === 'cat' || room.hidden.includes(o.id)) return false
    const q = placeOf(room, o)
    const b = sizeOf(o, q.rot)
    return p.x < q.x + b.w - 2 && q.x < p.x + a.w - 2 && p.y < q.y + b.d - 2 && q.y < p.y + a.d - 2
  })
}

/** The free place nearest to where a piece would like to stand, or null when the room is full. */
export function freePlace(room: RoomState, i: Item, want: Place): Required<Place> | null {
  let best: Required<Place> | null = null
  let far = Infinity
  for (let y = 0; y <= N; y += 4) for (let x = 0; x <= N; x += 4) {
    const p = clampPlace(i, x, y, want.rot)
    const d = Math.hypot(p.x - want.x, p.y - want.y)
    if (d < far && !overlaps(room, i, p)) { best = p; far = d }
  }
  return best
}

export const THEMES: Record<string, { name: string; room: Partial<RoomState> }> = {
  cozy: { name: 'Cozy', room: { wall: 'sage', wallPattern: 'stripes', floor: 'honey', floorPattern: 'planks', wood: 'teak', rug: 'ocean', bed: 'forest', curtain: 'rose', led: '#ff9a4a', ledOn: false } },
  midnight: { name: 'Midnight', room: { wall: 'ink', wallPattern: 'stars', floor: 'slate', floorPattern: 'planks', wood: 'ebony', rug: 'dusk', bed: 'indigo', curtain: 'navy', led: '#8a5cff', ledOn: true } },
  blossom: { name: 'Blossom', room: { wall: 'sakura', wallPattern: 'dots', floor: 'ash', floorPattern: 'herringbone', wood: 'birch', rug: 'blossom', bed: 'rose', curtain: 'white', led: '#ff6f91', ledOn: false } },
  cabin: { name: 'Cabin', room: { wall: 'sand', wallPattern: 'bricks', floor: 'walnut', floorPattern: 'planks', wood: 'teak', rug: 'ember', bed: 'cream', curtain: 'gold', led: '#ff9a4a', ledOn: false } },
  arcade: { name: 'Arcade', room: { wall: 'plum', wallPattern: 'checks', floor: 'slate', floorPattern: 'tiles', wood: 'ebony', rug: 'blossom', bed: 'plum', curtain: 'lilac', led: '#ff6f91', ledOn: true } },
  seaside: { name: 'Seaside', room: { wall: '#8fb8cc', wallPattern: 'stripes', floor: 'ash', floorPattern: 'planks', wood: 'snow', rug: 'ocean', bed: 'cream', curtain: 'white', led: '#4fa8ff', ledOn: false } },
}

/** Things that belong to the walls. Ids sit above the furniture's. */
export const FIXTURES = {
  200: { id: 'curtains', label: 'Curtains', action: 'curtains' },
  202: { id: 'door', label: 'Door', action: 'door' },
  203: { id: 'photo', label: 'Picture frame', action: 'photo', hint: 'Put your own photo in the frame' },
  204: { id: 'clock', label: 'Wall clock', action: 'clock', hint: 'Check the time' },
  205: { id: 'poster', label: 'Poster', action: 'poster', hint: 'Swap the poster' },
} as const
export interface Thing { id: string; label: string; action?: Action; hint?: string }
export const ID_CURTAIN_L = 200
export const ID_CURTAIN_R = 201
const ID_DOOR = 202
const ID_PHOTO = 203
const ID_CLOCK = 204
const ID_POSTER = 205
/** Is the wall at x=0, y=0, x=N, y=N on show? */
export const wallShown = (turn: number) => ({ x0: turn === 0 || turn === 3, y0: turn < 2, xN: turn === 1 || turn === 2, yN: turn > 1 })
export const DOOR = { y: 58, w: 36, h: 76 }

function shell(r: Raster, c: Ctx) {
  const wall = pick('wall', c.room.wall)
  const floor = pick('floor', c.room.floor)
  const brick = 0x7a3638
  const printed = (wall: Color, u: number, v: number): Color => {
    const [a, b] = [(u + (Math.floor(v / 14) % 2) * 9) % 18, v % 14]
    switch (c.room.wallPattern) {
      case 'plain': return wall
      case 'stars': return (a === 9 && b > 4 && b < 8) || (b === 6 && a > 7 && a < 11) ? lighten(wall, 0.5) : wall
      case 'dots': return Math.hypot(a - 9, b - 7) < 2.3 ? lighten(wall, 0.35) : wall
      case 'checks': return (Math.floor(u / 11) + Math.floor(v / 11)) % 2 ? lighten(wall, 0.14) : lighten(wall, -0.08)
      case 'bricks': return v % 7 === 0 || (u + (Math.floor(v / 7) % 2) * 8) % 16 === 0 ? lighten(wall, -0.25) : lighten(wall, rnd(Math.floor((u + (Math.floor(v / 7) % 2) * 8) / 16), Math.floor(v / 7)) * 0.16 - 0.08)
      default: { const at = u % 18; return at < 9 ? (at === 0 || at === 8 ? lighten(wall, 0.2) : lighten(wall, 0.1)) : lighten(wall, -0.06) }
    }
  }
  const paper = (r0: Rect | null, wall: Color) => (u: number, v: number) => {
    const z = WALL - 1 - v
    if (r0 && u >= r0.u0 && u < r0.u1 && z >= r0.z0 && z < r0.z1) return -1
    if (z < 7) return z === 6 ? lighten(brick, 0.3) : z === 4 ? lighten(brick, -0.25) : z === 0 ? lighten(brick, -0.4) : brick
    if (z > WALL - 9) return z === WALL - 9 ? lighten(brick, -0.45) : z === WALL - 7 ? lighten(brick, 0.2) : z < WALL - 3 && u % 6 < 3 ? lighten(brick, -0.16) : brick
    if (z === WALL - 10) return lighten(wall, -0.3) // shade under the crown
    if (z === 7) return lighten(wall, -0.22)
    return printed(wall, u, v)
  }
  const boards = (u: number, v: number): Color => {
    if (c.room.floorPattern === 'tiles') return u % 16 === 0 || v % 16 === 0 ? lighten(floor, -0.3) : (Math.floor(u / 16) + Math.floor(v / 16)) % 2 ? lighten(floor, 0.22) : lighten(floor, -0.06)
    if (c.room.floorPattern === 'carpet') return rnd(u, v) > 0.72 ? lighten(floor, 0.09) : rnd(u, v, 2) > 0.8 ? lighten(floor, -0.1) : floor
    if (c.room.floorPattern === 'herringbone') {
      const flip = (Math.floor(u / 22) + Math.floor(v / 22)) % 2
      const [a, b] = flip ? [u % 22, v % 22] : [v % 22, u % 22]
      return a % 7 === 0 || b === 0 ? lighten(floor, -0.32) : lighten(floor, rnd(Math.floor(a / 7), Math.floor(u / 22), Math.floor(v / 22)) * 0.2 - 0.08)
    }
    return planks(u, v)
  }
  const planks = (u: number, v: number) => {
    const row = Math.floor(v / 14)
    const seg = Math.floor((u + rnd(row, 1) * 60) / 48)
    const tone = rnd(row, seg, 5)
    const base = lighten(floor, tone * 0.2 - 0.08)
    if (v % 14 === 0) return lighten(floor, -0.38)
    if (Math.floor((u + 1 + rnd(row, 1) * 60) / 48) !== seg) return lighten(floor, -0.38)
    const [mu, mv] = [u + rnd(row, 1) * 60 - seg * 48, v % 14]
    if ((mv === 3 || mv === 11) && (mu > 3 && mu < 4.99 || mu > 44 && mu < 45.99)) return lighten(floor, -0.45) // nails
    const knot = Math.hypot(mu - 10 - rnd(row, seg, 6) * 28, (mv - 7) * 1.7)
    if (rnd(row, seg, 7) > 0.6 && knot < 4.2) return lighten(base, knot < 1.6 ? -0.4 : knot > 3 ? -0.18 : -0.06)
    if (mv === 1) return lighten(base, 0.1)
    return rnd(v, Math.floor(u / 15), seg) > 0.86 ? lighten(base, -0.12) : base
  }
  r.current = 0
  r.box(0, 0, -9, N, N, 9, { top: boards, left: (u, v) => (v < 2 ? lighten(floor, 0.1) : v === 2 ? 0x1a1630 : 0x2c2750), right: (u, v) => (v < 2 ? lighten(floor, -0.05) : v === 2 ? 0x15122a : 0x231f42) }, { edge: false, cast: false })
  const show = wallShown(r.turn)
  const cool = mix(wall, 0x3f6684, 0.42)
  const plain = lighten(wall, -0.45)
  const o = { edge: false, cast: false }
  const caps = { top: lighten(brick, 0.12), left: plain, right: plain, back: plain, side: plain }
  // Side walls also fill the far corner, which is at a different end for each camera position.
  const lead = r.turn === 1 || r.turn === 0 ? -5 : 0
  const off = (f: (u: number, v: number) => Color, by: number) => (u: number, v: number) => f(u + by, v)
  if (show.y0) r.box(0, -5, 0, N, 5, WALL, { ...caps, left: paper(WIN_R, cool) }, o)
  if (show.yN) r.box(0, N, 0, N, 5, WALL, { ...caps, back: paper(null, cool) }, o)
  // The left wall's u runs right to left, so mirror the window.
  if (show.x0) r.box(-5, lead, 0, 5, N + 5, WALL, { ...caps, right: off(paper({ ...WIN_L, u0: N - WIN_L.u1, u1: N - WIN_L.u0 }, wall), lead ? 0 : -5) }, o)
  if (show.xN) r.box(N, lead, 0, 5, N + 5, WALL, { ...caps, side: off(paper(null, wall), lead + 18) }, o)

  if (show.xN) {
    // Door, ajar or shut, with a mat of hallway light behind it
    r.current = ID_DOOR
    const { y, w, h } = DOOR
    const wd = c.wood
    r.box(N - 1, y - 4, 0, 1, w + 8, h + 4, { side: (u, v) => (u < 4 || u >= w + 4 || v < 4 ? lighten(wd, 0.2) : -1) }, o)
    r.box(N - 1, y, 0, 1, w, h, {
      side: (u, v) => c.room.doorOpen
        ? (v > h - 10 ? 0xb07a4e : u > 14 && u < 24 && v > 16 && v < 30 ? 0x8a5a6a : v < 3 ? 0xe8b070 : 0xf2cf94)
        : (u === 0 || u === w - 1 ? lighten(wd, -0.4) : (u > 5 && u < 16 || u > 19 && u < 30) && (v > 7 && v < 30 || v > 38 && v < 66) ? lighten(wd, v === 8 || v === 39 ? -0.4 : -0.16) : u > 29 && u < 33 && v > 36 && v < 40 ? 0xf2c46b : grain(wd, 1)(u, v)),
    }, { ...o, glow: c.room.doorOpen ? 0.9 : 0 })
    if (c.room.doorOpen) r.box(N - w + 6, y - 1, 0, w - 7, 2, h, { top: wd, left: grain(wd, 1), right: wd }, { edge: false, cast: false })
    r.current = 0
    // Light switch, coat hooks with a coat and scarf, and a doormat
    r.box(N - 1, y + w + 8, 42, 1, 5, 7, { side: (u, v) => (u === 2 && v > 1 && v < 5 ? 0xb8a898 : 0xf0e4d0) }, o)
    r.box(N - 2, 112, 56, 2, 34, 4, { top: lighten(wd, 0.2), side: grain(wd), left: wd, right: wd }, o)
    for (const k of [117, 128, 139]) r.box(N - 4, k, 55, 2, 2, 2, 0xf2c46b, o)
    r.box(N - 5, 113, 22, 3, 13, 34, { top: 0x3f5a7c, left: 0x34486a, right: 0x34486a, side: (u, v) => { const inn = 2 - Math.min(2, v / 5); return u < inn || u > 12 - inn ? -1 : u === 6 ? 0x2a3854 : (u === 8 && v % 7 === 4) ? 0xf2c46b : v > 18 && v < 24 && (u < 5 || u > 8) ? 0x34486a : 0x4a6a90 } }, o)
    r.box(N - 4, 136, 24, 2, 6, 31, { top: 0xc8504c, side: (u, v) => (v > 28 ? (u % 2 ? 0xf6e4c4 : -1) : Math.floor(v / 4) % 3 === 2 ? 0xf6e4c4 : 0xc8504c) }, o)
    r.box(N - 22, y + 3, 0, 18, w - 6, 1, { top: (u, v) => (u < 1 || u > 16 || v < 1 || v > w - 8 ? 0x5a4030 : (u + v) % 4 === 0 ? 0x8a6a4a : 0xa8845c) }, o)
    // Framed pictures below the clock
    for (const [py, pz, k] of [[152, 60, 0], [152, 38, 1]]) r.box(N - 1, py, pz, 1, 16, 18, { side: (u, v) => (u < 1 || v < 1 || u > 14 || v > 16 ? 0x5a3428 : u < 3 || v < 3 || u > 12 || v > 14 ? 0xf6ecd6 : k ? (Math.hypot(u - 7.5, v - 8) < 3.4 ? 0xe0708a : 0x8fc0b0) : v > 6 + Math.abs(u - 7) ? 0x4f7a6c : 0xf2b56b) }, o)
    r.current = ID_CLOCK
    r.box(N - 2, 118, 70, 2, 21, 21, { side: (u, v) => (Math.hypot(u - 10, v - 10) < 10.6 ? 0xffffff : -1) }, { ...o, surf: SURF.clock, glow: 0.35 })
  }
  if (show.yN) {
    r.current = ID_PHOTO
    r.box(58, N - 2, 50, PHOTO.w + 6, 2, PHOTO.h + 6, { top: lighten(c.wood, 0.2), back: lighten(c.wood, 0.05), left: c.wood, right: c.wood, side: c.wood }, o)
    r.box(61, N - 3, 53, PHOTO.w, 1, PHOTO.h, { back: 0xffffff }, { ...o, surf: SURF.photo, glow: 0.45 })
    r.current = 0
    // Cork board with notes, a ticket, a photo and a bit of string
    r.box(116, N - 2, 58, 48, 2, 34, { top: c.wood, left: c.wood, right: c.wood, back(u, v) {
      if (u < 2 || v < 2 || u > 45 || v > 31) return c.wood
      for (const [x, y, pw, ph, col, lines] of [[4, 5, 9, 10, 0xffe080, 1], [16, 4, 12, 9, 0xf6ecd6, 1], [31, 6, 11, 13, 0xfbf3e6, 0], [6, 19, 12, 9, 0xff9ab0, 1], [21, 17, 8, 12, 0x9ad4c4, 1], [32, 22, 11, 6, 0xf2b56b, 0]]) {
        if (u < x || v < y || u >= x + pw || v >= y + ph) continue
        if (v === y && Math.abs(u - x - pw / 2) < 1.1) return 0xd83c50
        if (col === 0xfbf3e6) return u > x && u < x + pw - 1 && v > y && v < y + ph - 3 ? (v > y + 6 ? 0x4f7a6c : 0x8fb8e0) : col
        return lines && (v - y) % 3 === 2 && u > x && u < x + pw - 2 ? lighten(col, -0.3) : col
      }
      return rnd(u, v, 31) > 0.7 ? 0xb88858 : 0xc89868
    } }, o)
    // A floating shelf with trailing ivy, jars and little treasures
    r.box(8, N - 9, 66, 42, 9, 3, { ...wooden(c.wood), back: grain(lighten(c.wood, 0.1)) }, { edge: false })
    r.box(11, N - 7, 69, 7, 6, 6, 0xe8dcc4, o)
    for (const [ix, iz, q] of [[14, 77, 4], [11, 75, 3], [18, 76, 3], [9, 70, 2.4], [8, 64, 2.2], [10, 58, 2], [8, 53, 1.8]]) leaf(r, ix, N - 6, iz, q, 0x5f9c70)
    for (const [bx, bh, bc] of [[22, 11, 0xc9566f], [25, 9, 0x5f86d8], [28, 12, 0xe6dcc4]]) r.box(bx, N - 8, 69, 3, 6, bh, bc, o)
    r.cone(36, N - 5, 69, 3, 3, 7, 0xbcd8e8, 0xe8f4fa, { cast: false })
    r.ball(36, N - 5, 72, 2, 2, 2.4, 0xf2b56b, { cast: false })
    r.cone(44, N - 5, 69, 2, 2, 5, 0xf0e4d8, 0xfff0c4, { cast: false })
    r.box(44, N - 5, 74, 1, 1, 2, 0xffd070, { ...o, glow: 1 })
  }

  // Windows: the live view sits behind the frame.
  const W = 0xe6dcea
  const [lw, lh] = [WIN_L.u1 - WIN_L.u0, WIN_L.z1 - WIN_L.z0]
  const [rw, rh] = [WIN_R.u1 - WIN_R.u0, WIN_R.z1 - WIN_R.z0]
  const frame = (w: number, h: number) => (u: number, v: number) => u < 2 || v < 2 || u >= w - 2 || v >= h - 2 || Math.abs(u - w / 2 + 0.5) < 1 || Math.abs(v - h / 2 + 0.5) < 1 ? W : -1
  r.current = ID_CURTAIN_L
  if (show.x0) {
  r.box(-4, WIN_L.u0 - 4, WIN_L.z0 - 4, 1, lw + 8, lh + 8, { right: 0x101020 }, { surf: SURF.windowL, glow: 1, edge: false, cast: false })
  r.box(-1, WIN_L.u0, WIN_L.z0, 1, lw, lh, { right: frame(lw, lh) }, { edge: false, cast: false })
  r.box(0, WIN_L.u0 - 3, WIN_L.z0 - 3, 4, lw + 6, 3, W, { cast: false })
  }
  r.current = ID_CURTAIN_R
  if (show.y0) {
  r.box(WIN_R.u0 - 4, -4, WIN_R.z0 - 4, rw + 8, 1, rh + 8, { left: 0x101020 }, { surf: SURF.windowR, glow: 1, edge: false, cast: false })
  r.box(WIN_R.u0, -1, WIN_R.z0, rw, 1, rh, { left: frame(rw, rh) }, { edge: false, cast: false })
  r.box(WIN_R.u0 - 3, 0, WIN_R.z0 - 3, rw + 6, 4, 3, W, { cast: false })
  }

  // Curtains
  const shut = c.room.curtainsClosed
  const fold = (u: number, v: number) => lighten(c.curtain, [0.1, 0.02, -0.12, -0.26, -0.12][u % 5] - (v > 50 ? 0.05 : 0))
  const curtain = (left: boolean, at: number, w: number, z0: number, h: number) =>
    left
      ? r.box(1, at, z0, 3, w, h, { right: fold, left: lighten(c.curtain, -0.1), top: c.curtain }, { edge: false, cast: false })
      : r.box(at, 1, z0, w, 3, h, { left: fold, right: lighten(c.curtain, -0.2), top: c.curtain }, { edge: false, cast: false })
  const sizes: [boolean, Rect][] = [[true, WIN_L], [false, WIN_R]]
  for (const [left, win] of sizes) {
    if (!(left ? show.x0 : show.y0)) continue
    r.current = left ? ID_CURTAIN_L : ID_CURTAIN_R
    const w = win.u1 - win.u0
    const each = shut ? Math.floor(w / 2) + 5 : left ? 13 : 8
    const [z0, h] = [win.z0 - 6, win.z1 - win.z0 + 9]
    curtain(left, win.u0 - 5, each, z0, h)
    curtain(left, win.u1 + 5 - each, each, z0, h)
    // Ties, and small things on the sills
    if (!shut) for (const at of [win.u0 - 5, win.u1 + 5 - each]) left ? r.box(4, at, win.z0 + 14, 1, each, 3, { right: 0xf2c46b }, { edge: false, cast: false }) : r.box(at, 4, win.z0 + 14, each, 1, 3, { left: 0xf2c46b }, { edge: false, cast: false })
    if (left && !shut) {
      r.cone(3, win.u0 + 17, win.z0, 2, 2.6, 5, 0xc97a5c, 0x4a3038, { cast: false })
      for (const [dy, dz] of [[0, 9], [-2, 7], [2, 7.5]]) r.ball(3, win.u0 + 17 + dy, win.z0 + dz, 1.8, 1.8, 2.4, 0x6fb07c, { cast: false })
      r.cone(3, win.u0 + 38, win.z0, 1.8, 1.8, 5, 0xf6ecd6, 0xfff4dc, { cast: false })
      r.box(3, win.u0 + 38, win.z0 + 5, 1, 1, 2, 0xffc060, { edge: false, cast: false, glow: 1 })
    }
    if (left) r.box(2, win.u0 - 9, win.z1 + 3, 2, w + 18, 2, 0xb06a3c, { edge: false, cast: false })
    else r.box(win.u0 - 7, 2, win.z1 + 3, w + 14, 2, 2, 0xb06a3c, { edge: false, cast: false })
  }
  r.current = 0
}

export const POSTERS: ((u: number, v: number) => Color)[] = [
  // Ringed planet
  (u, v) => {
    const [x, y] = [u - 11.5, v - 12.5]
    const ring = Math.abs(Math.hypot(x, (y + x * 0.3) * 3) - 9) < 1.2
    if (Math.hypot(x, y) < 5.5) return ring && y > -x * 0.3 ? 0xf6dcc0 : y < -1 ? 0xe08a94 : 0xb8607f
    return ring ? 0xf2c46b : rnd(u, v, 9) > 0.95 ? 0xffffff : 0x2a3a5c
  },
  // Mountain at dusk
  (u, v) => (v > 9 + Math.abs(u - 11) * 1.1 ? (v < 13 + Math.abs(u - 11) * 0.6 ? 0xf3ecf6 : 0x4c5a94) : Math.hypot(u - 17, v - 6) < 3 ? 0xffe0a0 : v < 8 ? 0xb0607c : 0xe88c80),
  // Skybound islands
  (u, v) => { const isle = (x: number, y: number, r: number) => v >= y && v < y + (r - Math.abs(u - x)) * 0.9 && Math.abs(u - x) < r; return isle(7, 17, 6) || isle(16, 10, 5) ? (v === 17 || v === 10 ? 0x86cc94 : 0x4b3a72) : v < 9 ? 0x59408a : v < 17 ? 0x9a5590 : 0xf8bc84 },
  // Record
  (u, v) => { const d = Math.hypot(u - 11.5, v - 12.5); return d < 1 ? 0xf0e4d8 : d < 3.5 ? 0xe0708a : d < 9.5 ? (Math.round(d) % 2 ? 0x241c44 : 0x3a3060) : 0xf2b56b },
]

function decor(r: Raster, c: Ctx) {
  if (!c.room.hidden.includes('posters')) {
    r.current = ID_POSTER
    r.box(146, 0, 76, 24, 1, 26, { left: (u, v) => (u < 1 || v < 1 || u > 22 || v > 24 ? 0xe8dcc4 : POSTERS[c.room.poster % POSTERS.length](u, v)) }, { edge: false, cast: false })
    r.current = 0
    // Notes taped up by the shelf, and a framed ridge line over the bed
    for (const [x, z, w, h, col] of [[60, 88, 7, 8, 0xd8a0a8], [69, 82, 6, 6, 0xe0b060], [61, 77, 6, 6, 0xc8c0d8]]) r.box(x, 0, z, w, 1, h, { left: (_, v) => (v === 2 || v === 4 ? lighten(col, -0.25) : col) }, { edge: false, cast: false })
    r.box(0, 154, 62, 1, 18, 24, {
      right(u, v) {
        if (u < 2 || v < 2 || u > 15 || v > 21) return 0x9c5638
        const ridge = 13 + Math.abs(u - 10) * 0.6
        return v > ridge ? (v > ridge + 3 ? 0x3a5c5c : 0x5f9080) : Math.hypot(u - 6, v - 8) < 3 ? 0xf6dc9a : 0xd8a080
      },
    }, { edge: false, cast: false })
  }
  if (!c.room.hidden.includes('posters')) for (const [y, z, k] of [[66, 66, 0], [76, 73, 1]]) // two record sleeves
    r.box(0, y, z, 1, 12, 12, { right: (u, v) => (u < 1 || v < 1 || u > 10 || v > 10 ? 0xf0e4d0 : k ? (Math.hypot(u - 5.5, v - 5.5) < 3 ? 0xf2b56b : 0x3f4a94) : (u + v) % 6 < 3 ? 0xe0708a : 0x6fc0a0) }, { edge: false, cast: false })
  if (!c.room.hidden.includes('pennant'))
    r.box(0, 30, 63, 1, 36, 15, {
      right: (u, v) => (Math.abs(v - 7) < (u / 36) * 7.5 ? (u > 32 ? 0xf6dcc0 : (u + v) % 9 === 0 ? 0xf2c46b : 0xb4584e) : -1),
    }, { edge: false, cast: false })
  if (c.room.ledOn) {
    const led = lighten(c.led, 0.3)
    const o = { glow: 1, edge: false, cast: false }
    r.box(0, 0, WALL - 11, N, 1, 1, { left: led }, o)
    r.box(0, 0, WALL - 11, 1, N, 1, { right: led }, o)
    r.box(0, N - 1, WALL - 11, N, 1, 1, { back: led }, o)
    r.box(N - 1, 0, WALL - 11, 1, N, 1, { side: led }, o)
  }
}

/** Darken each object's outer pixels wherever something well behind it shows past the edge. */
export function outline(r: Raster, only = 0) {
  const edge: number[] = []
  for (let i = RW; i < r.id.length - RW; i++) {
    if (!r.id[i] || (only && r.id[i] !== only) || r.surf[i] || r.glow[i]) continue
    if ([i - 1, i + 1, i - RW, i + RW].some((j) => r.id[j] !== r.id[i] && r.depth[j] < r.depth[i] - 3)) edge.push(i)
  }
  for (const i of edge) r.color[i] = lighten(r.color[i], -0.5)
}

export function buildRoom(room: RoomState): Raster {
  const r = new Raster(room.turn)
  const c: Ctx = { wood: pick('wood', room.wood), rug: pick('rug', room.rug), bed: pick('bed', room.bed), curtain: pick('curtain', room.curtain), led: hex(room.led), room }
  shell(r, c)
  decor(r, c)
  ITEMS.forEach((item, i) => {
    if (room.hidden.includes(item.id)) return
    const p = placeOf(room, item)
    r.current = i + 1
    Object.assign(r, { ox: p.x, oy: p.y, spin: p.rot, fw: item.w, fd: item.d })
    if (item.id === 'cat') r.lift = catHeight(room)
    item.build(r, c)
    r.lift = 0
  })
  if (room.book) {
    // The book you took out lies open on the bed
    const p = placeOf(room, itemById('bed')!)
    Object.assign(r, { ox: p.x, oy: p.y, spin: p.rot, fw: 84, fd: 52 })
    r.current = ITEMS.findIndex((i) => i.id === 'shelf') + 1
    r.box(60, 4, 21, 15, 11, 1, { top: (u, v) => (u === 7 ? 0xb9a890 : v % 3 === 1 && u % 7 > 0 ? 0xa89a90 : 0xfbf3e6), left: 0xc9768f, right: 0xc9768f }, { edge: false, cast: false })
  }
  outline(r)
  return r
}

/** Repaint a few lamps on a finished picture. Nothing moves, so they land on the same pixels. */
export function relamp(r: Raster, room: RoomState, ids: string[]) {
  const c: Ctx = { wood: pick('wood', room.wood), rug: pick('rug', room.rug), bed: pick('bed', room.bed), curtain: pick('curtain', room.curtain), led: hex(room.led), room }
  const n = r.casters.length
  ITEMS.forEach((item, i) => {
    if (!ids.includes(item.id) || room.hidden.includes(item.id)) return
    const p = placeOf(room, item)
    r.current = i + 1
    Object.assign(r, { ox: p.x, oy: p.y, spin: p.rot, fw: item.w, fd: item.d })
    item.build(r, c)
    outline(r, i + 1)
  })
  r.casters.length = n
}

export function itemAt(r: Raster, x: number, y: number): Thing | null {
  const id = r.id[y * RW + x]
  return id >= 200 ? FIXTURES[(id === 201 ? 200 : id) as keyof typeof FIXTURES] : id ? ITEMS[id - 1] : null
}
/** Everything in the room that does something, for people who would rather use a list. */
export const thingsToDo = (room: RoomState): Thing[] => [...ITEMS.filter((i) => i.action && !room.hidden.includes(i.id) && i.id !== 'tower'), ...Object.values(FIXTURES)]

export interface RoomLight { key: string; light: Light; rgb: (room: RoomState) => number[] | null }
export function roomLights(room: RoomState): RoomLight[] {
  const at = (id: string, dx: number, dy: number, z: number, reach: number): Light => {
    return { kind: 'point', ...spot(room, id, dx, dy), z, reach }
  }
  const facing = (id: string, x: number, y: number, z: number): [number, number, number] => [...rotateVec(placeOf(room, itemById(id)!).rot, x, y), z]
  const lamp = (id: string, dx: number, dy: number, z: number, reach: number): RoomLight => ({
    key: id, light: at(id, dx, dy, z, reach), rgb: (r) => (r.lamps[id] && !r.hidden.includes(id) ? [2, 1.24, 0.62] : null),
  })
  const glow = { key: 'string', light: { kind: 'strip', z: 88, reach: 46 }, rgb: (r: RoomState) => (r.lamps.string && !r.hidden.includes('string') ? [0.95, 0.62, 0.32] : null) } as const
  return [
    glow,
    lamp('desklamp', 5, 8, 47, 105),
    lamp('nightstand', 12, 9, 38, 100),
    lamp('floorlamp', 10, 10, 58, 150),
    { key: 'stove', light: at('stove', 11, 24, 15, 130), rgb: (r) => (r.lamps.stove !== false && !r.hidden.includes('stove') ? [2.3, 1.05, 0.36] : null) },
    { key: 'lava', light: at('lava', 6, 6, 40, 60), rgb: (r) => (r.lamps.lava !== false && !r.hidden.includes('lava') ? [1.1, 0.35, 0.8] : null) },
    { key: 'fish', light: at('fishtank', 18, 18, 34, 60), rgb: (r) => (r.hidden.includes('fishtank') ? null : [0.3, 0.7, 0.9]) },
    { key: 'door', light: { kind: 'point', x: N - 4, y: DOOR.y + 18, z: 44, reach: 110 }, rgb: (r) => (r.doorOpen ? [1.3, 0.9, 0.5] : null) },
    { key: 'led', light: { kind: 'strip', z: WALL - 6, reach: 62 }, rgb: (r) => { const c = hex(r.led); return r.ledOn ? [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map((v) => v * 0.95) : null } },
    { key: 'monitor', light: { ...at('desk', 46, 16, 54, 80), dir: facing('desk', 0, 1, -0.25) } as Light, rgb: () => [0.45, 0.5, 0.85] },
    { key: 'tv', light: { ...at('tv', 13, 33, 42, 95), dir: facing('tv', 1, 0, -0.2) } as Light, rgb: () => [0.5, 0.45, 0.9] },
    { key: 'sun', light: { kind: 'sun', dir: [-0.62, -0.3, 0.66], left: WIN_L, right: WIN_R }, rgb: () => null },
  ]
}
