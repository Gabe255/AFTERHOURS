// The street outside, drawn once in daylight. Whatever shines goes on a second layer, so night can fall on the first.
import { rnd } from '../room/render'

export const LONG = 1660
export const TALL = 190 // from the top of the tallest roof to the bottom of the road
export const CURB = 146 // where shoes meet the pavement

export type PlaceId = 'home' | 'bakery' | 'arcade' | 'books' | 'ramen' | 'records' | 'fountain' | 'bench' | 'pond' | 'cinema' | 'machine' | 'lookout'
export const PLACES: { id: PlaceId; x: number; w: number; name: string; verb: string }[] = [
  { id: 'home', x: 92, w: 22, name: 'Home', verb: 'Go inside' },
  { id: 'bakery', x: 262, w: 44, name: "Pim's Bakery", verb: 'Play Biscuit Run' },
  { id: 'arcade', x: 402, w: 50, name: 'VANTA Arcade', verb: 'Pick a cabinet' },
  { id: 'books', x: 540, w: 42, name: 'The Slow Page', verb: 'Read something' },
  { id: 'ramen', x: 660, w: 42, name: 'Noodle Bar', verb: 'Play Noodle' },
  { id: 'records', x: 778, w: 42, name: 'Late Bus Records', verb: 'Try another station' },
  { id: 'bench', x: 894, w: 20, name: 'Park bench', verb: 'Sit down' },
  { id: 'fountain', x: 974, w: 26, name: 'Fountain', verb: 'Toss a coin' },
  { id: 'pond', x: 1082, w: 34, name: 'Duck pond', verb: 'Feed the ducks' },
  { id: 'cinema', x: 1236, w: 56, name: 'The Meridian', verb: "See what's on" },
  { id: 'machine', x: 1352, w: 14, name: 'Drinks machine', verb: 'Press a button' },
  { id: 'lookout', x: 1530, w: 50, name: 'Lookout', verb: 'Look at the city' },
]
export const LAMPS = [172, 332, 474, 602, 720, 850, 1024, 1150, 1318, 1424, 1600]

// 3x5 letters, five rows of three bits each
const FONT: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552',
  P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', "'": '22000', '2': '61247', '4': '55711', ' ': '00000',
}
export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, k = 1) {
  g.fillStyle = color
  for (const ch of s) {
    ;[...(FONT[ch] ?? FONT[' '])].forEach((row, j) => { for (let i = 0; i < 3; i++) if (+row & (4 >> i)) g.fillRect(x + i * k, y + j * k, k, k) })
    x += 4 * k
  }
}
const wide = (s: string, k = 1) => s.length * 4 * k - k

type Paint = (c: string, x: number, y: number, w: number, h: number) => void
const painter = (g: CanvasRenderingContext2D): Paint => (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h) }

