import type { State } from '../core/store'
import { hex, lighten, mix, N, Raster, rnd, RW, WALL, type Color, type Light, type Mat, type Rect } from './render'

type RoomState = State['room']

export const PALETTES = {
  wall: { plum: '#6a5688', midnight: '#414a7e', sage: '#93bda4', clay: '#a06a6c', fog: '#8f8aa6' },
  floor: { walnut: '#8a5a4c', honey: '#c4854a', slate: '#5e5f7c', cherry: '#8c4650' },
  wood: { oak: '#b07a4e', ebony: '#54425a', birch: '#cfae86', teak: '#9c5638' },
  rug: { dusk: '#7b4f8e', ocean: '#3d6a94', moss: '#5b7d5a', ember: '#b4584e' },
  bed: { indigo: '#4c55a0', rose: '#b8607f', forest: '#5f9080', cream: '#c9b8a8' },
  curtain: { rose: '#a8485c', navy: '#3e4684', gold: '#c4934e', lilac: '#8f7bb8' },
} as const
export type PaletteKey = keyof typeof PALETTES
const pick = (k: PaletteKey, name: string): Color => hex((PALETTES[k] as Record<string, string>)[name] ?? Object.values(PALETTES[k])[0])

// Live surfaces, repainted every frame.
export const SURF = { monitor: 1, tv: 2, windowL: 3, windowR: 4, go: 5, tower: 6, vanta: 7 } as const
export const MONITOR = { w: 46, h: 27 }
export const TV = { w: 56, h: 32 }
export const WIN_L: Rect = { u0: 92, u1: 148, z0: 44, z1: 96 }
export const WIN_R: Rect = { u0: 86, u1: 128, z0: 50, z1: 94 }

