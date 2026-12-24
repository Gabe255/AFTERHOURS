import { N, OX, OY, RH, RW, type Raster } from './render'

const depth = new Float32Array(RW * RH)
const C = (N - 1) / 2

/** Draw the room at any angle (in quarter turns) from pictures taken at whole ones. Each pixel knows
 *  where in the room it is, so it can be moved there; surfaces that face away drop out by themselves.
 *  The first picture wins ties, so pass the nearer angle first. */
export function spin(shots: { raster: Raster; pixels: Uint8ClampedArray }[], angle: number, out: Uint8ClampedArray) {
  depth.fill(-1e9)
  const to = new Uint32Array(out.buffer, out.byteOffset, RW * RH)
  to.fill(0)
  const [cos, sin] = [Math.cos((angle * Math.PI) / 2), Math.sin((angle * Math.PI) / 2)]
  shots.forEach(({ raster: { color, normal, pos, id }, pixels }, order) => {
    const from = new Uint32Array(pixels.buffer, pixels.byteOffset, RW * RH)
    for (let i = 0, j = 0; i < color.length; i++, j += 3) {
      if (color[i] < 0) continue
      const [nx, ny] = [normal[j], normal[j + 1]]
      if (cos * nx + sin * ny - sin * nx + cos * ny + normal[j + 2] < 0.02) continue
      const [x, y, z] = [pos[j] - C, pos[j + 1] - C, pos[j + 2]]
      // The rims of the two nearer walls go with them. (cos + sin is how squarely the y wall faces us, cos - sin the x wall.)
      const rim = id[i] && id[i] < 200 ? C + 0.5 : C - 3 // what hangs on a wall goes too
      if (z >= (id[i] >= 200 ? 0 : 1) && ((x < -rim && cos - sin < 0) || (x > rim && cos - sin > 0) || (y < -rim && cos + sin < 0) || (y > rim && cos + sin > 0))) continue
      const a = cos * x + sin * y
      const b = cos * y - sin * x
      const sx = Math.round(OX + a - b)
      const sy = Math.round(OY + (a + b) / 2 + C - z)
      const d = a + b + z - order * 0.7
      // Two by two, so walls that widen as they swing round don't show gaps. The extra dots give way to real ones.
      for (let k = 0; k < 4; k++) {
        const px = sx + (k & 1)
        const py = sy + (k >> 1)
        if (px < 0 || py < 0 || px >= RW || py >= RH) continue
        const p = py * RW + px
        const dd = k ? d - 1.2 : d
        if (dd > depth[p]) { depth[p] = dd; to[p] = from[i] }
      }
    }
  })
}
