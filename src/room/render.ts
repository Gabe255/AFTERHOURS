// A small software renderer for 2:1 isometric pixel art.
// One world unit is exactly one screen pixel along x, so every texel of every face lands on
// its own pixel: no scaling, no blur. Depth, normals and world positions are kept per pixel,
// which gives correct overlap, real light and shadow, and pixel-exact hit testing.

export const N = 176 // floor size
export const WALL = 112 // wall height
export const RW = 2 * N + 16
export const RH = WALL + N + 26
export const OX = N + 7
export const OY = WALL + 10

/** Quarter turns. Moves a w*d footprint standing at (x, y) inside a W*D area, along with the area itself. */
export function quarter(k: number, x: number, y: number, w: number, d: number, W: number, D: number): [number, number] {
  return k === 1 ? [y, W - x - w] : k === 2 ? [W - x - w, D - y - d] : k === 3 ? [D - y - d, x] : [x, y]
}
const quarterVec = (k: number, x: number, y: number): [number, number] => (k === 1 ? [y, -x] : k === 2 ? [-x, -y] : k === 3 ? [-y, x] : [x, y])
export const rotateVec = quarterVec

/** Where a point of the room lands on the canvas when the camera has made `turn` quarter turns. */
export function project(x: number, y: number, z: number, turn = 0): [number, number] {
  const [a, b] = quarter(turn, x, y, 1, 1, N, N)
  return [OX + a - b, OY + ((a + b) >> 1) - z]
}

export type Color = number // 0xRRGGBB, or -1 for "leave empty"
export type Tex = Color | ((u: number, v: number) => Color)
/** The spot on the floor under a canvas pixel. */
export function floorAt(sx: number, sy: number, turn: number): [number, number] {
  const [diff, sum] = [sx - OX, 2 * (sy - OY)]
  return quarter((4 - turn) % 4, (sum + diff) / 2, (sum - diff) / 2, 1, 1, N, N)
}

/** Faces by the direction they look: left +y, right +x, back -y, side -x. A solid box (one with a top)
 *  reuses left for back and right for side unless told otherwise; a box without a top is a one-sided sheet. */
export interface Mat { top?: Tex; left?: Tex; right?: Tex; back?: Tex; side?: Tex }
export interface Opts {
  edge?: boolean // lighter front edges
  cast?: boolean
  glow?: number // 0..1, how much the surface ignores the room's lighting
  surf?: number // live surface number, filled in every frame
}