export function paintStreet(art: CanvasRenderingContext2D, lit: CanvasRenderingContext2D) {
  const p = painter(art)
  const e = painter(lit)
  const Y = CURB
  const glow = (x: number, y: number, r: number, c: string, flat = 1) => {
    for (const [k, a] of [[1, 0.1], [0.72, 0.12], [0.45, 0.16]]) {
      lit.globalAlpha = a
      for (let dy = -Math.round(r * k * flat); dy <= r * k * flat; dy++) { const w = Math.round(Math.sqrt(1 - (dy / (r * k * flat)) ** 2) * r * k); e(c, x - w, y + dy, w * 2, 1) }
    }
    lit.globalAlpha = 1
  }
  /** A front made of courses of brick, with a cornice and shaded edges. */
  const front = (x: number, w: number, h: number, c: string, dark: string, light: string, kind: 'brick' | 'boards' | 'plaster' = 'brick') => {
    p(c, x, Y - h, w, h)
    for (let j = 0; j < h; j++) {
      if (kind === 'brick' && j % 4 === 3) p(dark, x, Y - h + j, w, 1)
      if (kind === 'boards' && j % 6 === 5) p(dark, x, Y - h + j, w, 1)
      if (kind === 'brick' && j % 4 !== 3) for (let i = (Math.floor(j / 4) % 2) * 4; i < w; i += 8) p(dark, x + i, Y - h + j, 1, 1)
      if (j % 4 === 0) for (let i = 0; i < w; i += 8) if (rnd(x + i, j) > 0.86) p(light, x + i + 1, Y - h + j, kind === 'plaster' ? 4 : 6, kind === 'plaster' ? 1 : 3)
    }
    p('#0000001c', x + w - 4, Y - h, 4, h)
    p(light, x - 3, Y - h - 5, w + 6, 3)
    p(dark, x - 3, Y - h - 2, w + 6, 2)
    for (let i = x; i < x + w - 3; i += 6) p(dark, i, Y - h, 3, 2)
  }
  const pane = (x: number, y: number, w: number, h: number, on: boolean, warm = '#ffd88e', frame = '#f0e4d0') => {
    p(frame, x - 2, y - 2, w + 4, h + 4)
    p('#7fa4b8', x, y, w, h)
    p('#a8c8d4', x, y, w, Math.round(h * 0.4))
    p('#d8eaf0', x + 2, y + 2, 1, h - 5)
    p(frame, x + (w >> 1), y, 1, h)
    p(frame, x, y + (h >> 1), w, 1)
    p('#fff2dc', x - 3, y + h + 2, w + 6, 2)
    if (!on) return
    e(warm, x, y, w, h)
    e('#fff0c4', x + 1, y + 1, w - 2, Math.round(h * 0.35))
    e('#6a4a4a', x + (w >> 1), y, 1, h)
    e('#6a4a4a', x, y + (h >> 1), w, 1)
    glow(x + (w >> 1), y + (h >> 1), w, warm)
  }
  const sign = (s: string, x: number, y: number, c: string, back: string, k = 1) => {
    const w = wide(s, k)
    p('#1c1a34', x - 5, y - 4, w + 10, 5 * k + 8)
    p(back, x - 4, y - 3, w + 8, 5 * k + 6)
    text(art, s, x, y, c, k)
    text(lit, s, x, y, c, k)
    glow(x + (w >> 1), y + 3, Math.round(w * 0.7), c, 0.4)
  }
  const awning = (x: number, y: number, w: number, a: string, b: string) => {
    for (let i = 0; i < w; i++) {
      const c = Math.floor(i / 7) % 2 ? a : b
      p(c, x + i, y, 1, 11)
      if (i % 7 > 0 && i % 7 < 6) p(c, x + i, y + 11, 1, 2)
      p('#00000030', x + i, y + 8, 1, 3)
    }
    p('#ffffff30', x, y, w, 2)
  }
  const shopWindow = (x: number, y: number, w: number, h: number, warm = '#ffd88e') => {
    p('#3a2a34', x - 2, y - 2, w + 4, h + 4)
    p('#6f8f9c', x, y, w, h)
    for (let i = 0; i < h; i++) p('#a8c4cc', x + 4 + (h - i) / 2, y + i, 5, 1)
    e(warm, x, y, w, h)
    e('#fff0c4', x, y, w, 5)
    glow(x + (w >> 1), y + h, Math.round(w * 0.9), warm, 0.6)
  }
  const door = (x: number, w: number, h: number, c: string, dark: string, light = true) => {
    p('#2a1e2c', x - 2, Y - h - 2, w + 4, h + 2)
    p(c, x, Y - h, w, h)
    p(dark, x + 2, Y - h + 3, w - 4, h >> 1)
    p('#f2c46b', x + w - 4, Y - Math.round(h * 0.42), 2, 2)
    if (light) { e('#ffdc9a', x + 2, Y - h + 3, w - 4, h >> 1); glow(x + (w >> 1), Y, w, '#ffcc80', 0.4) }
  }
  const both = (c: string, x: number, y: number, w: number, h: number) => { p(c, x, y, w, h); e(c, x, y, w, h) }

  // ---- Ground: pavement, curb, road
  p('#b8a8a8', 0, Y - 2, LONG, 18)
  for (let x = 0; x < LONG; x += 14) { p('#9c8c94', x, Y - 2, 1, 18); if (rnd(x, 1) > 0.7) p('#a89aa0', x + 1, Y + 6, 13, 9) }
  p('#9c8c94', 0, Y + 6, LONG, 1)
  p('#d4c6c0', 0, Y + 15, LONG, 2)
  p('#8a7c88', 0, Y + 17, LONG, 3)
  p('#5a566c', 0, Y + 20, LONG, TALL - Y - 20)
  for (let x = 0; x < LONG; x += 3) if (rnd(x, 2) > 0.7) p('#646078', x, Y + 21 + Math.floor(rnd(x, 3) * 22), 2, 1)
  for (let x = 0; x < LONG; x += 26) p('#e8d8a8', x, Y + 31, 13, 1)
  for (const x of [348, 1160]) for (let i = 0; i < 6; i++) p('#d8d0d0', x + i * 7, Y + 21, 4, 23) // crossings
  for (const x of [210, 700, 1290]) { p('#4a465c', x, Y + 26, 12, 4); p('#6e6a82', x + 1, Y + 27, 10, 1) }

  // ---- Home
  front(30, 130, 142, '#a85a4c', '#8a4440', '#c07058')
  for (const [x, y, on] of [[44, 14, 0], [84, 14, 1], [124, 14, 1], [44, 48, 1], [124, 48, 0], [44, 84, 1], [124, 84, 1]]) pane(x, Y - 142 + y, 20, 22, !!on, on && x === 44 ? '#a8c0ff' : '#ffd88e')
  // Your own window: red curtains, string lights, the cat on the sill
  pane(80, Y - 94, 30, 26, true)
  for (const [x, w] of [[80, 5], [105, 5]]) both('#b8505c', x, Y - 94, w, 26)
  for (let i = 0; i < 7; i++) both(['#ffe9a8', '#ff9a8a', '#ffd070'][i % 3], 82 + i * 4, Y - 92 + (i % 2), 2, 2)
  both('#2c2a44', 92, Y - 73, 8, 5); both('#2c2a44', 98, Y - 77, 5, 5); both('#2c2a44', 98, Y - 79, 1, 2); both('#2c2a44', 102, Y - 79, 1, 2)
  for (const y of [40, 76]) { p('#3a3048', 118, Y - 142 + y, 32, 2); for (let i = 0; i < 32; i += 3) p('#3a3048', 118 + i, Y - 148 + y, 1, 7); p('#4f9068', 121, Y - 153 + y, 8, 6); p('#e0708a', 123, Y - 154 + y, 2, 2) } // balconies
  p('#d8d0d0', 36, Y - 60, 12, 8); p('#9a94a4', 38, Y - 58, 5, 4) // air conditioner
  for (let i = 0; i < 4; i++) p(i % 2 ? '#c8bcb8' : '#b0a4a4', 74 - i * 2, Y - 2 + i, 36 + i * 4, 1)
  door(83, 18, 32, '#4f7f76', '#3a605c')
  p('#e8dcc4', 72, Y - 42, 40, 6); text(art, 'NO 24', 83, Y - 41, '#5a3a3c')
  for (const x of [68, 112]) { p('#c97a5c', x, Y - 8, 8, 8); p('#4f9068', x - 1, Y - 17, 10, 10); p('#6fb07c', x + 1, Y - 19, 5, 5) }
  p('#3a3450', 60, Y - 148, 14, 10); p('#8a7c88', 61, Y - 160, 12, 12); p('#6a5e70', 59, Y - 162, 16, 3) // water tank

  // ---- Bakery
  front(212, 104, 88, '#e8c8a0', '#d0a880', '#f6dcb8', 'plaster')
  pane(226, Y - 80, 16, 18, true); pane(256, Y - 80, 16, 18, false); pane(286, Y - 80, 16, 18, true)
  shopWindow(218, Y - 36, 44, 26)
  for (let i = 0; i < 5; i++) { both(['#c87a3c', '#e8b060', '#a85a30'][i % 3], 222 + i * 8, Y - 16, 6, 4); both('#f6d8a0', 223 + i * 8, Y - 16, 3, 1) }
  for (let i = 0; i < 4; i++) both('#c87a3c', 224 + i * 10, Y - 27, 7, 3)
  both('#8a5a3c', 218, Y - 24, 44, 1); both('#8a5a3c', 218, Y - 12, 44, 2)
  door(280, 18, 32, '#c0584c', '#94403c')
  awning(213, Y - 50, 102, '#d8584c', '#fff4e0')
  sign("PIM'S BAKERY", 226, Y - 59, '#ffe6a8', '#7a3c34')
  p('#5a3a34', 306, Y - 14, 9, 14); p('#2a2a34', 307, Y - 13, 7, 10); text(art, 'O', 309, Y - 11, '#fff') // chalkboard

  // ---- Arcade
  front(338, 128, 112, '#3c3670', '#2c2858', '#504890')
  for (let i = 0; i < 4; i++) pane(350 + i * 29, Y - 100, 16, 14, i !== 2, i % 2 ? '#ff9ac0' : '#8ae0f0', '#26224a')
  shopWindow(346, Y - 38, 38, 32, '#b07cff'); shopWindow(420, Y - 38, 38, 32, '#5cc8f0')
  for (const x of [350, 366, 424, 440]) { both('#1c1836', x, Y - 30, 12, 24); both(['#ff7aa8', '#7af0c0', '#ffd070', '#8ab8ff'][(x >> 2) % 4], x + 2, Y - 27, 8, 7); both('#e0708a', x + 3, Y - 17, 2, 2); both('#f2b56b', x + 7, Y - 17, 2, 2) }
  door(392, 22, 34, '#26224a', '#6a4ad0')
  sign('ARCADE', 368, Y - 66, '#ff7ab8', '#1a1638', 3)
  text(art, 'VANTA', 393, Y - 78, '#9d7bff'); text(lit, 'VANTA', 393, Y - 78, '#c0a8ff')
  for (let i = 0; i < 16; i++) both(i % 2 ? '#ffe080' : '#ff7ab8', 340 + i * 8, Y - 44, 3, 2)

  // ---- Bookshop
  front(490, 98, 96, '#4f7a6c', '#3c6258', '#649484', 'boards')
  pane(504, Y - 86, 18, 20, false); pane(536, Y - 86, 18, 20, true); pane(562, Y - 86, 14, 20, true)
  shopWindow(496, Y - 40, 46, 32)
  for (const y of [28, 16]) { both('#6a4430', 496, Y - y, 46, 2); for (let i = 0; i < 15; i++) both(['#c9566f', '#5f86d8', '#f2b56b', '#8a63b0', '#e6dcc4'][Math.floor(rnd(i, y) * 5)], 497 + i * 3, Y - y - 5 - Math.floor(rnd(i, y, 2) * 4), 2, 5 + Math.floor(rnd(i, y, 2) * 4)) }
  door(554, 18, 34, '#7a4a34', '#5a3428')
  sign('THE SLOW PAGE', 512, Y - 53, '#f6e4b8', '#2c4a42')
  p('#7a5238', 576, Y - 12, 14, 12); for (let i = 0; i < 4; i++) p(['#c9566f', '#5f86d8', '#f2b56b', '#e6dcc4'][i], 578 + i * 3, Y - 17, 2, 6)

  // ---- Noodle bar, with stools under a cloth
  front(612, 96, 78, '#8a4a4c', '#6c363c', '#a45c58', 'boards')
  pane(626, Y - 72, 20, 14, true, '#ffb870'); pane(674, Y - 72, 20, 14, true, '#ffb870')
  shopWindow(618, Y - 38, 84, 24, '#ffbc6c')
  both('#3a2430', 654, Y - 32, 9, 12); both('#ffd8b0', 656, Y - 34, 5, 5); both('#f4f0e8', 655, Y - 37, 7, 3) // the cook
  for (const x of [630, 676]) { both('#8a8a98', x, Y - 20, 12, 6); both('#b8b8c4', x, Y - 20, 12, 1) }
  p('#5a3028', 614, Y - 15, 92, 4); p('#3c2024', 616, Y - 11, 88, 11)
  for (let i = 0; i < 6; i++) { both('#c8504c', 618 + i * 14, Y - 40, 13, 12); both('#a83c40', 618 + i * 14, Y - 30, 13, 2) }
  text(art, 'NOODLE', 640, Y - 37, '#fff0d8'); text(lit, 'NOODLE', 640, Y - 37, '#fff0d8')
  for (const x of [626, 644, 666, 684]) { p('#c8504c', x, Y - 10, 10, 3); p('#4a4458', x + 4, Y - 7, 2, 7) }
  for (const x of [614, 700]) { both('#e8503c', x, Y - 54, 8, 11); both('#ffb060', x + 2, Y - 52, 4, 7); p('#2a1e2c', x + 1, Y - 55, 6, 1); glow(x + 4, Y - 48, 16, '#ff8a4c') }

  // ---- Record shop
  front(730, 98, 100, '#6a5488', '#544070', '#8068a0')
  pane(744, Y - 90, 18, 20, true); pane(770, Y - 90, 18, 20, true, '#a8c0ff'); pane(796, Y - 90, 18, 20, false)
  shopWindow(736, Y - 38, 50, 28, '#ffcc80')
  for (let i = 0; i < 4; i++) { const x = 742 + i * 11; both(['#e0708a', '#6fc0a0', '#f2b56b', '#7f9ae8'][i], x - 2, Y - 28, 9, 9); both('#1c1a34', x, Y - 26, 5, 5); both('#fff', x + 2, Y - 24, 1, 1) }
  both('#3a2a44', 736, Y - 16, 50, 6)
  door(796, 18, 34, '#3f4a94', '#2c3470')
  sign('LATE BUS', 762, Y - 56, '#8ae0f0', '#2a2050', 2)

  // ---- Park: hedge, trees, bench, fountain, pond
  p('#7a9c6c', 842, Y - 6, 298, 8); p('#5f8458', 842, Y - 2, 298, 4)
  for (let x = 842; x < 1140; x += 5) p(rnd(x, 7) > 0.5 ? '#8cb07a' : '#6a9060', x, Y - 7 - Math.floor(rnd(x, 8) * 2), 4, 3)
  for (let x = 842; x < 1140; x += 7) { p('#3a4a4c', x, Y - 26, 1, 20) } p('#3a4a4c', 842, Y - 24, 298, 1); p('#3a4a4c', 842, Y - 10, 298, 1)
  for (const [x, s] of [[866, 1], [932, 1.15], [1046, 1.25], [1128, 1]]) {
    p('#6a4838', x - 3, Y - 46 * s, 6, 46 * s); p('#84604a', x - 3, Y - 46 * s, 2, 46 * s)
    for (let i = 0; i < 26; i++) {
      const [a, r] = [rnd(x, i) * 6.3, rnd(x, i, 2) * 17 * s]
      const c = ['#3f7a5c', '#4f9068', '#64a878', '#e89a5c'][Math.floor(rnd(x, i, 3) * (x === 932 ? 4 : 3))]
      const [cx, cy, q] = [Math.round(x + Math.cos(a) * r), Math.round(Y - 56 * s + Math.sin(a) * r * 0.8), 5 + Math.floor(rnd(x, i, 4) * 4)]
      p(c, cx - q, cy - q + 2, q * 2, q * 2 - 4); p(c, cx - q + 2, cy - q, q * 2 - 4, q * 2)
    }
  }
  p('#8a5a40', 880, Y - 9, 30, 3); p('#8a5a40', 880, Y - 17, 30, 2); p('#a8704e', 880, Y - 13, 30, 2); for (const x of [882, 906]) p('#3a3a48', x, Y - 18, 2, 18)
  p('#a8a0b0', 950, Y - 9, 50, 10); p('#c8c0cc', 948, Y - 11, 54, 3); p('#6fb0d0', 952, Y - 11, 46, 1); p('#a8a0b0', 972, Y - 27, 5, 17); p('#c8c0cc', 964, Y - 28, 21, 3)
  p('#5a94b4', 1052, Y - 3, 60, 7); p('#78b0c8', 1058, Y - 3, 44, 1); p('#4a7c9c', 1056, Y + 3, 52, 1); for (const x of [1052, 1108]) { p('#5f8a50', x, Y - 14, 1, 12); p('#7a4a34', x, Y - 17, 2, 5); p('#5f8a50', x + 3, Y - 10, 1, 8) }

  // ---- Cinema
  front(1168, 136, 118, '#b8707c', '#985460', '#d08c90', 'plaster')
  p('#7a3c50', 1168, Y - 118, 10, 118); p('#7a3c50', 1294, Y - 118, 10, 118)
  for (let i = 0; i < 3; i++) pane(1192 + i * 34, Y - 108, 18, 22, i === 1, '#ffd88e', '#f6dcc0')
  p('#2a1e2c', 1174, Y - 72, 124, 32); both('#fff4dc', 1178, Y - 60, 116, 16)
  for (let i = 0; i < 21; i++) { both(i % 2 ? '#ffe080' : '#ff9a5c', 1175 + i * 6, Y - 71, 3, 2); both(i % 2 ? '#ff9a5c' : '#ffe080', 1175 + i * 6, Y - 43, 3, 2) }
  text(art, 'MERIDIAN', 1206, Y - 67, '#ffe080'); text(lit, 'MERIDIAN', 1206, Y - 67, '#ffe080')
  text(art, 'HOW ISLANDS LEARNED TO FLY', 1184, Y - 58, '#7a2c40'); text(lit, 'HOW ISLANDS LEARNED TO FLY', 1184, Y - 58, '#7a2c40')
  text(art, 'LATE SHOW', 1218, Y - 51, '#3a3050'); text(lit, 'LATE SHOW', 1218, Y - 51, '#3a3050'); glow(1236, Y - 40, 74, '#ffdc9a', 0.4)
  for (const x of [1186, 1270]) { p('#e8dcc4', x, Y - 34, 18, 26); p(x < 1200 ? '#3c5a8c' : '#8c4a6c', x + 2, Y - 32, 14, 20); p('#ffd88e', x + 5, Y - 28, 6, 6); p('#241c44', x + 3, Y - 18, 12, 5) }
  door(1216, 18, 34, '#8c3c4c', '#c87878'); door(1238, 18, 34, '#8c3c4c', '#c87878')

  // ---- Drinks machine, bus stop
  p('#e8e4f0', 1342, Y - 34, 20, 34); p('#d8506c', 1342, Y - 34, 20, 6); p('#24203c', 1345, Y - 26, 14, 14); e('#dff0ff', 1345, Y - 26, 14, 14)
  for (let i = 0; i < 6; i++) both(['#5cc8f0', '#ff7a9c', '#ffd070'][i % 3], 1346 + (i % 3) * 4, Y - 24 + Math.floor(i / 3) * 6, 3, 4)
  p('#24203c', 1346, Y - 9, 12, 4); glow(1352, Y - 16, 22, '#cfe8ff')
  p('#5a6484', 1378, Y - 44, 40, 3); for (const x of [1380, 1414]) p('#5a6484', x, Y - 44, 2, 44); p('#a8c8d44a', 1382, Y - 40, 32, 30); p('#8a5a40', 1386, Y - 10, 24, 3); both('#ffd070', 1402, Y - 38, 9, 7); text(art, 'BUS', 1387, Y - 38, '#3a4468')

  // ---- Lookout: the street ends at a railing over the river
  p('#8a7c88', 1446, Y - 4, LONG - 1446, 4)
  for (let x = 1450; x < LONG; x += 8) p('#4a4a68', x, Y - 24, 2, 21); p('#6a6a8c', 1446, Y - 26, LONG - 1446, 3); p('#4a4a68', 1446, Y - 14, LONG - 1446, 1)
  p('#4a4a68', 1528, Y - 24, 4, 24); p('#6fa0b0', 1519, Y - 34, 22, 9); p('#c8e4ec', 1539, Y - 35, 4, 11); p('#3a3a54', 1515, Y - 32, 5, 5) // telescope
  p('#a8a0b0', 1476, Y - 12, 24, 12); p('#4f9068', 1474, Y - 19, 28, 9); for (let i = 0; i < 5; i++) p(['#ff9ab0', '#ffe080'][i % 2], 1478 + i * 5, Y - 21, 2, 2)

  // ---- Lamps, and the clutter that makes a street a street
  for (const x of LAMPS) {
    p('#3a3650', x, Y - 58, 2, 58); p('#3a3650', x - 2, Y - 4, 6, 4); p('#3a3650', x - 4, Y - 60, 10, 2)
    p('#fff0c4', x - 3, Y - 58, 8, 6); e('#fff0c4', x - 3, Y - 58, 8, 6)
    glow(x + 1, Y - 54, 26, '#ffc878'); glow(x + 1, Y + 4, 40, '#ffb860', 0.22)
  }
  for (const [x, c] of [[186, '#c8504c'], [716, '#4a6a9c']] as const) { p(c, x, Y - 18, 9, 18); p('#ffffff40', x, Y - 18, 9, 2); p('#1c1a34', x + 2, Y - 13, 5, 1) } // post boxes
  for (const x of [322, 836, 1326]) { p('#4a5a58', x, Y - 13, 9, 13); p('#647a74', x - 1, Y - 15, 11, 3) }
  for (const x of [596, 1156]) { p('#e8b04c', x, Y - 11, 6, 11); p('#c88c34', x - 2, Y - 8, 10, 2) }
  // A bicycle by the bookshop
  for (const x of [470, 486]) { for (let a = 0; a < 20; a++) p('#2a2a3c', x + Math.round(Math.cos(a / 3.18) * 5), Y - 6 + Math.round(Math.sin(a / 3.18) * 5), 1, 1) } p('#e0705c', 472, Y - 12, 13, 1); p('#e0705c', 478, Y - 11, 1, 5); p('#2a2a3c', 484, Y - 16, 4, 1); p('#2a2a3c', 470, Y - 14, 4, 1)
}