export type Action = 'computer' | 'vanta' | 'go' | 'curtains' | 'sleep' | 'guitar' | 'cat' | 'radio' | `lamp:${string}`
export interface Item {
  id: string
  label: string
  action?: Action
  hint?: string
  w: number
  d: number
  x: number
  y: number
  /** Which wall it stays against; it slides along that wall. */
  wall?: 'left' | 'right'
  /** Can be taken out of the room. */
  optional?: boolean
  /** Lies flat, so other things may stand on it. */
  flat?: boolean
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
    id: 'rug', label: 'Rug', w: 78, d: 74, x: 82, y: 66, flat: true, optional: true,
    build(r, { rug }) {
      r.box(0, 0, 0, 78, 74, 1, {
        top(u, v) {
          const d = Math.hypot((u - 38.5) / 39, (v - 36.5) / 37)
          if (d > 1) return -1
          if (d > 0.93) return lighten(rug, 0.4)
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
    id: 'shelf', label: 'Bookshelf', w: 34, d: 15, x: 20, y: 0, wall: 'right',
    build(r, { wood }) {
      const h = 92
      const spines = [0xc9768f, 0x8fa8e0, 0xf2b56b, 0x7fae9a, 0x8a63b0, 0xd9d3e8, 0xb4584e, 0x4c55a0]
      r.box(0, 0, 0, 34, 14, h, {
        ...wooden(wood),
        left(u, v) {
          const row = Math.floor(v / 18)
          const y = v % 18
          if (u < 2 || u > 31 || y < 2 || v > 89) return y === 0 ? lighten(wood, 0.16) : wood
          const inner = lighten(wood, -0.62)
          const b = Math.floor((u - 2) / 3)
          const seed = rnd(b, row, 7)
          // One shelf holds a trophy, one a small globe; the rest are books of mixed height.
          if (row === 1 && b < 4) {
            const [cx, cy] = [u - 8, y - 10]
            return cx * cx + cy * cy < 18 ? (cx + cy * 0.6 < 0.5 ? 0x6fa0c8 : 0x5b8a6a) : y > 15 ? 0xb98450 : inner
          }
          if (row === 3 && b > 5) return (y > 5 && y < 12 && Math.abs(u - 26) < 4 - Math.max(0, y - 9)) || (y >= 12 && Math.abs(u - 26) < 2) ? 0xf2c46b : inner
          if (seed < 0.1 || y < 4 + seed * 6) return inner
          const c = spines[Math.floor(rnd(b, row, 2) * spines.length)]
          const at = (u - 2) % 3
          return y === 8 + (b % 3) && at < 2 ? lighten(c, 0.45) : at === 2 ? lighten(c, -0.4) : c
        },
      })
      r.box(4, 3, h, 9, 8, 7, 0xd8c7b4)
      leaf(r, 8, 7, h + 11, 7, 0x4f8a66)
      leaf(r, 13, 9, h + 8, 5, 0x5f9c70)
      r.box(20, 3, h, 10, 8, 3, 0x8a63b0)
      r.box(21, 4, h + 3, 9, 7, 3, 0xc9768f)
    },
  },
  {
    id: 'tv', label: 'TV and VANTA', action: 'vanta', hint: 'Play on the TV', w: 22, d: 66, x: 0, y: 17, wall: 'left',
    build(r, { wood }) {
      r.box(2, 0, 0, 19, 66, 3, lighten(wood, -0.5))
      r.box(1, 0, 3, 21, 66, 15, {
        ...wooden(wood),
        right(u, v) {
          if (v < 2 || v > 12 || u < 2 || u > 63) return grain(wood)(u, v)
          if (u % 22 < 2) return wood
          const drawer = Math.floor(u / 22) !== 1
          if (drawer) return Math.abs((u % 22) - 12) < 3 && v === 6 ? 0xf2c46b : lighten(wood, v === 2 ? 0.14 : -0.14)
          return lighten(wood, -0.65)
        },
      })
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
    id: 'desk', label: 'Computer desk', action: 'computer', hint: 'Use the computer', w: 72, d: 34, x: 102, y: 0, wall: 'right',
    build(r, { wood }) {
      const top = wooden(wood)
      for (const [x, y] of [[1, 2], [1, 29], [68, 2], [68, 29]]) r.box(x, y, 0, 3, 3, 30, lighten(wood, -0.25))
      r.box(48, 4, 8, 22, 27, 22, {
        ...top,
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
      // Mug and a stack of notes
      r.cone(14, 26, 33, 3, 3, 6, 0xe8dcc4, 0x4a2c34, { cast: false })
      r.box(3, 20, 33, 8, 8, 2, 0xe6e0ee)
      r.box(3, 21, 35, 7, 7, 1, 0xf2c46b)
    },
  },
  {
    id: 'tower', label: 'Computer tower', action: 'computer', hint: 'Use the computer', w: 13, d: 24, x: 118, y: 5, wall: 'right',
    build(r) {
      r.box(0, 0, 0, 13, 24, 27, { top: 0x3a3660, left: 0x292645, right: 0x211f3a })
      r.box(2, 23, 5, 9, 1, 19, { left: (u, v) => (Math.hypot(u - 4, (v % 9) - 4) < 4 ? 0xffffff : 0x1a182c) }, { surf: SURF.tower, glow: 1, edge: false })
    },
  },
  {
    id: 'desklamp', label: 'Desk lamp', action: 'lamp:desklamp', w: 10, d: 10, x: 105, y: 4, wall: 'right', optional: true,
    build(r, { room }) {
      r.cone(4, 5, 33, 4, 4, 1, 0x3c3860)
      r.cone(4, 5, 34, 1, 1, 14, 0x8d86a8)
      lampShade(r, 4, 5, 47, 1.25, room.lamps.desklamp)
    },
  },
  {
    id: 'bed', label: 'Bed', action: 'sleep', hint: 'Sleep until morning or evening', w: 84, d: 52, x: 0, y: 94, wall: 'left',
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
      r.ball(20, 26, 25, 5, 8, 6, 0xc9768f)
    },
  },
  {
    id: 'nightstand', label: 'Bedside lamp', action: 'lamp:nightstand', w: 20, d: 18, x: 0, y: 150, wall: 'left', optional: true,
    build(r, { wood, room }) {
      r.box(1, 0, 0, 18, 18, 22, { ...wooden(wood), right: (u, v) => (v === 10 || v === 0 ? lighten(wood, -0.45) : Math.abs(u - 9) < 2 && v % 10 === 5 ? 0xf2c46b : grain(lighten(wood, -0.1))(u, v)) })
      r.cone(9, 9, 22, 3, 2, 6, 0x8fa8e0)
      lampShade(r, 9, 9, 28, 1.5, room.lamps.nightstand)
    },
  },
  {
    id: 'table', label: 'Pixel Go', action: 'go', hint: 'Pick up the Pixel Go', w: 34, d: 28, x: 104, y: 92,
    build(r, { wood }) {
      for (const [x, y] of [[2, 2], [29, 2], [2, 23], [29, 23]]) r.box(x, y, 1, 3, 3, 11, lighten(wood, -0.3))
      r.box(0, 0, 12, 34, 28, 3, wooden(wood))
      // Pixel Go lying face up
      r.box(5, 8, 15, 24, 13, 2, {
        top(u, v) {
          if ((u === 0 || u === 23) && (v === 0 || v === 12)) return -1
          if (u < 6) return (u === 3 && v > 3 && v < 9) || (v === 6 && u > 0) ? 0x3a3358 : 0xf08a8f
          if (u > 17) return (u === 20 && v === 4) || (u === 21 && v === 7) ? 0xfff0c4 : 0x7fc0c4
          return 0x2a2744
        }, left: 0xb8646e, right: 0x568f98,
      }, { edge: false })
      r.box(12, 10, 16, 10, 9, 1, { top: 0xffffff }, { surf: SURF.go, glow: 1, edge: false })
      r.cone(29, 4, 15, 2.5, 2.5, 5, 0x8fa8e0, 0x5a3a34, { cast: false })
    },
  },
  {
    id: 'chair', label: 'Desk chair', w: 24, d: 24, x: 128, y: 40, optional: true,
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
    id: 'beanbag', label: 'Floor cushion', w: 40, d: 40, x: 86, y: 130, optional: true,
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
      r.casters.push([r.ox + 6, r.oy + 6, 0, r.ox + 34, r.oy + 34, 6])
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
    id: 'plant', label: 'Potted plant', w: 18, d: 18, x: 138, y: 146, optional: true,
    build(r) {
      r.cone(9, 9, 0, 6, 8, 12, 0xc97a5c, 0x4a3038)
      r.casters.push([r.ox + 4, r.oy + 4, 0, r.ox + 14, r.oy + 14, 12])
      r.cone(9, 9, 12, 1, 1, 16, 0x5a6a4a)
      for (const [x, y, z, s, c] of [[3, 8, 24, 7, 0x3f7a5c], [15, 7, 26, 7, 0x4a8a64], [9, 15, 23, 7, 0x4f9068], [8, 5, 32, 7, 0x3f7a5c], [12, 12, 34, 6, 0x64a878]]) leaf(r, x, y, z, s, c)
    },
  },
  {
    id: 'guitar', label: 'Guitar', action: 'guitar', hint: 'Strum it', w: 20, d: 9, x: 57, y: 1, wall: 'right', optional: true,
    build(r) {
      r.box(0, 5, 0, 20, 3, 58, {
        left(u, v) {
          const y = 57 - v
          const [a, b] = [Math.hypot((u - 9.5) / 9.5, (y - 10) / 10), Math.hypot((u - 9.5) / 7.5, (y - 23) / 8)]
          if (Math.hypot(u - 9.5, y - 18) < 3) return 0x2a1a24
          if (Math.abs(u - 9.5) < 1 && y > 8 && y < 52) return 0xf0dcc0
          if (Math.abs(u - 9.5) < 2 && y > 18 && y < 52) return y % 4 === 0 ? 0xa88a78 : 0x4a2c34
          if (Math.abs(u - 9.5) < 3 && y >= 51) return y % 3 ? 0x6a3c3c : 0xd9d3e8
          const m = Math.min(a, b)
          return m > 1 ? -1 : m > 0.86 ? 0x6a3230 : v % 7 === 0 ? 0xc8784a : 0xd6874f
        },
      }, { edge: false, cast: false })
    },
  },
  {
    id: 'radio', label: 'Radio', action: 'radio', hint: 'Play or pause music', w: 16, d: 9, x: 156, y: 84, optional: true,
    build(r, { wood }) {
      r.cone(8, 8, 0, 8, 8, 14, lighten(wood, -0.15), lighten(wood, 0.12))
      r.casters.push([r.ox + 3, r.oy + 3, 0, r.ox + 13, r.oy + 13, 14])
      r.box(1, 4, 15, 14, 6, 9, { top: 0xc4605e, right: 0x8a3e48, left: (u, v) => (u < 7 ? ((u + v) % 2 ? 0x3a2030 : 0xb4584e) : v < 5 && u > 7 && u < 13 ? 0xffd88e : v > 5 && u % 3 === 0 ? 0xf0dcc0 : 0xb4584e) }, { edge: false })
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
]

export const itemById = (id: string) => ITEMS.find((i) => i.id === id)
export const placeOf = (room: RoomState, i: Item) => room.place[i.id] ?? { x: i.x, y: i.y }

/** Keep an item inside the room and on its wall. */
export function clampPlace(i: Item, x: number, y: number) {
  return {
    x: i.wall === 'left' ? i.x : Math.round(Math.max(0, Math.min(N - i.w, x))),
    y: i.wall === 'right' ? i.y : Math.round(Math.max(0, Math.min(N - i.d, y))),
  }
}

// These share a footprint by design: the lamp and tower belong to the desk.
const NESTED = new Set(['desk', 'desklamp', 'tower'])
export function overlaps(room: RoomState, i: Item, p: { x: number; y: number }) {
  if (i.flat) return false
  return ITEMS.some((o) => {
    if (o === i || o.flat || room.hidden.includes(o.id) || (NESTED.has(o.id) && NESTED.has(i.id))) return false
    const q = placeOf(room, o)
    return p.x < q.x + o.w - 2 && q.x < p.x + i.w - 2 && p.y < q.y + o.d - 2 && q.y < p.y + i.d - 2
  })
}

export const ID_CURTAIN_L = 200
export const ID_CURTAIN_R = 201

function shell(r: Raster, c: Ctx) {
  const wall = pick('wall', c.room.wall)
  const floor = pick('floor', c.room.floor)
  const brick = 0x7a3638
  const paper = (r0: Rect, wall: Color) => (u: number, v: number) => {
    const z = WALL - 1 - v
    if (u >= r0.u0 && u < r0.u1 && z >= r0.z0 && z < r0.z1) return -1
    if (z < 6) return z === 5 ? lighten(brick, 0.22) : brick
    if (z > WALL - 9) return z === WALL - 9 ? lighten(brick, -0.45) : brick
    const at = u % 18
    return at < 9 ? (at === 0 || at === 8 ? lighten(wall, 0.2) : lighten(wall, 0.1)) : lighten(wall, -0.06)
  }
  const planks = (u: number, v: number) => {
    const row = Math.floor(v / 14)
    const seg = Math.floor((u + rnd(row, 1) * 60) / 48)
    const tone = rnd(row, seg, 5)
    const base = lighten(floor, tone * 0.2 - 0.08)
    if (v % 14 === 0) return lighten(floor, -0.38)
    if (Math.floor((u + 1 + rnd(row, 1) * 60) / 48) !== seg) return lighten(floor, -0.38)
    return rnd(v, Math.floor(u / 15), seg) > 0.9 ? lighten(base, -0.12) : base
  }
  r.current = 0
  r.box(0, 0, -9, N, N, 9, { top: planks, left: (u, v) => (v < 2 ? lighten(floor, 0.1) : v === 2 ? 0x1a1630 : 0x2c2750), right: (u, v) => (v < 2 ? lighten(floor, -0.05) : v === 2 ? 0x15122a : 0x231f42) }, { edge: false, cast: false })
  r.box(0, -5, 0, N, 5, WALL, { left: paper(WIN_R, mix(wall, 0x3f6684, 0.42)), top: lighten(brick, 0.12), right: lighten(wall, -0.5) }, { edge: false, cast: false })
  // The left wall's u runs right to left, so mirror the window.
  const mir = { ...WIN_L, u0: N - WIN_L.u1, u1: N - WIN_L.u0 }
  r.box(-5, -5, 0, 5, N + 5, WALL, { right: (u, v) => paper(mir, wall)(u, v), top: lighten(brick, 0.12), left: lighten(wall, -0.4) }, { edge: false, cast: false })

  // Windows: the live view sits behind the frame.
  const W = 0xe6dcea
  const [lw, lh] = [WIN_L.u1 - WIN_L.u0, WIN_L.z1 - WIN_L.z0]
  const [rw, rh] = [WIN_R.u1 - WIN_R.u0, WIN_R.z1 - WIN_R.z0]
  r.current = ID_CURTAIN_L
  r.box(-4, WIN_L.u0 - 4, WIN_L.z0 - 4, 1, lw + 8, lh + 8, { right: 0x101020 }, { surf: SURF.windowL, glow: 1, edge: false, cast: false })
  const frame = (w: number, h: number) => (u: number, v: number) => u < 2 || v < 2 || u >= w - 2 || v >= h - 2 || Math.abs(u - w / 2 + 0.5) < 1 || Math.abs(v - h / 2 + 0.5) < 1 ? W : -1
  r.box(-1, WIN_L.u0, WIN_L.z0, 1, lw, lh, { right: frame(lw, lh) }, { edge: false, cast: false })
  r.box(0, WIN_L.u0 - 3, WIN_L.z0 - 3, 4, lw + 6, 3, W, { cast: false })
  r.current = ID_CURTAIN_R
  r.box(WIN_R.u0 - 4, -4, WIN_R.z0 - 4, rw + 8, 1, rh + 8, { left: 0x101020 }, { surf: SURF.windowR, glow: 1, edge: false, cast: false })
  r.box(WIN_R.u0, -1, WIN_R.z0, rw, 1, rh, { left: frame(rw, rh) }, { edge: false, cast: false })
  r.box(WIN_R.u0 - 3, 0, WIN_R.z0 - 3, rw + 6, 4, 3, W, { cast: false })

  // Curtains
  const shut = c.room.curtainsClosed
  const fold = (u: number, v: number) => lighten(c.curtain, [0.1, 0.02, -0.12, -0.26, -0.12][u % 5] - (v > 50 ? 0.05 : 0))
  const curtain = (left: boolean, at: number, w: number, z0: number, h: number) =>
    left
      ? r.box(1, at, z0, 3, w, h, { right: fold, left: lighten(c.curtain, -0.1), top: c.curtain }, { edge: false, cast: false })
      : r.box(at, 1, z0, w, 3, h, { left: fold, right: lighten(c.curtain, -0.2), top: c.curtain }, { edge: false, cast: false })
  const sizes: [boolean, Rect][] = [[true, WIN_L], [false, WIN_R]]
  for (const [left, win] of sizes) {
    r.current = left ? ID_CURTAIN_L : ID_CURTAIN_R
    const w = win.u1 - win.u0
    const each = shut ? Math.floor(w / 2) + 5 : left ? 13 : 8
    const [z0, h] = [win.z0 - 6, win.z1 - win.z0 + 9]
    curtain(left, win.u0 - 5, each, z0, h)
    curtain(left, win.u1 + 5 - each, each, z0, h)
    if (left) r.box(2, win.u0 - 9, win.z1 + 3, 2, w + 18, 2, 0xb06a3c, { edge: false, cast: false })
    else r.box(win.u0 - 7, 2, win.z1 + 3, w + 14, 2, 2, 0xb06a3c, { edge: false, cast: false })
  }
  r.current = 0
}

function decor(r: Raster, c: Ctx) {
  if (!c.room.hidden.includes('posters')) {
    // Poster: ringed planet
    r.box(146, 0, 78, 24, 1, 22, {
      left(u, v) {
        if (u < 1 || v < 1 || u > 22 || v > 20) return 0xe8dcc4
        const [x, y] = [u - 11.5, v - 10.5]
        const ring = Math.abs(Math.hypot(x, (y + x * 0.3) * 3) - 9) < 1.2
        if (Math.hypot(x, y) < 5.5) return ring && y > -x * 0.3 ? 0xf6dcc0 : y < -1 ? 0xe08a94 : 0xb8607f
        return ring ? 0xf2c46b : rnd(u, v, 9) > 0.95 ? 0xffffff : 0x2a3a5c
      },
    }, { edge: false, cast: false })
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
  if (!c.room.hidden.includes('pennant'))
    r.box(0, 30, 63, 1, 36, 15, {
      right: (u, v) => (Math.abs(v - 7) < (u / 36) * 7.5 ? (u > 32 ? 0xf6dcc0 : (u + v) % 9 === 0 ? 0xf2c46b : 0xb4584e) : -1),
    }, { edge: false, cast: false })
  if (c.room.ledOn) {
    const led = lighten(c.led, 0.3)
    r.box(0, 0, WALL - 6, N, 1, 1, { left: led }, { glow: 1, edge: false, cast: false })
    r.box(0, 0, WALL - 6, 1, N, 1, { right: led }, { glow: 1, edge: false, cast: false })
  }
}

/** Darken each object's outer pixels wherever something well behind it shows past the edge. */
function outline(r: Raster) {
  const edge: number[] = []
  for (let i = RW; i < r.id.length - RW; i++) {
    if (!r.id[i] || r.surf[i] || r.glow[i]) continue
    if ([i - 1, i + 1, i - RW, i + RW].some((j) => r.id[j] !== r.id[i] && r.depth[j] < r.depth[i] - 3)) edge.push(i)
  }
  for (const i of edge) r.color[i] = lighten(r.color[i], -0.5)
}

export function buildRoom(room: RoomState): Raster {
  const r = new Raster()
  const c: Ctx = { wood: pick('wood', room.wood), rug: pick('rug', room.rug), bed: pick('bed', room.bed), curtain: pick('curtain', room.curtain), led: hex(room.led), room }
  shell(r, c)
  decor(r, c)
  ITEMS.forEach((item, i) => {
    if (room.hidden.includes(item.id)) return
    const p = placeOf(room, item)
    r.current = i + 1
    r.ox = p.x
    r.oy = p.y
    item.build(r, c)
    r.ox = r.oy = 0
  })
  outline(r)
  return r
}

export const itemAt = (r: Raster, x: number, y: number): Item | 'curtains' | null => {
  const id = r.id[y * RW + x]
  return id >= 200 ? 'curtains' : id ? ITEMS[id - 1] : null
}

export interface RoomLight { key: string; light: Light; rgb: (room: RoomState) => number[] | null }
export function roomLights(room: RoomState): RoomLight[] {
  const at = (id: string, dx: number, dy: number, z: number, reach: number): Light => {
    const p = placeOf(room, itemById(id)!)
    return { kind: 'point', x: p.x + dx, y: p.y + dy, z, reach }
  }
  const lamp = (id: string, dx: number, dy: number, z: number, reach: number): RoomLight => ({
    key: id, light: at(id, dx, dy, z, reach), rgb: (r) => (r.lamps[id] && !r.hidden.includes(id) ? [2, 1.24, 0.62] : null),
  })
  const glow = { key: 'string', light: { kind: 'strip', z: 88, reach: 46 }, rgb: (r: RoomState) => (r.lamps.string && !r.hidden.includes('string') ? [0.95, 0.62, 0.32] : null) } as const
  return [
    glow,
    lamp('desklamp', 5, 8, 47, 105),
    lamp('nightstand', 12, 9, 38, 100),
    lamp('floorlamp', 10, 10, 58, 150),
    { key: 'led', light: { kind: 'strip', z: WALL - 6, reach: 62 }, rgb: (r) => { const c = hex(r.led); return r.ledOn ? [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map((v) => v * 0.95) : null } },
    { key: 'monitor', light: { ...at('desk', 46, 16, 54, 80), dir: [0, 1, -0.25] } as Light, rgb: () => [0.45, 0.5, 0.85] },
    { key: 'tv', light: { ...at('tv', 13, 33, 42, 95), dir: [1, 0, -0.2] } as Light, rgb: () => [0.5, 0.45, 0.9] },
    { key: 'sun', light: { kind: 'sun', dir: [-0.62, -0.3, 0.66], left: WIN_L, right: WIN_R }, rgb: () => null },
  ]
}
