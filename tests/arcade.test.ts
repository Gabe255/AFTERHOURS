import { describe, expect, it } from 'vitest'
import { bricks, WALLS, type BricksSave } from '../src/games/bricks'
import { comet, pay, type CometSave } from '../src/games/comet'
import { defaults, hydrate } from '../src/core/store'

const pad = { up: false, down: false, left: false, right: false, a: false, b: false, start: false }
const idle = { pad, hit: pad, pointer: { x: 160, y: 90, down: false } }

/** Where the ball is, read from what the game draws: its white middle is the last box painted. */
const ballX = (g: { draw: (c: CanvasRenderingContext2D) => void }) => {
  let last = 160
  const c = { fillStyle: '', globalAlpha: 1, fillRect(x: number, _y: number, w: number) { if (this.fillStyle === '#ffffff' && w === 2) last = x + 1 } }
  g.draw(c as unknown as CanvasRenderingContext2D)
  return last
}

describe('Brickglow', () => {
  it.each(WALLS.map((_, i) => i))('wall %i can be cleared', (level) => {
    expect(WALLS[level].length % 14).toBe(0)
    const g = bricks({ level, wall: WALLS[level], score: 0, best: 0, lives: 99, over: false }, () => {})
    let n = 0
    for (; n < 60 * 600 && (g.save() as BricksSave).level === level; n++) {
      const x = ballX(g) + Math.sin(n / 50) * 14
      g.step({ pad, hit: { ...pad, a: n % 30 === 0 }, pointer: { x, y: 0, down: true } })
    }
    expect((g.save() as BricksSave).level).toBe((level + 1) % WALLS.length)
  })
  it('ends after the last light, keeps the best score and survives bad saves', () => {
    const g = bricks({ ...bricks(null, () => {}).save() as BricksSave, lives: 1, best: 40 }, () => {})
    for (let i = 0; i < 4000 && !(g.save() as BricksSave).over; i++) g.step({ pad: { ...pad, left: true }, hit: { ...pad, a: i === 5 }, pointer: { x: 0, y: 0, down: false } })
    expect(g.save()).toMatchObject({ over: true, lives: 0, best: 40 })
    for (const bad of [null, 'x', {}, { level: 99 }, { level: 0, wall: '1' }]) expect(() => bricks(bad, () => {}).step(idle)).not.toThrow()
  })
})

describe('Comet Post', () => {
  it('gathers and delivers letters, and ends after three knocks', () => {
    let seed = 7
    const g = comet(null, () => {}, () => (seed = (seed * 16807) % 2147483647) / 2147483647)
    let top = 0
    for (let i = 0; i < 12000 && !(g.save() as CometSave).over; i++) {
      // Fly at whatever matters most right now
      const bag = (g.save() as CometSave).bag
      const want = g.things().filter((o) => o.x > 40 && (o.kind === 'mail' || (o.kind === 'box' && bag))).sort((a, b) => a.x - b.x)[0]
      const at = g.at()
      g.step({ pad: { ...pad, a: true, up: !!want && want.y < at.y - 3, down: !!want && want.y > at.y + 3 }, hit: pad, pointer: { x: 0, y: 0, down: false } })
      top = Math.max(top, (g.save() as CometSave).score)
    }
    expect(top).toBeGreaterThan(pay(3))
    const drift = comet(null, () => {}, () => 0.5)
    for (let i = 0; i < 12000 && !(drift.save() as CometSave).over; i++) drift.step(idle)
    expect(drift.save()).toMatchObject({ over: true, hearts: 0 })
    for (const bad of [null, 'x', {}, { score: -1 }]) expect(() => comet(bad, () => {}).step(idle)).not.toThrow()
  })
})

it('hands new games to older saves once', () => {
  const old = (catalog?: number, installed = ['wave']) => hydrate({ v: 1, room: defaults().room, os: { ...defaults().os, catalog, installed, desktop: ['bin'] } }).os
  expect(old().installed).toEqual(['wave', 'biscuit', 'noodle', 'bricks', 'comet'])
  expect(old(2)).toMatchObject({ catalog: 3, installed: ['wave', 'bricks', 'comet'], desktop: ['bin', 'bricks', 'comet'] })
  expect(old(3).installed).toEqual(['wave'])
})
