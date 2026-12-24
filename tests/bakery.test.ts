import { describe, expect, it } from 'vitest'
import { BAKES, findIn, hard, near, run, runner, T, at, type Runner } from '../src/games/bakery'
import { biscuit } from '../src/games/biscuit'
import { noodle } from '../src/games/noodle'

const pad = { up: false, down: false, left: false, right: false, a: false, b: false, start: false }

/** Try every input from every place the real movement can reach. Blocks stay whole, so nothing relies on breaking them. */
function explore(map: string[]) {
  const goals = ['o', 'J', 'C', 'F'].flatMap((c) => findIn(map, c))
  const left = new Set(goals.map((_, i) => i))
  const p = findIn(map, 'P')[0]
  const seen = new Set<string>()
  const queue: Runner[] = [runner(p.x * T + 8, (p.y + 1) * T)]
  const pads = [-1, 0, 1].flatMap((d) => [true, false].map((a) => ({ left: d < 0, right: d > 0, a, b: true })))
  while (queue.length && left.size) {
    const from = queue.pop()!
    for (const input of pads) {
      const b = { ...from }
      for (let i = 0; i < 7; i++) {
        run(map, b, input)
        for (const g of left) if (near(b, goals[g].x, goals[g].y)) left.delete(g)
      }
      if (b.y > map.length * T + 20) continue
      const key = [b.x / 5, b.y / 5, b.vx * 1.6, b.vy].map(Math.round).join() + b.held + !!b.coyote
      if (!seen.has(key)) { seen.add(key); queue.push(b) }
    }
  }
  return [...left].map((i) => goals[i])
}

describe('Biscuit Run', () => {
  it.each(BAKES)('$name: everything can be reached, and every tin can be bumped', ({ map }) => {
    expect(new Set(map.map((r) => r.length)).size).toBe(1)
    for (const [c, n] of [['P', 1], ['F', 1], ['C', 1], ['J', 3]] as const) expect(findIn(map, c), c).toHaveLength(n)
    for (const c of ['T', 'U']) for (const t of findIn(map, c)) expect(hard(at(map, t.x, t.y + 1))).toBe(false)
    for (const c of ['P', 'F', 'C', 'e', 'n']) for (const t of findIn(map, c)) expect(at(map, t.x, t.y + 1), `${c} stands on something`).toBe('#')
    expect(explore(map)).toEqual([])
  }, 60_000)

  it('stops soon after you let go, on the ground and in the air', () => {
    const { map } = BAKES[0]
    const start = findIn(map, 'P')[0]
    const still = { left: false, right: false, a: false, b: false }
    for (const jump of [false, true]) {
      const b = runner(start.x * T + 8, (start.y + 1) * T)
      for (let i = 0; i < 40; i++) run(map, b, { ...still, right: true, b: true, a: jump && i > 34 })
      const from = b.x
      for (let i = 0; i < 60; i++) run(map, b, still)
      expect(b.vx).toBe(0)
      expect(b.x - from).toBeLessThan(jump ? 45 : 14)
    }
  })

  it('keeps tarts, survives bad saves and plays on its own', () => {
    for (const bad of [null, 'x', {}, { level: 99 }, { level: 0, unlocked: 0, tarts: null }]) expect(() => biscuit(bad, () => {}).save()).not.toThrow()
    const g = biscuit(null, () => {})
    for (let i = 0; i < 4000; i++) g.step({ pad: { ...pad, right: true, b: i % 200 < 150, a: i % 50 < 25 }, hit: pad, pointer: { x: 0, y: 0, down: false } })
    const s = JSON.parse(JSON.stringify(g.save()))
    expect(s.cookies).toBeGreaterThan(0)
    expect(biscuit(s, () => {}).save()).toEqual(s)
  })
})

describe('Noodle', () => {
  it('grows, wraps round the bowl, ends on a bite and keeps the best score', () => {
    const steer = (dir: 'up' | 'down' | 'left' | 'right') => ({ pad, hit: { ...pad, [dir]: true }, pointer: { x: 0, y: 0, down: false } })
    const idle = { pad, hit: pad, pointer: { x: 0, y: 0, down: false } }
    const g = noodle({ body: [[5, 5], [4, 5], [3, 5]], dir: [1, 0], food: [6, 5, 0], score: 0, best: 0, over: false }, () => {})
    for (let i = 0; i < 20; i++) g.step(idle)
    let s = g.save() as { body: number[][]; score: number; over: boolean }
    expect(s.body.length).toBeGreaterThan(3)
    expect(s.score).toBeGreaterThan(0)
    for (let i = 0; i < 400; i++) g.step(idle)
    s = g.save() as typeof s
    expect(s.over).toBe(false) // round and round, never hitting a wall
    const long = noodle({ body: [[5, 5], [4, 5], [3, 5], [2, 5], [1, 5], [0, 5]], dir: [1, 0], food: [15, 9, 0], score: 7, best: 0, over: false }, () => {})
    for (const d of ['down', 'left', 'up'] as const) { long.step(steer(d)); for (let i = 0; i < 12; i++) long.step(idle) }
    expect(long.save()).toMatchObject({ over: true, best: 7 })
    for (const bad of [null, 'x', {}, { body: [[99, 99]] }]) expect(() => noodle(bad, () => {}).step(idle)).not.toThrow()
  })
})
