import { beforeEach, describe, expect, it } from 'vitest'
import { parseEmbed, resolveAddress } from '../src/core/embeds'
import { createNode, destroyNodes, freeName, isTrashed, pathOf, restoreNode, trashNode } from '../src/core/files'
import { defaults, EXTRAS, hydrate, store } from '../src/core/store'
import { daylight, roomHour } from '../src/core/time'
import { collapse, deal, matches, S, shift } from '../src/games/blocks'
import { blockshift } from '../src/games/blockshift'
import { skybound } from '../src/games/skybound'
import { press, START } from '../src/os/apps/calc'
import { zoneAt, zoneRect } from '../src/os/wm'
import { isWet } from '../src/core/weather'
import { floorAt, N, project, RH, RW } from '../src/room/render'
import { buildRoom, clampPlace, FIXTURES, freePlace, ITEMS, overlaps, placeOf, sizeOf } from '../src/room/scene'

beforeEach(() => store.replace(defaults()))

describe('saved state', () => {
  it('survives junk and fills gaps in older saves', () => {
    for (const junk of [undefined, null, 5, {}, { v: 2 }, []]) expect(hydrate(junk).os.wallpaper).toBe('horizon')
    const s = hydrate({ v: 1, os: { wallpaper: 'city' }, files: 'broken' })
    expect(s.os.wallpaper).toBe('city')
    expect(s.os.volume).toBe(0.6)
    expect(Array.isArray(s.files)).toBe(true)
  })
})

describe('links', () => {
  it('turns share links into official embeds', () => {
    const src = (u: string) => parseEmbed(u)?.src
    const yt = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
    for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://youtu.be/dQw4w9WgXcQ?si=x', 'https://m.youtube.com/shorts/dQw4w9WgXcQ', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ']) expect(src(u)).toBe(yt)
    expect(src('https://open.spotify.com/intl-de/track/abc123?si=1')).toBe('https://open.spotify.com/embed/track/abc123')
    expect(src('https://music.apple.com/us/album/name/123?i=456')).toBe('https://embed.music.apple.com/us/album/name/123?i=456')
    expect(src('https://soundcloud.com/artist/song')).toContain('https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fartist%2Fsong')
  })
  it('rejects lookalikes and unsafe schemes', () => {
    for (const u of ['javascript:alert(1)', 'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', 'https://notspotify.com/track/1', 'nonsense']) expect(parseEmbed(u)).toBeNull()
  })
  it('routes addresses', () => {
    expect(resolveAddress('example.com')).toEqual({ url: 'https://example.com/', mode: 'embed' })
    expect(resolveAddress('github.com/x')?.mode).toBe('external')
    expect(resolveAddress('http://example.com')?.mode).toBe('external')
    expect(resolveAddress('blue whales')).toEqual({ url: 'blue whales', mode: 'search' })
    expect(resolveAddress('https://www.google.com/search?q=blue+whales')).toEqual({ url: 'blue whales', mode: 'search' })
    expect(resolveAddress('https://www.youtube.com/results?search_query=red+panda')).toEqual({ url: 'https://www.bing.com/videos/search?q=red%20panda', mode: 'embed' })
    expect(resolveAddress('bing.com')?.mode).toBe('external')
    expect(resolveAddress('javascript:alert(1)')?.mode).toBe('search')
    expect(resolveAddress('  ')).toBeNull()
  })
})

describe('files', () => {
  it('bins and restores a folder with what is inside', () => {
    const folder = createNode('documents', 'Trip', 'folder')
    const inner = createNode(folder, 'list.txt', 'text', 'socks')
    const find = (id: string) => store.get().files.find((f) => f.id === id)!
    expect(pathOf(store.get().files, inner).map((p) => p.name)).toEqual(['Documents', 'Trip', 'list.txt'])
    trashNode(folder)
    expect(isTrashed(store.get().files, find(inner))).toBe(true)
    restoreNode(folder)
    expect(isTrashed(store.get().files, find(inner))).toBe(false)
    trashNode(inner)
    destroyNodes([folder])
    expect(find(inner)).toBeUndefined()
  })
  it('restores to Documents when the old folder is gone, without a name clash', () => {
    const folder = createNode('desktop', 'A', 'folder')
    const f = createNode(folder, 'x.txt', 'text', '')
    createNode('documents', 'x.txt', 'text', '')
    trashNode(f)
    trashNode(folder)
    restoreNode(f)
    expect(store.get().files.find((n) => n.id === f)).toMatchObject({ parent: 'documents', name: 'x (2).txt' })
    expect(freeName(store.get().files, 'documents', 'X.TXT')).toBe('X (3).TXT')
  })
})

describe('calculator', () => {
  const run = (keys: string) => [...keys].reduce(press, START).shown
  it.each([['1+2=', '3'], ['.1+.2=', '0.3'], ['2+3×4=', '20'], ['9÷0=', "Can't divide by zero"], ['9÷0=5+1=', '6'], ['50%', '0.5'], ['5±⌫', '0'], ['5+−2=', '3'], ['007', '7'], ['1.2.3', '1.23']])('%s gives %s', (k, want) => expect(run(k)).toBe(want))
})

describe('window snapping', () => {
  it('finds zones and splits the screen without gaps', () => {
    expect(zoneAt(2, 400, 1200, 800)).toBe('left')
    expect(zoneAt(1199, 10, 1200, 800)).toBe('tr')
    expect(zoneAt(600, 0, 1200, 800)).toBe('max')
    expect(zoneAt(600, 400, 1200, 800)).toBeNull()
    const [l, r] = [zoneRect('left', 1201, 800), zoneRect('right', 1201, 800)]
    expect(l.w + r.w).toBe(1201)
    expect(r.x).toBe(l.w)
  })
})