export interface Look { skin: string; hair: string; top: string; legs: string }
export const LOOKS: Look[] = [
  { skin: '#f0c4a0', hair: '#4a2c34', top: '#f2b56b', legs: '#3f4a7c' },
  { skin: '#a8704e', hair: '#241c2c', top: '#6fc0a0', legs: '#4a3a5c' },
  { skin: '#e0a880', hair: '#c8784a', top: '#c9566f', legs: '#2c2946' },
  { skin: '#7a4a3c', hair: '#1c1628', top: '#8fa8e0', legs: '#5a3a44' },
  { skin: '#f6d4b4', hair: '#d8d0dc', top: '#8a63b0', legs: '#3a3450' },
  { skin: '#c88c64', hair: '#3a2430', top: '#e6dcc4', legs: '#6a4a3c' },
]
/** Someone on the pavement, feet at (x, y). `step` is 0 when standing still. */
export function person(g: CanvasRenderingContext2D, x: number, y: number, face: number, step: number, l: Look, umbrella = '', seated = false) {
  const p = painter(g)
  const f = (dx: number, w: number) => (face > 0 ? x + dx : x - dx - w)
  const bob = step % 2 ? 1 : 0
  const top = y - (seated ? 17 : 21) + bob
  if (seated) { p(l.legs, f(-2, 7), y - 7, 7, 3); p(l.legs, f(3, 2), y - 7, 2, 7) } else {
    const [a, b] = [[0, 0], [3, -2], [1, 0], [-2, 3]][step % 4]
    p('#241c34', f(-3 + a, 3), y - 1, 3, 1); p('#241c34', f(1 + b, 3), y - 1, 3, 1)
    p(l.legs, f(-3 + (a >> 1), 2), y - 7 + bob, 2, 6 - bob); p(l.legs, f(1 + (b >> 1), 2), y - 7 + bob, 2, 6 - bob)
  }
  p(l.top, f(-4, 8), top + 7, 8, 8); p('#00000028', f(-4, 2), top + 7, 2, 8)
  p(l.skin, f(-3, 6), top + 1, 6, 6); p(l.hair, f(-4, 7), top - 1, 7, 3); p(l.hair, f(-4, 3), top + 1, 3, 4); p('#241c34', f(1, 1), top + 3, 1, 2)
  if (umbrella) {
    p('#3a3450', f(4, 1), top - 7, 1, 17); p(l.skin, f(3, 3), top + 9, 3, 2)
    for (let i = 0; i < 6; i++) p(umbrella, x + 4 * face - 3 - i * 2, top - 13 + i, 7 + i * 4, 1)
    p('#ffffff44', x + 4 * face - 6, top - 11, 5, 2)
  } else p(l.skin, f(step % 4 === 1 ? 2 : 0, 2), top + 13, 2, 2)
}

