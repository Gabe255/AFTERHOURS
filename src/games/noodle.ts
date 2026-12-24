import { GH, GW, type Game, type Input, type Play } from './types'

type Spot = [number, number]
export interface NoodleSave { body: Spot[]; dir: Spot; food: [number, number, number]; score: number; best: number; over: boolean }
const [W, H, C] = [20, 11, 14]
const [X0, Y0] = [(GW - W * C) / 2, GH - H * C - 4]
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const

const inside = (p: unknown): p is Spot => Array.isArray(p) && Number.isInteger(p[0]) && Number.isInteger(p[1]) && p[0] >= 0 && p[0] < W && p[1] >= 0 && p[1] < H
const valid = (s: unknown): s is NoodleSave => {
  const v = s as NoodleSave
  return !!v && Array.isArray(v.body) && v.body.length > 1 && v.body.every(inside) && inside(v.food)
    && Array.isArray(v.dir) && Object.values(DIRS).some((d) => d[0] === v.dir[0] && d[1] === v.dir[1]) && Number.isFinite(v.score) && Number.isFinite(v.best)
}
const topping = (body: Spot[]): NoodleSave['food'] => {
  const free = Array.from({ length: W * H }, (_, i): Spot => [i % W, Math.floor(i / W)]).filter(([x, y]) => !body.some((b) => b[0] === x && b[1] === y))
  const [x, y] = free[Math.floor(Math.random() * free.length)] ?? [0, 0]
  return [x, y, Math.floor(Math.random() * 4)]
}
const fresh = (best = 0): NoodleSave => {
  const body: Spot[] = [[8, 5], [7, 5], [6, 5], [5, 5]]
  return { body, dir: [1, 0], food: topping(body), score: 0, best, over: false }
}

