import { N, OX, OY, RH, RW, WALL, type Raster } from './render'
import { WIN_L, WIN_R } from './scene'

type Shot = { raster: Raster; pixels: Uint8ClampedArray }
const depth = new Float32Array(RW * RH)
const C = (N - 1) / 2

// The bare floor and walls, peeled off the pictures as flat textures. Drawn first, they leave no holes
// where furniture used to be in the way. 0 = floor, then the walls at x=0, x=N, y=0, y=N.
const flat = [new Uint32Array(N * N), ...Array.from({ length: 4 }, () => new Uint32Array(N * WALL))]
const known = flat.map((f) => new Uint32Array(f.length))
let peeled: Uint8ClampedArray[] = []

/** Which flat texture a pixel belongs to, and where in it; -1 if it is part of something else. */
function flatAt({ id, normal, pos }: Raster, i: number): [number, number] {
  const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]
  if (id[i]) return [-1, 0]
  if (z === 0 && normal[i * 3 + 2] === 1) return x >= 0 && x < N && y >= 0 && y < N ? [0, y * N + x] : [-1, 0]
  if (z < 0 || z >= WALL || normal[i * 3 + 2]) return [-1, 0]
  if ((x === -1 || x === N) && normal[i * 3] && y >= 0 && y < N) return [x < 0 ? 1 : 2, z * N + y]
  if ((y === -1 || y === N) && normal[i * 3 + 1] && x >= 0 && x < N) return [y < 0 ? 3 : 4, z * N + x]
  return [-1, 0]
}

/** One side, sorted once: which pixels are bare floor or wall, and where the rest stand in the room. */
interface Sorted { flats: Int32Array; count: number; at: Int32Array; p: Float32Array; fixed: Uint8Array }
const sorted = new WeakMap<Raster, Sorted>()
export function sort(raster: Raster): Sorted {
  const had = sorted.get(raster)
  if (had) return had
  const { color, normal, pos, id } = raster
  const flats: number[] = []
  const at: number[] = []
  for (let i = 0; i < color.length; i++) {
    if (color[i] < 0) continue
    const [f, k] = flatAt(raster, i)
    if (f >= 0) flats.push(f, k, i)
    // The feet of the walls stick out past the floor.
    else if (id[i] || pos[i * 3 + 2] >= 1 || pos[i * 3 + 2] < 0 || (Math.abs(pos[i * 3] - C) <= C && Math.abs(pos[i * 3 + 1] - C) <= C)) at.push(i)
  }
  const p = new Float32Array(at.length * 6)
  const fixed = new Uint8Array(at.length)
  at.forEach((i, n) => {
    const j = i * 3
    p.set([pos[j] - C, pos[j + 1] - C, pos[j + 2], normal[j], normal[j + 1], normal[j + 2]], n * 6)
    // Fixed to a wall: curtains, rails, pictures, string lights (1).
    fixed[n] = +(id[i] >= 200 || id[i] === 1 || (!id[i] && pos[j + 2] >= 1))
  })
  const out = { flats: Int32Array.from(flats), count: at.length, at: Int32Array.from(at), p, fixed }
  sorted.set(raster, out)
  return out
}

function peel(shots: Shot[]) {
  const same = peeled.every((p, i) => shots[i]?.pixels === p)
  // A further side only fills in what the others could not see.
  if (same && peeled.length === shots.length) return
  if (!same || !peeled.length) for (const f of known) f.fill(0)
  for (const { raster, pixels } of same ? shots.slice(peeled.length) : shots) {
    const from = new Uint32Array(pixels.buffer, pixels.byteOffset, RW * RH)
    const { flats } = sort(raster)
    for (let n = 0; n < flats.length; n += 3) if (!known[flats[n]][flats[n + 1]]) known[flats[n]][flats[n + 1]] = from[flats[n + 2]]
  }
  peeled = shots.map((s) => s.pixels)
  // Spots no side can see take after their neighbour. Windows stay open.
  flat.forEach((f, n) => {
    f.set(known[n])
    const win = n === 1 ? WIN_L : n === 3 ? WIN_R : null
    for (let row = 0; row < f.length; row += N) {
      const open = (u: number) => win && u >= win.u0 && u < win.u1 && row / N >= win.z0 && row / N < win.z1
      for (let u = 1; u < N; u++) if (!f[row + u] && !open(u)) f[row + u] = f[row + u - 1]
      for (let u = N - 2; u >= 0; u--) if (!f[row + u] && !open(u)) f[row + u] = f[row + u + 1]
    }
  })
}