export function car(g: CanvasRenderingContext2D, lit: boolean, x: number, y: number, dir: number, color: string, bus: boolean) {
  const p = painter(g)
  const w = bus ? 74 : 38
  const f = (dx: number, ww: number) => (dir > 0 ? x + dx : x + w - dx - ww)
  if (bus) {
    p(color, x, y - 28, w, 25); p('#00000024', x, y - 8, w, 5); p('#fff4dc', x, y - 11, w, 2)
    for (let i = 0; i < 6; i++) p(lit ? '#ffe6a8' : '#a8c8d4', x + 5 + i * 11, y - 24, 9, 9)
    p('#24203c', f(56, 16), y - 32, 16, 5); text(g, 'LATE', f(56, 16), y - 32, '#ffc060')
  } else {
    p(color, x, y - 11, w, 8); p(color, f(7, 22), y - 18, 22, 8); p(lit ? '#c8c0a0' : '#b0d0dc', f(9, 8), y - 16, 8, 5); p(lit ? '#c8c0a0' : '#b0d0dc', f(19, 8), y - 16, 8, 5); p('#ffffff40', x, y - 11, w, 1)
  }
  for (const dx of bus ? [10, 56] : [6, 26]) { p('#1c1a2c', f(dx, 8), y - 6, 8, 7); p('#8a8a9c', f(dx + 3, 2), y - 3, 2, 2) }
  p('#ff5c5c', f(0, 2), y - 9, 2, 3); p('#fff4c4', f(w - 2, 2), y - 9, 2, 3)
  if (lit) for (let i = 0; i < 26; i++) { g.globalAlpha = 0.24 * (1 - i / 26); p('#ffe9a8', f(w + i, 1), y - 9 - (i >> 3), 1, 4 + (i >> 2)) }
  g.globalAlpha = 1
}
