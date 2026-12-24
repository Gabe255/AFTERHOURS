import { N, OX, OY, quarter, RH, RW, type Color, type Raster } from '../room/render'

type Block = [x: number, y: number, z: number, w: number, d: number, h: number, c: Color, glow?: boolean]
/** Small solid things that move about town. Drawn over the finished picture, hidden by whatever stands in front. */
export function blocks(out: Uint8ClampedArray, over: Uint8Array, id: number, r: Raster, list: Block[], light: number[]) {
  for (const [x0, y0, z, w0, d0, h, c, glow] of list) {
    const odd = r.turn % 2
    const [w, d] = odd ? [d0, w0] : [w0, d0]
    const [x, y] = quarter(r.turn, Math.round(x0), Math.round(y0), w0, d0, N, N)
    const dot = (a: number, b: number, k: number, face: number) => {
      const [sx, sy] = [OX + a - b, OY + ((a + b) >> 1) - k]
      if (sx < 0 || sy < 0 || sx >= RW || sy >= RH) return
      const i = sy * RW + sx
      if (r.depth[i] > a + b + k + 1) return
      over[i] = id
      for (let n = 0; n < 3; n++) out[i * 4 + n] = ((c >> (16 - n * 8)) & 255) * (glow ? 1 : face * light[n])
      out[i * 4 + 3] = 255
    }
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) dot(x + i, y + j, z + h, 1)
    for (let k = 0; k < h; k++) {
      for (let i = 0; i < w; i++) dot(x + i, y + d - 1, z + k, 0.86)
      for (let j = 0; j < d; j++) dot(x + w - 1, y + j, z + k, 0.7)
    }
  }
}

/** A point on a square loop, and which way it is heading: 0 +x, 1 +y, 2 -x, 3 -y. */
const loop = (a: number, b: number, at: number): [number, number, number] => {
  const s = b - a
  const p = ((at % (s * 4)) + s * 4) % (s * 4)
  const k = p % s
  return p < s ? [a + k, a, 0] : p < s * 2 ? [b, a + k, 1] : p < s * 3 ? [b - k, b, 2] : [a, b - k, 3]
}
const CARS = [{ c: 0xc8504c, v: 17, at: 0 }, { c: 0x5f86d8, v: 17, at: 118 }, { c: 0x3f7a6c, v: 17, at: 190, bus: true }, { c: 0xe6dcc4, v: -14, at: 40 }, { c: 0xe0a03c, v: -14, at: 170 }]
export const FOLK = 100
const PEOPLE = [
  { top: 0x6fc0a0, hair: 0x241c2c, skin: 0xa8704e, a: 67, b: 107, v: 5, at: 0 }, { top: 0xc9566f, hair: 0xc8784a, skin: 0xe0a880, a: 67, b: 107, v: -4, at: 60 }, { top: 0x8fa8e0, hair: 0x1c1628, skin: 0x7a4a3c, a: 2, b: 171, v: 6, at: 300 },
  { top: 0x8a63b0, hair: 0xd8d0dc, skin: 0xf6d4b4, a: 2, b: 171, v: -5, at: 520 }, { top: 0xe6dcc4, hair: 0x3a2430, skin: 0xc88c64, a: 43, b: 131, v: 6, at: 90 }, { top: 0xf2b56b, hair: 0x4a2c34, skin: 0xf0c4a0, a: 43, b: 131, v: -5, at: 210 },
]
/** `hush` holds one person still while they talk. */
export function townLife(out: Uint8ClampedArray, over: Uint8Array, r: Raster, t: number, light: number[], dark: boolean, rain: boolean, hush: { who: number; at: number }) {
  over.fill(0)
  CARS.forEach((car, i) => {
    const [x, y, head] = loop(car.v > 0 ? 51 : 58, car.v > 0 ? 124 : 117, car.at + t * car.v)
    const dir = car.v > 0 ? head : (head + 2) % 4
    const [len, tall] = car.bus ? [17, 9] : [11, 3]
    /** Along the car from its tail, and across it. */
    const part = (a: number, b: number, z: number, l: number, w: number, h: number, c: Color, glow = false): Block => {
      const f = dir === 0 ? [a, b] : dir === 1 ? [-b - w, a] : dir === 2 ? [-a - l, -b - w] : [b, -a - l]
      return [x + f[0], y + f[1], z, dir % 2 ? w : l, dir % 2 ? l : w, h, c, glow]
    }
    const L = -len / 2
    blocks(out, over, 0, r, [
      part(L + 1, -3, 0, 2, 6, 2, 0x1c1a2c), part(-L - 3, -3, 0, 2, 6, 2, 0x1c1a2c), part(L, -3, 1, len, 6, tall, car.c),
      car.bus ? part(L + 1, -3, 6, len - 2, 6, 3, dark ? 0xffe6a8 : 0xb8d8e4, dark) : part(L + 2, -2.5, 4, 6, 5, 2, dark ? 0xd8c8a0 : 0xb8d8e4),
      car.bus ? part(L, -3, 9, len, 6, 1, 0xf6ecd6) : part(L + 3, -2.5, 6, 4, 5, 1, car.c),
      part(-L - 0.5, -3, 2, 1, 1, 1, 0xfff4c4, true), part(-L - 0.5, 2, 2, 1, 1, 1, 0xfff4c4, true), part(L, -3, 2, 1, 1, 1, 0xff5c5c, true),
    ], light)
  })
  PEOPLE.forEach((p, i) => {
    const time = hush.who === i && t - hush.at < 3 ? hush.at : t
    const [x, y] = loop(p.a, p.b, p.at + time * p.v)
    const step = Math.floor(time * 5 + i) % 2
    blocks(out, over, FOLK + i, r, [
      [x, y, 0, 1, 1, 2 + step, 0x3a3560], [x + 1, y + 1, 0, 1, 1, 3 - step, 0x3a3560], [x, y, 3, 2, 2, 3, p.top], [x, y, 6, 2, 2, 2, p.skin], [x, y, 8, 2, 2, 1, p.hair],
      ...(rain ? [[x - 2, y - 2, 11, 6, 6, 1, p.top], [x - 1, y - 1, 12, 4, 4, 1, p.top], [x + 1, y + 1, 6, 1, 1, 5, 0x3a3450]] as Block[] : []),
    ], light)
  })
  // Two ducks, and the fountain's water
  for (const k of [0, 2.6]) {
    const [x, y] = [75 + Math.cos(t * 0.4 + k) * 2.4, 103.5 + Math.sin(t * 0.4 + k) * 1.6]
    blocks(out, over, 10, r, [[x, y, 0, 2, 1, 1, k ? 0xf6ecd6 : 0xa08468], [x + 1, y, 1, 1, 1, 1, k ? 0xf6ecd6 : 0x3f7a5c]], light)
  }
  const drops: Block[] = []
  for (let i = 0; i < 14; i++) { const k = (t * 0.9 + i / 14) % 1; const a = i * 2.4; drops.push([87.5 + Math.cos(a) * k * 7, 87.5 + Math.sin(a) * k * 7, Math.max(3, 14 + k * 9 - k * k * 20), 1, 1, 1, 0xd8f0fa]) }
  for (let i = 0; i < 5; i++) { const k = (t * 0.4 + i / 5) % 1; drops.push([88 + Math.sin(k * 6 + i) * 2, 153, 40 + k * 14, 1, 1, 1, 0xf6e8e4]) }
  blocks(out, over, 9, r, drops, light)
}