describe('Blockshift rules', () => {
  it('shifts wrap and undo', () => {
    const b = deal(5)
    for (const axis of ['row', 'col'] as const) {
      expect(shift(shift(b, axis, 2, 3), axis, 2, -3)).toEqual(b)
      expect(shift(b, axis, 2, S)).toEqual(b)
    }
  })
  it('finds runs of three or more, and only those', () => {
    const b = Array.from({ length: S * S }, (_, i) => 10 + i)
    b[0] = b[1] = b[2] = b[3] = 1
    b[6] = b[13] = b[20] = 2
    b[45] = b[46] = 3
    expect([...matches(b)].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 6, 13, 20])
  })
  it('refills after a clear, dropping blocks straight down', () => {
    const b = Array.from({ length: S * S }, (_, i) => i)
    const { board, fell } = collapse(b, new Set([14]), 1, () => 0)
    expect([board[0], board[7], board[14], board[21]]).toEqual([0, 0, 7, 21])
    expect([fell[0], fell[7], fell[14], fell[21]]).toEqual([1, 1, 1, 0])
  })
  it('never deals a finished line', () => { for (let i = 0; i < 50; i++) expect(matches(deal(4)).size).toBe(0) })
})

describe('game saves', () => {
  it('round-trip, and damaged ones start fresh', () => {
    for (const make of [skybound, blockshift]) {
      const s = JSON.parse(JSON.stringify(make(undefined, () => {}).save()))
      expect(make(s, () => {}).save()).toEqual(s)
      for (const bad of [{}, { level: 99 }, { board: [9] }, 'x', null]) expect(() => make(bad, () => {}).save()).not.toThrow()
    }
  })
})

describe('room', () => {
  it('fits on its canvas, and everything can be clicked from some side', () => {
    const room = structuredClone(store.get().room)
    for (const i of ITEMS.filter((x) => x.extra)) {
      const p = freePlace(room, i, placeOf(room, i))
      expect(p, i.label).not.toBeNull()
      room.hidden = room.hidden.filter((h) => h !== i.id)
      room.place[i.id] = p!
    }
    const most: Record<number, number> = {}
    for (let turn = 0; turn < 4; turn++) {
      expect(project(N - 1, N - 1, -9, turn)[1]).toBeLessThan(RH)
      expect(project(N - 1, 0, 0, turn)[0]).toBeLessThan(RW)
      const seen: Record<number, number> = {}
      for (const v of buildRoom({ ...room, turn }).id) seen[v] = (seen[v] ?? 0) + 1
      for (const k in seen) most[k] = Math.max(most[k] ?? 0, seen[k])
    }
    ITEMS.forEach((item, i) => { if (item.action) expect(most[i + 1] ?? 0, item.label).toBeGreaterThan(40) })
    for (const id in FIXTURES) expect(most[+id] ?? 0, id).toBeGreaterThan(40)
  }, 20_000)
  it('finds the floor under the pointer from every side', () => {
    for (let turn = 0; turn < 4; turn++) for (const [x, y] of [[10, 20], [150, 40], [90, 160]]) {
      const [a, b] = floorAt(...project(x, y, 0, turn), turn)
      expect(Math.hypot(a - x, b - y)).toBeLessThan(2.5)
    }
  })
  it('keeps the lamp on the desk when the desk is turned', () => {
    const room = structuredClone(store.get().room)
    const [desk, lamp] = ['desk', 'desklamp'].map((id) => ITEMS.find((i) => i.id === id)!)
    for (let rot = 0; rot < 4; rot++) {
      room.place.desk = { x: 60, y: 60, rot }
      const [p, size] = [placeOf(room, lamp), sizeOf(desk, rot)]
      expect(p.x >= 60 && p.y >= 60 && p.x + lamp.w <= 60 + size.w && p.y + lamp.d <= 60 + size.d).toBe(true)
    }
  })
  it('adds the new furniture to the catalog of an old save, not the room', () => {
    const old = structuredClone(defaults()) as { room: Record<string, unknown> }
    delete old.room.turn
    old.room.hidden = ['cat']
    old.room.ambience = { rain: 0, hum: 0 }
    const { room } = hydrate(old)
    expect(room.hidden).toEqual(['cat', ...EXTRAS])
    expect(room.ambience.rain).toBe(0.5)
    expect(hydrate({ ...defaults(), room: { ...defaults().room, hidden: [] } }).room.hidden).toEqual([])
  })
  it('knows wet weather', () => {
    expect([0, 3, 45].some(isWet)).toBe(false)
    expect([51, 65, 75, 95].every(isWet)).toBe(true)
  })
  it('starts without overlapping furniture and keeps pieces inside', () => {
    const { room } = store.get()
    for (const i of ITEMS.filter((x) => !x.extra)) {
      expect(overlaps(room, i, placeOf(room, i)), i.label).toBe(false)
      const p = clampPlace(i, 999, -999)
      expect(p.x + i.w).toBeLessThanOrEqual(N)
      expect(p.y).toBeGreaterThanOrEqual(0)
    }
  })
  it('knows the time', () => {
    expect(daylight(roomHour('day'))).toBe(1)
    expect(daylight(roomHour('night'))).toBe(0)
  })
})