export const mix = (a: Color, b: Color, t: number): Color => {
  const f = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) << s
  return f(16) | f(8) | f(0)
}
export const lighten = (c: Color, t: number) => (t >= 0 ? mix(c, 0xfff2dc, t) : mix(c, 0x0c0a1e, -t))
export const hex = (s: string) => parseInt(s.slice(1), 16)
/** Stable per-cell noise in 0..1. */
export const rnd = (x: number, y = 0, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

type AABB = [number, number, number, number, number, number]
export interface Rect { u0: number; u1: number; z0: number; z1: number }
export type Light =
  | { kind: 'point'; x: number; y: number; z: number; reach: number; dir?: [number, number, number] }
  | { kind: 'strip'; z: number; reach: number }
  | { kind: 'sun'; dir: [number, number, number]; left: Rect; right: Rect }

const SIZE = RW * RH

export class Raster {
  color = new Int32Array(SIZE).fill(-1)
  depth = new Float32Array(SIZE).fill(-1e9)
  normal = new Float32Array(SIZE * 3)
  pos = new Float32Array(SIZE * 3)
  id = new Uint8Array(SIZE)
  glow = new Float32Array(SIZE)
  surf = new Uint8Array(SIZE)
  uv = new Uint8Array(SIZE * 2)
  casters: AABB[] = []
  current = 0 // id given to whatever is drawn next
  // The piece being drawn: where it stands, how it is turned, and its own footprint
  ox = 0
  oy = 0
  spin = 0
  fw = N
  fd = N
  lift = 0 // extra height, for a piece sitting on another
  constructor(readonly turn = 0) {}

  /** From a piece's own coordinates to the room's. */
  private toRoom(x: number, y: number, w: number, d: number): [number, number] {
    const [a, b] = quarter(this.spin, x, y, w, d, this.fw, this.fd)
    return [a + this.ox, b + this.oy]
  }

  /** x, y and the normal arrive as the camera sees them and are stored in room terms, for the lights. */
  private put(x: number, y: number, z: number, sy: number, c: Color, nx: number, ny: number, nz: number, o: Opts, u: number, v: number) {
    const sx = OX + Math.round(x - y)
    if (sx < 0 || sx >= RW || sy < 0 || sy >= RH || c < 0) return
    const i = sy * RW + sx
    const d = x + y + z
    if (d < this.depth[i]) return
    this.depth[i] = d
    this.color[i] = c
    const undo = (4 - this.turn) % 4
    const [wx, wy] = quarter(undo, x, y, 1, 1, N, N)
    const [mx, my] = quarterVec(undo, nx, ny)
    this.normal[i * 3] = mx
    this.normal[i * 3 + 1] = my
    this.normal[i * 3 + 2] = nz
    this.pos[i * 3] = wx
    this.pos[i * 3 + 1] = wy
    this.pos[i * 3 + 2] = z
    this.id[i] = this.current
    this.glow[i] = o.glow ?? 0
    this.surf[i] = o.surf ?? 0
    this.uv[i * 2] = u
    this.uv[i * 2 + 1] = v
  }

  /** Textures read left to right and top to bottom as you face them, whichever way the piece is turned. */
  box(x: number, y: number, z: number, w: number, d: number, h: number, m: Mat | Color, o: Opts = {}) {
    z += this.lift
    const mat: Mat = typeof m === 'number' ? { top: m, left: m, right: m } : m
    const odd = (k: number) => k % 2 === 1
    let [rx, ry] = this.toRoom(x, y, w, d)
    const [rw, rd] = odd(this.spin) ? [d, w] : [w, d]
    if (o.cast ?? w * d * h > 150) this.casters.push([rx, ry, z, rx + rw, ry + rd, z + h])
    ;[rx, ry] = quarter(this.turn, rx, ry, rw, rd, N, N)
    const f = (this.spin + this.turn) % 4
    const [vw, vd] = odd(f) ? [d, w] : [w, d]
    const solid = mat.top !== undefined
    const back = mat.back ?? (solid ? mat.left : undefined)
    const side = mat.side ?? (solid ? mat.right : undefined)
    const onLeft = [mat.left, side, back, mat.right][f]
    const onRight = [mat.right, mat.left, side, back][f]
    const edge = o.edge ?? (w > 2 && d > 2)
    const at = (t: Tex | undefined, u: number, v: number, lift: number): Color => {
      const c = t === undefined ? -1 : typeof t === 'number' ? t : t(u, v)
      return c >= 0 && lift ? lighten(c, lift) : c
    }
    if (solid)
      for (let j = 0; j < vd; j++) for (let i = 0; i < vw; i++) {
        const [u, v] = quarter((4 - f) % 4, i, j, 1, 1, vw, vd)
        this.put(rx + i, ry + j, z + h, OY + ((rx + i + ry + j) >> 1) - z - h, at(mat.top, u, v, edge && (i === vw - 1 || j === vd - 1) ? 0.2 : 0), 0, 0, 1, o, u, v)
      }
    if (onLeft !== undefined)
      for (let k = 0; k < h; k++) for (let i = 0; i < vw; i++)
        this.put(rx + i, ry + vd - 1, z + k, OY + ((rx + i + ry + vd - 1) >> 1) - z - k, at(onLeft, i, h - 1 - k, 0), 0, 1, 0, o, i, h - 1 - k)
    if (onRight !== undefined)
      for (let k = 0; k < h; k++) for (let j = 0; j < vd; j++)
        this.put(rx + vw - 1, ry + j, z + k, OY + ((rx + vw - 1 + ry + j) >> 1) - z - k, at(onRight, vd - 1 - j, h - 1 - k, edge && j === vd - 1 ? 0.12 : 0), 1, 0, 0, o, vd - 1 - j, h - 1 - k)
  }

  /** An invisible block that only throws a shadow. */
  shadow(x: number, y: number, w: number, d: number, h: number) {
    const [rx, ry] = this.toRoom(x, y, w, d)
    const [rw, rd] = this.spin % 2 ? [d, w] : [w, d]
    this.casters.push([rx, ry, 0, rx + rw, ry + rd, h])
  }

  private seen(cx: number, cy: number): [number, number] {
    const [x, y] = this.toRoom(cx, cy, 0, 0)
    return quarter(this.turn, x, y, 0, 0, N, N)
  }

  /** Ellipsoid. The texture receives the surface normal scaled to -99..99 as (x-y, z). */
  ball(px0: number, py0: number, cz: number, rx: number, ry: number, rz: number, c: Tex, o: Opts = {}) {
    cz += this.lift
    const [cx, cy] = this.seen(px0, py0)
    if ((this.spin + this.turn) % 2) [rx, ry] = [ry, rx]
    const [px, py] = [OX + cx - cy, OY + (cx + cy) / 2 - cz]
    const R = rx + ry + 1
    const V = (rx + ry) / 2 + rz + 1
    for (let sy = Math.floor(py - V); sy <= py + V; sy++) for (let sx = Math.floor(px - R); sx <= px + R; sx++) {
      const a = sx - OX
      const b = sy - OY
      const x0 = (a / 2 + b - cx) / rx
      const y0 = (b - a / 2 - cy) / ry
      const z0 = -cz / rz
      const [dx, dy, dz] = [1 / rx, 1 / ry, 1 / rz]
      const A = dx * dx + dy * dy + dz * dz
      const B = x0 * dx + y0 * dy + z0 * dz
      const disc = B * B - A * (x0 * x0 + y0 * y0 + z0 * z0 - 1)
      if (disc < 0) continue
      const t = (-B + Math.sqrt(disc)) / A
      const [nx, ny, nz] = [(x0 + t * dx) / rx, (y0 + t * dy) / ry, (z0 + t * dz) / rz]
      const l = Math.hypot(nx, ny, nz)
      const col = typeof c === 'number' ? c : c(Math.round(((nx - ny) / l) * 70), Math.round((nz / l) * 99))
      this.put(a / 2 + b + t, b - a / 2 + t, t, sy, col, nx / l, ny / l, nz / l, o, 0, 0)
    }
  }

  /** Upright cone or cylinder with a flat lid. */
  cone(px0: number, py0: number, z: number, r0: number, r1: number, h: number, side: Color, lid: Color = side, o: Opts = {}) {
    z += this.lift
    const [cx, cy] = this.seen(px0, py0)
    const r = Math.max(r0, r1)
    const [px, py] = [OX + cx - cy, OY + (cx + cy) / 2 - z]
    for (let sy = Math.floor(py - r - h - 1); sy <= py + r + 1; sy++) for (let sx = Math.floor(px - 2 * r - 1); sx <= px + 2 * r + 1; sx++) {
      const a = sx - OX
      const b = sy - OY
      for (let t = z + h; t >= z; t -= 0.5) {
        const x = a / 2 + b + t
        const y = b - a / 2 + t
        const rr = r0 + ((r1 - r0) * (t - z)) / h
        const d = Math.hypot(x - cx, y - cy)
        if (d > rr) continue
        const isLid = t === z + h
        this.put(x, y, t, sy, isLid ? lid : side, isLid ? 0 : (x - cx) / (d || 1), isLid ? 0 : (y - cy) / (d || 1), isLid ? 1 : 0, o, 0, 0)
        break
      }
    }
  }

  private blocked(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number) {
    const [ix, iy, iz] = [1 / (dx || 1e-9), 1 / (dy || 1e-9), 1 / (dz || 1e-9)]
    for (const b of this.casters) {
      const ax = (b[0] - x) * ix, bx = (b[3] - x) * ix
      const ay = (b[1] - y) * iy, by = (b[4] - y) * iy
      const az = (b[2] - z) * iz, bz = (b[5] - z) * iz
      const near = Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz))
      const far = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz))
      if (near < far - 0.01 && far > 0.3 && near > -0.5 && near < max) return true
    }
    return false
  }

  /** Brightness of one light at every pixel, shadows included. Independent of its color and power. */
  lightMap(l: Light): Float32Array {
    const out = new Float32Array(SIZE)
    for (let i = 0; i < SIZE; i++) {
      if (this.color[i] < 0) continue
      const [nx, ny, nz] = [this.normal[i * 3], this.normal[i * 3 + 1], this.normal[i * 3 + 2]]
      const x = this.pos[i * 3] + nx * 1.2
      const y = this.pos[i * 3 + 1] + ny * 1.2
      const z = this.pos[i * 3 + 2] + nz * 1.2
      if (l.kind === 'strip') {
        // Strips run along whichever two walls are on show.
        const [a, b] = quarter(this.turn, x, y, 1, 1, N, N)
        const near = Math.min(Math.hypot(a, z - l.z), Math.hypot(b, z - l.z))
        out[i] = Math.max(0, 1 - near / l.reach) ** 2 + Math.max(0, 1 - Math.min(a, b) / 150) * 0.1
        continue
      }
      if (l.kind === 'sun') {
        const [dx, dy, dz] = l.dir
        const dot = nx * dx + ny * dy + nz * dz
        if (dot <= 0) continue
        const [tx, ty] = [-x / dx, -y / dy]
        const t = Math.min(tx, ty)
        const r = tx < ty ? l.left : l.right
        const u = tx < ty ? y + dy * t : x + dx * t
        const zz = z + dz * t
        if (u < r.u0 || u > r.u1 || zz < r.z0 || zz > r.z1) continue
        // Window bars throw a cross on the floor.
        if (Math.abs(u - (r.u0 + r.u1) / 2) < 1.5 || Math.abs(zz - (r.z0 + r.z1) / 2) < 1.5) continue
        if (!this.blocked(x, y, z, dx, dy, dz, t)) out[i] = Math.min(1, dot * 1.6)
        continue
      }
      const [dx, dy, dz] = [l.x - x, l.y - y, l.z - z]
      const dist = Math.hypot(dx, dy, dz)
      if (dist > l.reach) continue
      let power = (1 - dist / l.reach) ** 1.6 * (0.25 + 0.75 * Math.max(0, (nx * dx + ny * dy + nz * dz) / dist))
      if (l.dir) power *= Math.max(0, -(dx * l.dir[0] + dy * l.dir[1] + dz * l.dir[2]) / dist) ** 0.7
      if (power > 0.01) out[i] = this.blocked(x, y, z, dx, dy, dz, 1) ? power * 0.2 : power
    }
    return out
  }

  /** Soft darkening where things meet: a few short rays per pixel. */
  occlusion(): Float32Array {
    const out = new Float32Array(SIZE).fill(1)
    const rays = [[1, 0, 0.5], [-1, 0, 0.5], [0, 1, 0.5], [0, -1, 0.5], [0.3, 0.3, 1], [0, 0, -1]]
    for (let i = 0; i < SIZE; i++) {
      if (this.color[i] < 0) continue
      const [nx, ny, nz] = [this.normal[i * 3], this.normal[i * 3 + 1], this.normal[i * 3 + 2]]
      let hit = 0
      let total = 0
      for (const [dx, dy, dz] of rays) {
        if (nx * dx + ny * dy + nz * dz <= 0.1) continue
        total++
        if (this.blocked(this.pos[i * 3] + nx * 1.2, this.pos[i * 3 + 1] + ny * 1.2, this.pos[i * 3 + 2] + nz * 1.2, dx, dy, dz, 9)) hit++
      }
      const z = this.pos[i * 3 + 2]
      const [a, b] = quarter(this.turn, this.pos[i * 3], this.pos[i * 3 + 1], 1, 1, N, N)
      const corner = Math.min(1, 0.72 + Math.min(Math.max(0, a), Math.max(0, b), nz > 0.5 ? 99 : z) / 32)
      out[i] = (1 - (total ? hit / total : 0) * 0.5) * corner
    }
    return out
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5)
export const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)]
const LEVELS = 8