/** Draw the room at any angle (in quarter turns) from pictures taken at whole ones. Each pixel knows
 *  where in the room it is, so it can be moved there; surfaces that face away drop out by themselves.
 *  The first picture wins ties, so pass the nearer angle first. */
export function spin(shots: Shot[], angle: number, out: Uint8ClampedArray) {
  peel(shots)
  depth.fill(-1e9)
  const to = new Uint32Array(out.buffer, out.byteOffset, RW * RH)
  to.fill(0)
  const [cos, sin] = [Math.cos((angle * Math.PI) / 2), Math.sin((angle * Math.PI) / 2)]
  // How squarely the x and y walls face us; the sign says which of each pair is the far one.
  const [fx, fy] = [cos - sin, cos + sin]

  for (let sy = 0; sy < RH; sy++) for (let sx = 0; sx < RW; sx++) {
    const [sum, diff] = [2 * (sy - OY - C), sx - OX]
    const [a, b] = [(sum + diff) / 2, (sum - diff) / 2]
    const [x, y] = [Math.round(cos * a - sin * b + C), Math.round(sin * a + cos * b + C)]
    if (x < 0 || y < 0 || x >= N || y >= N) continue
    to[sy * RW + sx] = flat[0][y * N + x]
    depth[sy * RW + sx] = sum - 1.5
  }
  const wall = (tex: Uint32Array, at: number, alongX: boolean) => {
    const k = alongX ? fy : -fx // screen columns per step along the wall
    if (Math.abs(k) < 0.02) return
    for (let sx = 0; sx < RW; sx++) {
      const along = (sx - OX - (alongX ? -fx : fy) * at) / k
      const u = Math.round(along + C)
      if (u < 0 || u >= N) continue
      const sum = alongX ? fx * along + fy * at : fx * at + fy * along
      const foot = OY + sum / 2 + C
      for (let z = 0; z < WALL; z++) {
        const sy = Math.round(foot - z)
        const c = tex[z * N + u]
        if (!c || sy < 0 || sy >= RH) continue
        const p = sy * RW + sx
        to[p] = c
        depth[p] = sum + z - 1.5
      }
    }
  }
  wall(flat[fx > 0 ? 1 : 2], fx > 0 ? -C - 1 : C + 1, false)
  wall(flat[fy > 0 ? 3 : 4], fy > 0 ? -C - 1 : C + 1, true)

  shots.forEach(({ raster, pixels }, order) => {
    const { count, at, p, fixed } = sort(raster)
    const from = new Uint32Array(pixels.buffer, pixels.byteOffset, RW * RH)
    for (let n = 0, j = 0; n < count; n++, j += 6) {
      const nx = p[j + 3]
      const ny = p[j + 4]
      if (fx * nx + fy * ny + p[j + 5] < 0.02) continue
      const x = p[j]
      const y = p[j + 1]
      const z = p[j + 2]
      // The two nearer walls are gone, and what is fixed to them goes too.
      const rim = fixed[n] ? C - 6 : C + 0.5
      if ((x < -rim && fx < 0) || (x > rim && fx > 0) || (y < -rim && fy < 0) || (y > rim && fy > 0)) continue
      const a = cos * x + sin * y
      const b = cos * y - sin * x
      const sx = Math.round(OX + a - b)
      const sy = Math.round(OY + (a + b) / 2 + C - z)
      if (sx < 0 || sy < 0 || sx >= RW - 1 || sy >= RH - 1) continue
      const d = a + b + z - order * 0.7
      const c = from[at[n]]
      // Two by two, so faces that widen as they swing round don't show gaps. The extra dots give way to real ones.
      const q = sy * RW + sx
      if (d > depth[q]) { depth[q] = d; to[q] = c }
      if (d - 1.2 > depth[q + 1]) { depth[q + 1] = d - 1.2; to[q + 1] = c }
      if (d - 1.2 > depth[q + RW]) { depth[q + RW] = d - 1.2; to[q + RW] = c }
      if (d - 1.2 > depth[q + RW + 1]) { depth[q + RW + 1] = d - 1.2; to[q + RW + 1] = c }
    }
  })
}