export function noodle(saved: unknown, play: Play): Game {
  let s: NoodleSave = valid(saved) ? structuredClone(saved) : fresh()
  let turns: Spot[] = []
  let t = 0
  let wait = 0
  let over = 0
  let swipe: { x: number; y: number } | null = null
  const steer = (d: Spot) => {
    const last = turns.at(-1) ?? s.dir
    if (turns.length < 2 && (d[0] !== 0) !== (last[0] !== 0)) turns.push(d)
  }
  return {
    step({ hit, pointer }: Input) {
      t++
      if (s.over) {
        over++
        if (over > 30 && (hit.a || (pointer.down && !swipe))) { s = fresh(s.best); over = 0; turns = [] }
        swipe = pointer.down ? { x: pointer.x, y: pointer.y } : null
        return
      }
      for (const k of ['up', 'down', 'left', 'right'] as const) if (hit[k]) steer([...DIRS[k]])
      if (!pointer.down) swipe = null
      else if (!swipe) swipe = { x: pointer.x, y: pointer.y }
      else {
        const [dx, dy] = [pointer.x - swipe.x, pointer.y - swipe.y]
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 14) { steer(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]); swipe = { x: pointer.x, y: pointer.y } }
      }
      // Starts gently and never gets frantic.
      if (++wait < Math.max(5, 12 - Math.floor(s.body.length / 7))) return
      wait = 0
      s.dir = turns.shift() ?? s.dir
      const [hx, hy] = s.body[0]
      const head: Spot = [(hx + s.dir[0] + W) % W, (hy + s.dir[1] + H) % H]
      const eats = head[0] === s.food[0] && head[1] === s.food[1]
      // The tail moves on as the head arrives, so following it closely is fine.
      if (!eats) s.body.pop()
      const bite = s.body.some((b) => b[0] === head[0] && b[1] === head[1])
      s.body.unshift(head)
      if (bite) { s.over = true; s.best = Math.max(s.best, s.score); over = 0; return play('hurt') }
      if (!eats) return
      s.score += 1 + s.food[2]
      s.best = Math.max(s.best, s.score)
      play('star', 0.8 + (s.score % 10) * 0.05)
      s.food = topping(s.body)
    },
    draw(g) {
      const box = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h) }
      box('#2a3a5c', 0, 0, GW, GH)
      for (let x = 0; x < GW; x += 16) for (let y = 0; y < GH; y += 16) if ((x + y) % 32 === 0) box('#30446a', x, y, 16, 16)
      box('#1a2440', X0 - 6, Y0 - 4, W * C + 12, H * C + 10)
      box('#d8584c', X0 - 6, Y0 - 6, W * C + 12, H * C + 10)
      for (let x = 0; x < W * C + 8; x += 12) box('#ffe6b0', X0 - 4 + x, Y0 - 5, 6, 2)
      box('#e8a850', X0, Y0, W * C, H * C)
      for (let i = 0; i < 26; i++) box(i % 3 ? '#f2bc68' : '#d89440', X0 + 6 + ((i * 67) % (W * C - 16)), Y0 + 4 + ((i * 41 + Math.sin(t * 0.02 + i) * 3) % (H * C - 10)), i % 3 ? 5 : 3, 2)
      const [fx, fy, kind] = [X0 + s.food[0] * C, Y0 + s.food[1] * C + Math.sin(t * 0.08), s.food[2]]
      if (kind === 0) { box('#3f8a5c', fx + 3, fy + 3, 8, 8); box('#a8e0a0', fx + 5, fy + 5, 4, 4) } // spring onion
      else if (kind === 1) { box('#fffaf0', fx + 1, fy + 2, 12, 10); box('#fffaf0', fx + 3, fy + 1, 8, 12); box('#ff8fa8', fx + 4, fy + 4, 6, 1); box('#ff8fa8', fx + 9, fy + 4, 1, 5); box('#ff8fa8', fx + 5, fy + 8, 5, 1); box('#ff8fa8', fx + 5, fy + 6, 1, 3) } // fish cake
      else if (kind === 2) { box('#8a4a38', fx + 1, fy + 4, 12, 7); box('#d87858', fx + 2, fy + 5, 10, 4); box('#ffd0b0', fx + 3, fy + 6, 7, 1) } // pork
      else { box('#fffaf0', fx + 2, fy + 1, 10, 12); box('#fffaf0', fx + 1, fy + 3, 12, 8); box('#f08a2c', fx + 4, fy + 4, 6, 6); box('#ffc060', fx + 5, fy + 5, 2, 2) } // egg
      for (let i = s.body.length - 1; i >= 0; i--) {
        const [x, y] = s.body[i]
        const [px, py] = [X0 + x * C, Y0 + y * C]
        box('#b87830', px + 1, py + 2, C - 2, C - 2)
        const col = s.over && over % 20 < 10 ? '#fffaf0' : '#fff0b8'
        box(col, px + 2, py + 2, C - 4, C - 4)
        const next = s.body[i - 1]
        if (next) { // joined up with the piece ahead, unless it went round the edge
          const [dx, dy] = [next[0] - x, next[1] - y]
          if (Math.abs(dx) + Math.abs(dy) === 1) box(col, px + 2 + dx * 5, py + 2 + dy * 5, C - 4, C - 4)
        }
        if (i % 2) box('#f0d488', px + 5, py + 5, 4, 4)
      }
      const [hx, hy] = s.body[0]
      const [ex, ey] = [X0 + hx * C + 5 + s.dir[0] * 2, Y0 + hy * C + 5 + s.dir[1] * 2]
      box('#2a1a2c', ex - (s.dir[1] ? 2 : 0), ey - (s.dir[0] ? 2 : 0), 2, 2)
      box('#2a1a2c', ex + (s.dir[1] ? 4 : 0), ey + (s.dir[0] ? 4 : 0), 2, 2)
    },
    save: () => structuredClone(s),
    hud: () => [s.over ? 'You bit yourself! Jump or tap to go again' : 'Noodle', `Score ${s.score}`, `Best ${s.best}`],
    menu: () => [{ label: 'New bowl', run: () => { s = fresh(s.best); turns = []; over = 0 } }],
  }
}