/** Combine albedo with weighted light maps. Light is stepped and dithered so shading stays pixel art. */
export function shade(r: Raster, ao: Float32Array, ambient: number[], lights: { map: Float32Array; rgb: number[] }[], out: Uint8ClampedArray) {
  for (let i = 0; i < SIZE; i++) {
    const c = r.color[i]
    if (c < 0) { out[i * 4 + 3] = 0; continue }
    const [, front] = quarterVec(r.turn, r.normal[i * 3], r.normal[i * 3 + 1])
    const face = 0.8 + 0.2 * r.normal[i * 3 + 2] + 0.08 * front
    let R = ambient[0] * ao[i] * face
    let G = ambient[1] * ao[i] * face
    let B = ambient[2] * ao[i] * face
    const soft = 0.45 + 0.55 * ao[i]
    for (const l of lights) {
      const p = l.map[i] * soft
      if (!p) continue
      R += p * l.rgb[0]
      G += p * l.rgb[1]
      B += p * l.rgb[2]
    }
    const lum = Math.max(R, G, B, 0.001)
    const stepped = Math.max(0.5, Math.round(lum * LEVELS + dither(i % RW, (i / RW) | 0) * 0.22)) / LEVELS
    const k = Math.min(1.45, stepped) / lum
    const g = r.glow[i]
    out[i * 4] = ((c >> 16) & 255) * (R * k * (1 - g) + g)
    out[i * 4 + 1] = ((c >> 8) & 255) * (G * k * (1 - g) + g)
    out[i * 4 + 2] = (c & 255) * (B * k * (1 - g) + g)
    out[i * 4 + 3] = 255
  }
}
