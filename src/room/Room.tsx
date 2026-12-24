import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { sfx, type Sfx } from '../core/audio'
import { isFilm } from '../core/embeds'
import { isVisual, skip, toggle, videoElement } from '../core/media'
import { notify, session, store, type State, type TimeMode } from '../core/store'
import { getBlob } from '../core/db'
import { importFiles, pickFiles } from '../core/files'
import { clockText, daylight, goldenHour, roomHour } from '../core/time'
import { cover } from '../games/covers'
import { RoomDesigner, turnPiece } from '../os/apps/Designer'
import { BOOKS } from './books'
import { floorAt, hex, project, Raster, RH, RW, rnd, shade } from './render'
import { buildRoom, catSpots, clampPlace, FISH, freePlace, isDry, itemAt, itemById, MONITOR, overlaps, PALETTES, PHOTO, placeOf, POSTERS, relamp, roomLights, sizeOf, spot, SURF, thingsToDo, TV, type Action, type Place, type Thing } from './scene'
import { crossing, paintOrb, paintSky } from './sky'
import { sort, spin } from './spin'
import { wallpaperCanvas } from './wallpapers'

const canvas = (w: number, h: number) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  c.getContext('2d', { willReadFrequently: true })
  return c
}
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
interface Bit { x: number; y: number; vx: number; vy: number; life: number; color: number; shape: string[] }
const HEART = ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..']
const NOTE = ['..xx', '..x.', '..x.', 'xxx.', 'xx..']
const DROP = ['.x.', '.x.', 'xxx', 'xxx', '.x.']
const PUFF = ['.xx.', 'xxxx', '.xx.']
const CRUMB = ['x']
const ZED = ['xxxx', '..x.', '.x..', 'xxxx']

type RGB = [number, number, number]
const line = (x: number, y: number, a: number, len: number) => {
  const [dx, dy] = [Math.sin(a), -Math.cos(a)]
  const along = x * dx + y * dy
  return along >= 0 && along <= len && Math.abs(x * dy - y * dx) < 0.8
}
function clockFace(u: number, v: number, d: Date): RGB {
  const [x, y] = [u - 10, v - 10]
  const m = d.getMinutes() / 60
  const dist = Math.hypot(x, y)
  if (dist > 9) return [90, 58, 60]
  if (line(x, y, ((d.getHours() % 12) + m) * (Math.PI / 6), 4.5) || line(x, y, m * Math.PI * 2, 7.5)) return [42, 34, 80]
  return dist > 7.6 && (Math.abs(x) < 1 || Math.abs(y) < 1) ? [200, 110, 90] : [251, 233, 204]
}
const FISHES: [number, number, number, RGB][] = [[0, 5, 5, [255, 150, 90]], [14, 10, 3.6, [255, 214, 120]], [25, 7, 4.4, [240, 130, 170]]]
export function tank(u: number, v: number, t: number, fed: number): RGB {
  if (v > FISH.h - 3) return (u * 7 + v) % 5 ? [214, 178, 128] : [180, 140, 100]
  if (v === 0) return [190, 235, 240]
  for (const [off, y0, speed, c] of FISHES) {
    const span = FISH.w - 6
    const p = (off + t * speed) % (span * 2)
    const right = p < span
    // Just after a feed they all come up for it.
    const y = fed < 5 ? 3 + (off % 3) : y0 + Math.sin(t + off) * 1.5
    const x = (u - 3 - (right ? p : span * 2 - p)) * (right ? 1 : -1)
    if (Math.abs(x) + Math.abs(v - y) * 1.5 < 3 || (x < -2 && x > -5 && Math.abs(v - y) < -x - 1.5)) return x > 1 && x < 2 && Math.abs(v - y) < 0.6 ? [40, 30, 60] : c
  }
  if (fed < 4 && (u * 13) % 7 === 0 && Math.abs(v - fed * 3) < 0.8) return [255, 230, 170]
  if (u % 9 === 4 && v > 6 + Math.sin(t + u) && Math.abs(Math.sin(v * 0.7 + t)) < 0.8) return [80, 160, 110]
  if (u % 11 === 7 && Math.floor(v + t * 6) % 13 === 0) return [220, 250, 255]
  return [40, 110 - v * 2, 160 - v * 2]
}
export function lava(u: number, v: number, t: number): RGB {
  let k = 0
  for (let i = 0; i < 3; i++) k += 2.4 / (1 + (u - 2.5 - Math.sin(t * 0.4 + i * 2)) ** 2 + (v - 8 - Math.sin(t * (0.22 + i * 0.07) + i * 2.1) * 7) ** 2)
  return k > 0.55 ? [255, 140, 120] : [150, 50, 140]
}

const FLAME: RGB[] = [[58, 26, 40], [176, 52, 40], [240, 112, 48], [255, 178, 84], [255, 236, 170]]
export function fire(u: number, v: number, t: number): RGB {
  if (u % 5 === 0 || v === 0 || v === 12) return [106, 98, 132]
  const up = 12 - v
  const tall = 6 + Math.sin(u * 1.7 + t * 5) * 2.5 + Math.sin(u * 0.8 - t * 8.3) * 2.2
  return FLAME[Math.max(0, Math.min(4, Math.round(((tall - up) / tall) * 5)))]
}
/** How brightly the fire burns just now, in steps so each only has to be lit once. */
const FLICKER = [0.8, 1, 1.18]
const flicker = (t: number) => Math.floor(((Math.sin(t * 3.1) + Math.sin(t * 7.7) * 0.6 + Math.sin(t * 1.3)) / 5.2 + 0.5) * 2.99)

/** The room as seen from one side, with the light already worked out. */
interface View { room: State['room']; shape: string; raster: Raster; ao: Float32Array; maps: Map<string, Float32Array>; live: number[]; lits: Map<string, ImageData> }
/** Changes that move nothing and repaint nothing. */
const QUIET: (keyof State['room'])[] = ['time', 'rain', 'ambience', 'welcomed', 'liveWeather', 'photo', 'turn']
/** Built in small pieces, so the other sides can be got ready between frames. */
function* buildView(room: State['room'], old?: View): Generator<void, View> {
  // Only switched some lamps? Repaint just those.
  const lampsOnly = old && old.room.turn === room.turn && (Object.keys(room) as (keyof State['room'])[]).every((k) => k === 'lamps' || QUIET.includes(k) || room[k] === old.room[k])
  if (lampsOnly) relamp(old.raster, room, Object.keys({ ...old.room.lamps, ...room.lamps }).filter((k) => old.room.lamps[k] !== room.lamps[k]))
  const raster = lampsOnly ? old.raster : buildRoom(room)
  // Colors and switches leave shadows where they were, and shadows are the slow part.
  const { place, hidden, doorOpen, plant, catSpot, curtainsClosed, book } = room
  const shape = JSON.stringify([place, hidden, doorOpen, plant, isDry(room), catSpot, curtainsClosed, book])
  const same = old?.shape === shape ? old : null
  if (!same) yield
  const ao = same?.ao ?? raster.occlusion()
  const maps = same?.maps ?? new Map<string, Float32Array>()
  if (!same) for (const l of roomLights(room)) { yield; maps.set(l.key, raster.lightMap(l.light)) }
  const live: number[] = []
  raster.surf.forEach((s, i) => { if (s) live.push(i) })
  if (!same) yield
  sort(raster)
  return { room, shape, raster, ao, maps, live, lits: new Map() }
}

/** Everything drawn, kept outside React: it repaints 15 times a second. */
class RoomPainter {
  views: (View | undefined)[] = []
  /** The pictures from before the last change, shown until new ones are ready. */
  old: (View | undefined)[] = []
  jobs: (ReturnType<typeof buildView> | undefined)[] = []
  frame = new ImageData(RW, RH)
  /** Angle in quarter turns while the room is being turned; null when it stands still. */
  angle: number | null = null
  shots = new Map<number, ImageData>()
  roomCanvas = canvas(RW, RH)
  sky?: HTMLCanvasElement
  /** Where the skyline starts, and each window's view before the sun or moon goes in. */
  open: number[] = []
  panes: { img: ImageData; open: number[] }[] = []
  skyKey = ''
  settled = 0
  windows = [canvas(68, 64), canvas(54, 56)]
  monitor = canvas(MONITOR.w, MONITOR.h)
  tv = canvas(TV.w, TV.h)
  photo = canvas(PHOTO.w, PHOTO.h)
  photoId?: string | null
  fedAt = -99
  ghost: { id: string; place: Place; bad: boolean } | null = null
  hover: number | null = null
  bits: Bit[] = []
  built?: State['room']

  get raster() { const turn = this.built?.turn ?? 0; return (this.views[turn] ?? this.old[turn])?.raster }

  /** Work on one side for a few milliseconds, or until it is done. */
  prepare(turn: number, budget = Infinity) {
    const end = performance.now() + budget
    while (!this.views[turn]) {
      const step = (this.jobs[turn] ??= buildView({ ...this.built!, turn }, this.old[turn])).next()
      if (step.done) { this.views[turn] = step.value; this.jobs[turn] = undefined }
      if (performance.now() > end) break
    }
    return this.views[turn]
  }

  /** The lit picture for one side, kept until the light changes. */
  lit(view: View, room: State['room'], hour: number, tvOn: boolean, pcOn: boolean, flame: number) {
    const key = `${Math.round(hour * 12)},${room.rain},${tvOn},${pcOn},${flame}`
    const had = view.lits.get(key)
    if (had) return had
    if (view.lits.size > 6) view.lits.clear()
    const img = new ImageData(RW, RH)
    const day = daylight(hour)
    const gold = goldenHour(hour)
    const wet = room.rain ? 0.72 : 1
    const shut = room.curtainsClosed ? 0.45 : 1
    const d = day * wet * shut
    const ambient = [0.5 + d * 0.42 + gold * 0.14 * shut, 0.43 + d * 0.4, 0.54 + d * 0.27]
    // Lamps matter less once the sun is up.
    const dim = 1 - day * 0.38
    const lights = roomLights(room).flatMap((l) => {
      let rgb = l.rgb(room)
      let k = dim
      if (l.key === 'sun') {
        if (room.curtainsClosed) return []
        const s = day > 0.05 || gold > 0.1 ? (room.rain ? 0.22 : 0.95) * Math.max(day, gold) : room.rain ? 0.22 : 0.42
        rgb = day > 0.05 || gold > 0.1 ? [s, s * (0.86 - gold * 0.3), s * (0.66 - gold * 0.35)] : [s * 0.6, s * 0.75, s * 1.25]
        k = 1
      }
      if (l.key === 'stove') k *= FLICKER[flame]
      if (l.key === 'monitor') k *= pcOn ? 1 : 0.3
      if (l.key === 'tv') k *= tvOn ? 1.25 : 0.55
      return rgb ? [{ map: view.maps.get(l.key)!, rgb: rgb.map((v) => v * k) }] : []
    })
    shade(view.raster, view.ao, ambient, lights, img.data)
    view.lits.set(key, img)
    return img
  }

  paintMonitor(s: State, t: number) {
    const g = this.monitor.getContext('2d')!
    const { w, h } = MONITOR
    if (!s.os.poweredOn) {
      g.fillStyle = '#14152e'
      g.fillRect(0, 0, w, h)
      g.fillStyle = Math.sin(t * 1.5) > 0 ? '#f2b56b' : '#a8744e'
      g.fillRect(14, 15, 18, 1)
      g.fillRect(20, 12, 6, 1)
      g.fillRect(18, 13, 10, 2)
      return
    }
    g.drawImage(wallpaperCanvas(s.os.wallpaper, w, h), 0, 0)
    const [sx, sy] = [w / innerWidth, (h - 3) / innerHeight]
    for (const win of [...session.get().windows].sort((a, b) => a.z - b.z)) {
      if (win.min) continue
      const [x, y, ww, hh] = win.max ? [0, 0, w, h - 3] : [win.x * sx, win.y * sy, Math.max(8, win.w * sx), Math.max(6, win.h * sy)].map(Math.round)
      g.fillStyle = s.os.dark ? '#2a2750' : '#f3eef8'
      g.fillRect(x, y, ww, hh)
      g.fillStyle = s.os.accent
      g.fillRect(x, y, ww, 1)
      g.fillStyle = s.os.dark ? '#4a4678' : '#cfc6de'
      for (let i = 3; i < hh - 1; i += 2) g.fillRect(x + 2, y + i, Math.max(2, (ww - 4) * (0.5 + ((i * 7) % 5) / 10)), 1)
    }
    g.fillStyle = s.os.dark ? '#1b1936' : '#e6dff0'
    g.fillRect(0, h - 3, w, 3)
    s.os.pinned.slice(0, 6).forEach((_, i) => {
      g.fillStyle = [s.os.accent, '#8fa8e0', '#c9768f', '#7fae9a'][i % 4]
      g.fillRect(Math.round(w / 2 - 9 + i * 3), h - 2, 1, 1)
    })
  }

  /** The picture frame: yours if you chose one, otherwise the hills. */
  paintPhoto(id: string | null) {
    if (this.photoId === id) return
    this.photoId = id
    const g = this.photo.getContext('2d', { willReadFrequently: true })!
    g.drawImage(wallpaperCanvas('hills', PHOTO.w, PHOTO.h), 0, 0)
    if (id) void getBlob(id).then((b) => b && createImageBitmap(b)).then((img) => {
      if (!img || this.photoId !== id) return
      const k = Math.max(PHOTO.w / img.width, PHOTO.h / img.height)
      g.imageSmoothingQuality = 'high'
      g.drawImage(img, (PHOTO.w - img.width * k) / 2, (PHOTO.h - img.height * k) / 2, img.width * k, img.height * k)
    }).catch(() => {})
  }

  paintTv(t: number) {
    const g = this.tv.getContext('2d')!
    const { track, playing } = session.get()
    const v = videoElement()
    g.fillStyle = '#0d0e22'
    g.fillRect(0, 0, TV.w, TV.h)
    if (track?.kind === 'file' && track.media === 'video' && v && v.videoWidth) {
      const k = Math.min(TV.w / v.videoWidth, TV.h / v.videoHeight)
      g.drawImage(v, (TV.w - v.videoWidth * k) / 2, (TV.h - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k)
      return true
    }
    if (isFilm(track)) {
      // The provider's pixels are off limits to the page, so the set shows moving colour instead.
      for (let y = 0; y < TV.h; y += 4) for (let x = 0; x < TV.w; x += 4) {
        const k = Math.sin(x * 0.12 + t * (playing ? 0.8 : 0)) + Math.sin(y * 0.2 - t * (playing ? 0.6 : 0))
        g.fillStyle = ['#3a2f68', '#5b4a86', '#b0607c', '#e08a78', '#f2b56b'][Math.floor(((k + 2) / 4) * 4.99)]
        g.fillRect(x, y, 4, 4)
      }
      return true
    }
    // Idle: the last game played drifts by, otherwise the VANTA mark.
    const last = store.get().games.recent[0]
    if (last) {
      cover(g, last.id, TV.w, TV.h, t)
      return true
    }
    const [x, y] = [Math.abs(((t * 5) % 72) - 36) + 4, Math.abs(((t * 3.1) % 34) - 17) + 4]
    g.fillStyle = ['#9d7bff', '#ff8fa8', '#6fd0d8'][Math.floor(t / 7) % 3]
    for (let i = 0; i < 10; i++) { const k = i >> 1; g.fillRect(x + k, y + i, 3, 1); g.fillRect(x + 10 - k, y + i, 3, 1) }
    return false
  }

  draw(g: CanvasRenderingContext2D, vw: number, vh: number, rx: number, ry: number, t: number) {
    const s = store.get()
    const room = s.room
    const hour = roomHour(room.time)
    const step = Math.round(hour * 12)
    // Moving furniture means new pictures of every side; turning the room does not.
    if (this.built !== room) {
      const b = this.built
      const same = b && (Object.keys(room) as (keyof State['room'])[]).every((k) => QUIET.includes(k) || room[k] === b[k])
      if (!same) { this.old = [0, 1, 2, 3].map((n) => this.views[n] ?? this.old[n]); this.views = []; this.jobs = []; this.settled = t }
      this.built = room
    }
    const tvOn = this.paintTv(t)
    const flame = still() ? 1 : flicker(t)
    const skyKey = `${step},${room.rain},${vw},${vh}`
    if (skyKey !== this.skyKey) {
      this.skyKey = skyKey
      this.sky = canvas(vw, vh)
      const img = new ImageData(vw, vh)
      this.open = paintSky(img, hour, room.rain, 0, Math.min(70, vh * 0.2))
      this.sky.getContext('2d')!.putImageData(img, 0, 0)
      this.panes = this.windows.map((w, i) => {
        const img = new ImageData(w.width, w.height)
        return { img, open: paintSky(img, hour, room.rain, i + 1, 30) }
      })
    }
    g.drawImage(this.sky!, 0, 0)
    const across = still() ? 0.72 : crossing(room.time, hour)
    paintOrb(g, this.open, hour, room.rain, across, Math.min(vw, vh) * 0.05)
    this.windows.forEach((w, i) => {
      const wg = w.getContext('2d')!
      wg.putImageData(this.panes[i].img, 0, 0)
      paintOrb(wg, this.panes[i].open, hour, room.rain, across, 7)
    })
    const drop = daylight(hour) > 0.5 ? 'rgba(232,240,255,.5)' : 'rgba(143,168,224,.38)'
    if (room.rain) {
      g.fillStyle = drop
      for (let i = 0; i < (vw * vh) / 900; i++) {
        const speed = 150 + (i % 5) * 26
        const y = (rnd(i, 1) * 999 + t * speed) % (vh + 10)
        g.fillRect((((rnd(i, 2) * vw - y * 0.18) % vw) + vw) % vw | 0, (y - 8) | 0, 1, 3 + (i % 3))
      }
    }

    this.paintMonitor(s, t)
    this.paintPhoto(room.photo)
    const picture = (view: View) => {
      this.compose(view, this.lit(view, room, hour, tvOn, s.os.poweredOn, this.angle === null ? flame : 1).data, s, t)
      return view
    }
    const rc = this.roomCanvas.getContext('2d')!
    if (this.angle !== null) {
      const near = Math.round(this.angle)
      const far = this.angle > near ? near + 1 : near - 1
      const shots: { raster: Raster; pixels: Uint8ClampedArray }[] = []
      for (const n of [near, far]) {
        const turn = ((n % 4) + 4) % 4
        // Carry on with the sides we have while the next one is finished off.
        const view = this.prepare(turn, this.shots.size || this.old[turn] || n !== near ? 7 : Infinity) ?? this.old[turn]
        if (!view) continue
        if (!this.shots.has(turn)) { picture(view); this.shots.set(turn, new ImageData(new Uint8ClampedArray(this.frame.data), RW, RH)) }
        shots.push({ raster: view.raster, pixels: this.shots.get(turn)!.data })
      }
      // The other two sides fill in what furniture hides from these, one new picture a frame.
      for (const n of [near + 2, near * 2 - far]) {
        const turn = ((n % 4) + 4) % 4
        const view = this.views[turn] ?? this.old[turn]
        if (!view || shots.length < 2) continue
        const had = this.shots.get(turn)
        if (had) { shots.push({ raster: view.raster, pixels: had.data }); continue }
        picture(view)
        this.shots.set(turn, new ImageData(new Uint8ClampedArray(this.frame.data), RW, RH))
        break
      }
      // Quick spins can arrive before their picture does; any side is better than none.
      if (!shots.length) for (const [turn, img] of this.shots) shots.push({ raster: (this.views[turn] ?? this.old[turn])!.raster, pixels: img.data })
      spin(shots, this.angle, this.frame.data)
      rc.putImageData(this.frame, 0, 0)
      g.drawImage(this.roomCanvas, rx, ry)
      return
    }
    this.shots.clear()
    const view = picture(this.prepare(room.turn, this.old[room.turn] && !still() ? 45 : Infinity) ?? this.old[room.turn]!)
    const r = view.raster
    // With nothing else going on, get the sides next door ready to turn to.
    if (t - this.settled > 0.6) for (const n of [1, 3, 2]) if (!this.views[(room.turn + n) % 4]) { this.prepare((room.turn + n) % 4, 8); break }
    // Then light them, one a frame, so a turn starts at once.
    if (this.views.filter(Boolean).length === 4) for (const v of this.views) {
      const had = v!.lits.size
      this.lit(v!, room, hour, tvOn, s.os.poweredOn, 1)
      if (v!.lits.size !== had) break
    }
    if (this.hover) {
      const id = r.id
      const same = (i: number) => id[i] === this.hover || (id[i] >= 200 && this.hover! >= 200)
      for (let i = RW; i < id.length - RW; i++)
        if (!same(i) && (same(i - 1) || same(i + 1) || same(i - RW) || same(i + RW))) this.frame.data.set([255, 240, 196, 255], i * 4)
    }
    rc.putImageData(this.frame, 0, 0)
    const g0 = this.ghost
    if (g0) {
      const { w, d } = sizeOf(itemById(g0.id)!, g0.place.rot ?? 0)
      const { x, y } = g0.place
      rc.beginPath()
      for (const [cx, cy] of [[x, y], [x + w - 1, y], [x + w - 1, y + d - 1], [x, y + d - 1]]) rc.lineTo(...project(cx, cy, 0, room.turn))
      rc.closePath()
      rc.fillStyle = g0.bad ? 'rgba(224,80,100,.55)' : 'rgba(255,214,148,.5)'
      rc.fill()
      rc.strokeStyle = g0.bad ? '#ff8fa8' : '#fff0c4'
      rc.stroke()
    }
    this.particles(rc, room, t)
    g.drawImage(this.roomCanvas, rx, ry)
  }

  /** Lit picture plus everything that moves: screens, windows, fire, fish. */
  compose(view: View, lit: Uint8ClampedArray, s: State, t: number) {
    const room = s.room
    const out = this.frame.data
    out.set(lit)
    const mon = this.monitor.getContext('2d')!.getImageData(0, 0, MONITOR.w, MONITOR.h).data
    const tv = this.tv.getContext('2d')!.getImageData(0, 0, TV.w, TV.h).data
    const photo = this.photo.getContext('2d')!.getImageData(0, 0, PHOTO.w, PHOTO.h).data
    const now = new Date()
    const views = this.windows.map((w) => w.getContext('2d')!.getImageData(0, 0, w.width, w.height))
    const r = view.raster
    for (const i of view.live) {
      const [u, v, surf] = [r.uv[i * 2], r.uv[i * 2 + 1], r.surf[i]]
      let c: [number, number, number] = [16, 16, 32]
      const from = (d: Uint8ClampedArray, w: number): [number, number, number] => { const k = (v * w + u) * 4; return [d[k], d[k + 1], d[k + 2]] }
      if (surf === SURF.monitor) c = from(mon, MONITOR.w)
      else if (surf === SURF.tv) { c = from(tv, TV.w); if (v % 2) c = [c[0] * 0.9, c[1] * 0.9, c[2] * 0.93] }
      else if (surf === SURF.windowL || surf === SURF.windowR) {
        const w = views[surf - SURF.windowL]
        c = from(w.data, w.width)
        if (room.rain) {
          // Streaks behind the glass, and a few beads crawling down it
          if ((u * 53 + Math.floor(v / 3) * 7 - Math.floor(t * 34) * 7) % 41 === 0) c = [c[0] + 46, c[1] + 50, c[2] + 62]
          const lane = (u * 37) % 11
          if (lane === 0 && Math.abs(((v - t * (3 + (u % 5))) % 40 + 40) % 40) < 2) c = [c[0] + 70, c[1] + 74, c[2] + 88]
        }
      } else if (surf === SURF.go) c = v < 5 ? [240, 138, 143] : (u + Math.floor(t * 3)) % 5 === 0 ? [255, 240, 196] : [58, 51, 88]
      else if (surf === SURF.photo) c = from(photo, PHOTO.w)
      else if (surf === SURF.fire) c = fire(u, v, t)
      else if (surf === SURF.clock) c = clockFace(u, v, now)
      else if (surf === SURF.fish) c = tank(u, v, t, t - this.fedAt)
      else if (surf === SURF.lava) c = lava(u, v, t)
      else if (surf === SURF.vanta) c = Math.sin(t * 2) > -0.3 ? [157, 123, 255] : [90, 70, 160]
      else if (surf === SURF.tower) {
        const [cx, cy] = [u - 4, (v % 9) - 4]
        if (Math.hypot(cx, cy) < 4 && v < 18) {
          const blade = Math.sin(Math.atan2(cy, cx) * 3 + t * (s.os.poweredOn ? 9 : 0)) > 0
          const led = hex(room.led)
          const k = Math.hypot(cx, cy) > 3 ? 1 : blade ? 0.55 : 0.25
          c = [((led >> 16) & 255) * k, ((led >> 8) & 255) * k, (led & 255) * k]
        } else c = [28, 26, 46]
      }
      out[i * 4] = c[0]
      out[i * 4 + 1] = c[1]
      out[i * 4 + 2] = c[2]
    }
  }

  particles(g: CanvasRenderingContext2D, room: State['room'], t: number) {
    const at = (id: string, dx: number, dy: number, z: number) => { const p = spot(room, id, dx, dy); return project(p.x, p.y, z, room.turn) }
    // Steam from the mug
    const [mx, my] = at('desk', 14, 26, 41)
    g.fillStyle = 'rgba(243,236,246,.45)'
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.5 + i / 5) % 1
      g.fillRect(Math.round(mx + Math.sin(k * 7 + i) * 1.6), Math.round(my - k * 13), 1, k < 0.7 ? 2 : 1)
    }
    const { track, playing } = session.get()
    if (playing && track && !room.hidden.includes('radio') && !still() && Math.random() < 0.06) this.emit('radio', 8, 8, 28, NOTE, [0xf2b56b, 0xc9768f, 0x8fa8e0][Math.floor(Math.random() * 3)], room)
    // A few dust motes in lamp light
    for (let i = 0; i < 9; i++) {
      g.fillStyle = `rgba(255,226,170,${0.12 + 0.28 * Math.max(0, Math.sin(t * 0.6 + i * 2))})`
      g.fillRect(Math.round(RW * 0.45 + Math.sin(t * 0.11 + i * 1.7) * 90), Math.round(RH * 0.5 + Math.cos(t * 0.08 + i * 2.3) * 60), 1, 1)
    }
    this.bits = this.bits.filter((b) => (b.life -= 1 / 15) > 0)
    for (const b of this.bits) {
      b.x += b.vx
      b.y += b.vy
      g.fillStyle = `#${b.color.toString(16).padStart(6, '0')}`
      g.globalAlpha = Math.min(1, b.life * 2)
      b.shape.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'x') g.fillRect(Math.round(b.x) + x, Math.round(b.y) + y, 1, 1) }))
      g.globalAlpha = 1
    }
  }

  emit(id: string, dx: number, dy: number, z: number, shape: string[], color: number, room: State['room'], fall = false) {
    const p = spot(room, id, dx, dy)
    const [x, y] = project(p.x, p.y, z, room.turn)
    this.bits.push({ x: x - 2 + Math.random() * 8 - 4, y: y - 6, vx: Math.random() * 0.4 - 0.2, vy: fall ? 1 : -0.6, life: fall ? 0.9 : 1.8, color, shape })
  }
}

const TIMES: [TimeMode, string][] = [['live', 'Real time'], ['cycle', 'Fast days'], ['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']]

const POCKETS = ['A bus ticket from last winter.', 'Three pens. One works.', 'Half a biscuit tin map.', 'Your keys! They were here all along.']
const SKIES = ['Three moons of Jupiter, all in a row.', 'A satellite waves. Probably.', 'The rings are tilted tonight.', 'Just a window across town. Someone waves back.']
const SNACKS = ['Cold noodles. Perfect.', 'Half a lemon and a mystery jar.', 'Strawberry milk!', 'Leftover pizza. Two slices.', 'Just the light. And a carrot.', 'Somebody saved you a dumpling.']
const nextOf = <T,>(list: T[], now: T) => list[(list.indexOf(now) + 1) % list.length]

export function Book({ id, close }: { id: string; close: () => void }) {
  const [page, setPage] = useState(0)
  const book = BOOKS.find((b) => b.id === id) ?? BOOKS[0]
  const sides = [null, ...book.pages, ...(book.pages.length % 2 ? [] : [''])]
  const turn = (by: number) => { sfx('page'); setPage(page + by) }
  const last = page + 2 >= sides.length
  return (
    <div className="book" role="dialog" aria-label={book.title} style={{ '--cover': book.color } as CSSProperties} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <i className="ribbon" aria-hidden="true" />
      <div className="leaves" key={page}>
        {sides.slice(page, page + 2).map((text, i) => (
          <section key={i}>
            {text === null ? <div className="book-title"><i aria-hidden="true" /><h2>{book.title}</h2><i aria-hidden="true" /></div> : text ? <p>{text}</p> : <p className="fin">The end</p>}
            <small>{text === null ? '' : page + i}</small>
          </section>
        ))}
      </div>
      <footer>
        <button disabled={!page} onClick={() => turn(-2)}>Back a page</button>
        {!last && <button className="book-close" onClick={close}>Put it back</button>}
        {last ? <button autoFocus onClick={close}>Put it back</button> : <button autoFocus onClick={() => turn(2)}>Next page</button>}
      </footer>
    </div>
  )
}

export function Room() {
  const wrap = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  const painter = useRef<RoomPainter>(null)
  painter.current ??= new RoomPainter()
  const geo = useRef({ rx: 0, ry: 0, css: 1 })
  const [label, setLabel] = useState<{ text: string; x: number; y: number } | null>(null)
  const [said, setSaid] = useState<{ text: string; x: number; y: number } | null>(null)
  const [decorating, setDecorating] = useState(false)
  const busy = useRef(false)
  const pets = useRef(0)
  const press = useRef<{ x: number; y: number; id?: string; dx: number; dy: number; moved: boolean; from?: number; grabbed?: number; lastX: number; at: number; speed: number } | null>(null)
  const room = store.use((s) => s.room)
  const picked = session.use((s) => s.picked)
  const { track, playing } = session.use((s) => s)

  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    let scale = 1
    const fit = () => {
      const dpr = devicePixelRatio || 1
      const [dw, dh] = [innerWidth * dpr, innerHeight * dpr]
      scale = Math.max(1, Math.floor(Math.min(dw / (RW - 8), (dh - 70 * dpr) / RH)))
      c.width = Math.ceil(dw / scale)
      c.height = Math.ceil(dh / scale)
      c.style.width = `${(c.width * scale) / dpr}px`
      c.style.height = `${(c.height * scale) / dpr}px`
      const spare = c.height - RH
      geo.current = { rx: (c.width - RW) >> 1, ry: Math.floor(spare * 0.46), css: scale / dpr }
      last = 0
    }
    let raf = 0
    let last = 0
    const slow = still()
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (now - last < (painter.current!.angle !== null ? 0 : slow ? 250 : 62)) return
      last = now
      painter.current!.draw(g, c.width, c.height, geo.current.rx, geo.current.ry, slow ? 3 : now / 1000)
    }
    fit()
    raf = requestAnimationFrame(loop)
    addEventListener('resize', fit)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', fit) }
  }, [])
  useEffect(() => { if (said) { const t = setTimeout(() => setSaid(null), 2600); return () => clearTimeout(t) } }, [said])
  // The selected piece stays marked on the floor.
  useEffect(() => {
    const i = decorating && picked ? itemById(picked) : undefined
    painter.current!.ghost = i && !room.hidden.includes(i.id) ? { id: i.id, place: placeOf(room, i), bad: false } : null
  }, [decorating, picked, room])
  useEffect(() => () => session.set((s) => void (s.picked = null)), [])
  // A room arranged before these existed may have something standing there.
  useEffect(() => {
    for (const id of ['stove', 'crate', 'backpack', 'telescope']) {
      const { room } = store.get()
      const i = itemById(id)!
      if (room.hidden.includes(id) || room.place[id] || !overlaps(room, i, placeOf(room, i))) continue
      const to = freePlace(room, i, placeOf(room, i))
      store.set((s) => { if (to) s.room.place[id] = to; else s.room.hidden.push(id) })
    }
  }, []) // once, on arrival

  const set = (f: (r: State['room']) => void) => store.set((s) => f(s.room))
  const toCanvas = (e: { clientX: number; clientY: number }) => {
    const { rx, ry, css } = geo.current
    const box = ref.current!.getBoundingClientRect() // the picture slides aside while decorating
    return [Math.floor((e.clientX - box.left) / css) - rx, Math.floor((e.clientY - box.top) / css) - ry]
  }
  const find = (e: { clientX: number; clientY: number }, reach: number, any = false) => {
    const r = painter.current!.raster
    if (!r) return null
    const [x, y] = toCanvas(e)
    // Fingers are blunt: look around the point for something that does something.
    for (let d = 0; d <= reach; d++) for (const [dx, dy] of d ? [[d, 0], [-d, 0], [0, d], [0, -d]] : [[0, 0]]) {
      const [px, py] = [x + dx, y + dy]
      if (px < 0 || py < 0 || px >= RW || py >= RH) continue
      const it = itemAt(r, px, py)
      if (it && (any || it.action)) return { it, id: r.id[py * RW + px] }
    }
    return null
  }

  /** Ease from the current angle to a whole turn, then stand still there. */
  const glide = useRef(0)
  /** Where the room is gliding to, while it is. */
  const heading = useRef<number | null>(null)
  const land = useRef<() => void>(() => {})
  const settle = (target: number, then?: () => void) => {
    const p = painter.current!
    cancelAnimationFrame(glide.current)
    const from = p.angle ?? store.get().room.turn
    const done = () => {
      set((r) => void (r.turn = ((target % 4) + 4) % 4))
      p.angle = null
      cancelAnimationFrame(glide.current)
      heading.current = null
      then?.()
    }
    if (still()) return done()
    heading.current = target
    land.current = done
    const ms = 180 + Math.min(2, Math.abs(target - from)) * 280
    let start = 0
    const step = (now: number) => {
      start ||= now
      const k = Math.min(1, (now - start) / ms)
      p.angle = from + (target - from) * (1 - (1 - k) ** 3)
      if (k < 1) glide.current = requestAnimationFrame(step)
      else done()
    }
    glide.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(glide.current), [])
  const rotate = (by: number) => {
    if (busy.current) return
    sfx('turn')
    setLabel(null)
    setSaid(null)
    // Pressing again before it stops carries on round.
    settle((heading.current ?? store.get().room.turn) + by)
  }

  const enter = (view: 'computer' | 'vanta' | 'go', id: string) => {
    if (busy.current) return
    const go = () => session.set((s) => void (s.view = view))
    if (still()) return go()
    setLabel(null)
    if (heading.current !== null) land.current()
    const now = store.get().room
    const rot = placeOf(now, itemById(id)!).rot
    // Screens only show on two of the four sides; walk round to one of them first.
    const front = view === 'computer' ? [0, 1] : view === 'vanta' ? [0, 3] : [0, 1, 2, 3]
    const away = !front.includes((rot + now.turn) % 4)
    const zoom = () => {
      busy.current = true
      const { turn } = store.get().room
      const f = (rot + turn) % 4
      const p = view === 'computer' ? spot(now, id, 46, 12) : view === 'vanta' ? spot(now, id, 10, 33) : spot(now, id, 17, 14)
      const [x, y] = project(p.x, p.y, view === 'computer' ? 54 : view === 'vanta' ? 40 : 16, turn)
      const { rx, ry, css } = geo.current
      const [cx, cy] = [(x + rx) * css, (y + ry) * css]
      const size = view === 'vanta' ? TV : MONITOR
      const s = Math.max(innerWidth / (size.w * css), innerHeight / (size.h * css)) * 1.05
      // Upright screens lean half a pixel per pixel; undoing that turns you to face them.
      const lean = view === 'go' ? 0 : f === 0 && view === 'computer' || f === 3 ? -0.5 : 0.5
      const to = (k: number, z: number) => `matrix(${z}, ${lean * k * z}, 0, ${z}, ${(innerWidth / 2) * k + cx * (1 - k) - z * cx}, ${(innerHeight / 2) * k + cy * (1 - k) - z * (cy + lean * k * cx)})`
      const w = wrap.current!
      w.style.transformOrigin = '0 0'
      const ease = (k: number) => k * k * (3 - 2 * k)
      const steps = Array.from({ length: 13 }, (_, i) => ease(i / 12))
      w.animate(steps.map((k) => ({ transform: to(k, s ** k), opacity: 1 })), { duration: 850, fill: 'forwards' }).onfinish = go
    }
    if (!away) return zoom()
    // Go round the short way to whichever good side is nearer.
    const by = front.map((f) => ((((f - rot - now.turn) % 4) + 6) % 4) - 2).sort((a, b) => Math.abs(a) - Math.abs(b))[0]
    settle(now.turn + by, zoom)
  }

  /** Open the door, then step out. */
  const leave = () => {
    if (busy.current) return
    sfx('door')
    const out = () => { set((r) => void (r.doorOpen = false)); session.set((s) => void (s.view = 'outside')) }
    if (still()) return out()
    busy.current = true
    setLabel(null)
    set((r) => void (r.doorOpen = true))
    setTimeout(out, 520)
  }

  /** A line of text above a piece of furniture. */
  const say = (id: string, z: number, text: string) => {
    const i = itemById(id)!
    const p = spot(room, id, i.w / 2, i.d / 2)
    const [x, y] = project(p.x, p.y, z, room.turn)
    const { rx, ry, css } = geo.current
    setSaid({ text, x: Math.max(110, Math.min(innerWidth - 110, (x + rx) * css)), y: Math.max(60, (y + ry) * css) })
  }
  const burst = (id: string, n: number, dx: number, dy: number, z: number, shape: string[], color: number, sound: Sfx, fall = false) => {
    sfx(sound)
    for (let i = 0; i < n; i++) painter.current!.emit(id, dx + (i % 3) * 2, dy, z + i * 4, shape, color, room, fall)
  }
  const choosePhoto = async () => {
    try {
      const [file] = await pickFiles('image/*')
      if (!file) return
      const [id] = await importFiles([file])
      set((r) => void (r.photo = id))
    } catch { notify("Couldn't use that picture", 'Browser storage may be full.') }
  }

  const act = (a: Action) => {
    if (a.startsWith('lamp:')) {
      const id = a.slice(5)
      sfx('switch')
      return set((r) => void (r.lamps[id] = r.lamps[id] === false))
    }
    switch (a) {
      case 'computer': return enter('computer', 'desk')
      case 'vanta': return enter('vanta', 'tv')
      case 'go': return enter('go', 'table')
      case 'radio': return toggle()
      case 'cat': {
        burst('cat', 3, 12, 10, 16, HEART, 0xff8fa8, 'purr')
        // Every third stroke it wanders off to another favorite spot.
        if (++pets.current % 3) return say('cat', 30, ['Mrrp.', 'Purrrr.'][pets.current % 3 - 1])
        return set((r) => void (r.catSpot = nextOf(catSpots(r), r.catSpot)))
      }
      case 'guitar': return burst('guitar', 1, 10, 6, 40, NOTE, 0xf2b56b, 'strum')
      case 'plant': {
        burst('plant', 6, 6, 9, 40, DROP, 0x8fc4f0, 'water', true)
        const { growth, at } = room.plant
        const grows = growth < 5 && (growth < 3 || Date.now() - at > 600_000)
        say('plant', 52, isDry(room) ? 'Phew, it was thirsty.' : growth === 4 && grows ? 'It flowered!' : grows ? 'It grew a little.' : growth === 5 ? 'Looking lovely.' : 'Well watered. Come back later.')
        return set((r) => { r.plant = { growth: growth + (grows ? 1 : 0), at: grows || isDry(r) ? Date.now() : at } })
      }
      case 'books': { sfx('page'); const last = localBook; localBook = nextOf(BOOKS.map((b) => b.id), last); return set((r) => void (r.book = localBook)) }
      case 'chair': {
        sfx('turn')
        return set((r) => { const i = itemById('chair')!; const p = placeOf(r, i); r.place.chair = clampPlace(i, p.x, p.y, (p.rot + 1) % 4) })
      }
      case 'cushion': say('beanbag', 26, 'Fluffed.'); return burst('beanbag', 5, 18, 20, 12, PUFF, 0xf0e4f8, 'soft')
      case 'rug': sfx('soft'); return set((r) => void (r.rug = nextOf(Object.keys(PALETTES.rug), r.rug)))
      case 'fish': painter.current!.fedAt = performance.now() / 1000; say('fishtank', 50, 'Blub blub.'); return burst('fishtank', 4, 14, 8, 44, CRUMB, 0xffe6aa, 'water', true)
      case 'teddy': say('teddy', 32, 'Squish.'); return burst('teddy', 3, 7, 7, 20, HEART, 0xff8fa8, 'soft')
      case 'cactus': say('cactus', 42, 'Ouch!'); return sfx('ouch')
      case 'fridge': sfx('door', 1.6); return say('fridge', 48, SNACKS[Math.floor(Math.random() * SNACKS.length)])
      case 'bowl': {
        burst('bowl', 4, 4, 5, 14, CRUMB, 0xc98a5a, 'soft', true)
        return set((r) => { r.fedAt = Date.now(); if (!r.hidden.includes('cat')) r.catSpot = 4 })
      }
      case 'door': return leave()
      case 'clock': sfx('chime'); return setSaid({ text: `It's ${clockText(new Date())}.`, x: innerWidth / 2, y: innerHeight * 0.25 })
      case 'records': sfx('page'); skip(1); return say('crate', 24, `♪ ${session.get().track?.title ?? 'Something new'}`)
      case 'backpack': sfx('soft'); return say('backpack', 26, POCKETS[Math.floor(Math.random() * POCKETS.length)])
      case 'slippers': sfx('soft'); return say('slippers', 12, 'Warm toes.')
      case 'telescope': sfx('switch'); return say('telescope', 44, SKIES[Math.floor(Math.random() * SKIES.length)])
      case 'yarn': {
        const at = catSpots(room).at(-1)!
        say('yarn', 16, room.hidden.includes('cat') ? 'It rolls away.' : room.catSpot === at ? 'Bat, bat, bat.' : 'The cat is on its way.')
        sfx('purr')
        return set((r) => void (r.catSpot = at))
      }
      case 'photo': return void choosePhoto()
      case 'poster': sfx('page'); return set((r) => void (r.poster = (r.poster + 1) % POSTERS.length))
      case 'curtains': sfx('switch'); return set((r) => void (r.curtainsClosed = !r.curtainsClosed))
      case 'sleep':
        burst('bed', 3, 14, 24, 34, ZED, 0xe6dcf6, 'switch')
        return set((r) => void (r.time = daylight(roomHour(r.time)) > 0.3 ? 'night' : 'day'))
    }
  }

  const hintFor = (it: Thing) =>
    it.action === 'curtains' ? (room.curtainsClosed ? 'Open the curtains' : 'Close the curtains')
    : it.action === 'door' ? 'Go outside'
    : it.id === 'stove' ? (room.lamps.stove === false ? 'Light the stove' : 'Put out the fire')
    : it.action?.startsWith('lamp:') ? `Turn ${room.lamps[it.id] === false ? 'on' : 'off'} the ${it.label.toLowerCase()}`
    : it.hint ?? it.label

  // ---- Pointer: click things, swipe to turn the room, drag furniture while decorating
  const dragTo = (e: { clientX: number; clientY: number }) => {
    const { id, dx, dy } = press.current!
    const i = itemById(id!)!
    const [px, py] = toCanvas(e)
    const [x, y] = floorAt(px, py, room.turn)
    const place = clampPlace(i, x - dx, y - dy, placeOf(room, i).rot)
    return { i, place, bad: overlaps(room, i, place) }
  }
  const turnWidth = () => RW * geo.current.css * 0.55
  const down = (e: React.PointerEvent) => {
    if (busy.current) return
    press.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false, lastX: e.clientX, at: e.timeStamp, speed: 0 }
    // Catch the room while it is still turning.
    if (heading.current !== null) {
      cancelAnimationFrame(glide.current)
      press.current.grabbed = painter.current!.angle ?? heading.current
    }
    if (!decorating || press.current.grabbed !== undefined) return
    const f = find(e, 3, true)
    let i = f && itemById(f.it.id)
    if (i?.on) i = itemById(i.on)
    session.set((s) => void (s.picked = i && i.w ? i.id : null))
    if (!i || !i.w) return
    const [px, py] = toCanvas(e)
    const [x, y] = floorAt(px, py, room.turn)
    const p = placeOf(room, i)
    Object.assign(press.current, { id: i.id, dx: x - p.x, dy: y - p.y })
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: React.PointerEvent) => {
    const p = press.current
    // A finger or a hurried click wobbles; only a real pull counts as a drag.
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > (e.pointerType === 'mouse' ? 10 : 16)) p.moved = true
    if (p?.id && p.moved) {
      const { i, place, bad } = dragTo(e)
      painter.current!.ghost = { id: i.id, place, bad }
    }
    if (p && !p.id && p.moved && !still()) {
      // The room follows the finger: about half its width is a quarter turn.
      if (p.from === undefined) {
        p.from = p.grabbed ?? room.turn
        p.x = e.clientX
        painter.current!.hover = null
        setLabel(null)
        setSaid(null)
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      painter.current!.angle = p.from + (e.clientX - p.x) / turnWidth()
      const dt = e.timeStamp - p.at
      if (dt > 0) p.speed = p.speed * 0.6 + ((e.clientX - p.lastX) / dt) * 0.4
      p.lastX = e.clientX
      p.at = e.timeStamp
    }
    if (p || e.pointerType !== 'mouse') return
    const f = find(e, 0, decorating)
    painter.current!.hover = f?.id ?? null
    ;(e.currentTarget as HTMLElement).style.cursor = f ? (decorating ? 'grab' : 'pointer') : 'default'
    setLabel(f && !decorating ? { text: hintFor(f.it), x: e.clientX, y: e.clientY } : null)
  }
  const up = (e: React.PointerEvent) => {
    const p = press.current
    if (!p) return
    const dx = e.clientX - p.x
    if (p.id && p.moved) {
      const { i, place, bad } = dragTo(e)
      if (bad) { sfx('hurt'); painter.current!.ghost = { id: i.id, place: placeOf(room, i), bad: false } }
      else { sfx('soft'); set((r) => { r.place[i.id] = place; if (i.id === 'cat') r.catSpot = 0 }) }
    } else if (p.from !== undefined) {
      const { angle } = painter.current!
      // A flick carries on round, but by no more than one more side.
      const flick = e.timeStamp - p.at < 80 ? Math.max(-0.7, Math.min(0.7, (p.speed * 260) / turnWidth())) : 0
      settle(Math.round((angle ?? p.from) + flick))
    } else if (p.grabbed !== undefined) {
      // Tapped as it was stopping: finish now, so the tap lands. Too far off, and it just carries on.
      if (Math.abs(p.grabbed - heading.current!) < 0.12) land.current()
      else { p.moved = true; settle(heading.current!) }
    } else if (!p.id && Math.abs(dx) > 60) rotate(dx > 0 ? 1 : -1)
  }

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return
      const piece = decorating && picked ? itemById(picked) : undefined
      if (e.key === 'r' && piece && !piece.hung) turnPiece(piece)
      if (e.key === 'q' || e.key === 'e') rotate(e.key === 'q' ? -1 : 1)
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }) // no list: rotate is remade each render

  const chosen = decorating && picked && !room.hidden.includes(picked) ? itemById(picked) : undefined
  const lampsOn = Object.values(room.lamps).some(Boolean)
  const allOff = !lampsOn && !room.ledOn
  return (
    <main className="room">
      <div ref={wrap} className="room-stage">
        <canvas ref={ref} aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up}
          onPointerCancel={() => { const p = press.current; press.current = null; if (p?.from !== undefined || p?.grabbed !== undefined) settle(Math.round(painter.current!.angle ?? room.turn)) }}
          onPointerLeave={() => { painter.current!.hover = null; setLabel(null) }}
          onClick={(e) => {
            const p = press.current
            press.current = null
            if (decorating || !p || p.moved) return
            const f = find(e, 5)
            if (f) act(f.it.action!)
          }} />
      </div>
      {label && <div className="room-label" style={{ left: Math.min(label.x, innerWidth - 220), top: label.y }}>{label.text}</div>}
      {said && <div className="room-said" role="status" style={{ left: said.x, top: said.y }}>{said.text}</div>}
      <h1 className="wordmark">AFTERHOURS</h1>
      <div className="turn" role="group" aria-label="Turn the room">
        <button aria-label="Turn left" title="Turn left (Q)" onClick={() => rotate(-1)}>↶</button>
        <button aria-label="Turn right" title="Turn right (E)" onClick={() => rotate(1)}>↷</button>
      </div>
      {!room.welcomed && !decorating && !room.book && (
        <div className="welcome" role="status">
          <p>This is your room, and nearly everything in it does something. Drag to spin it round.</p>
          <button onClick={() => set((r) => void (r.welcomed = true))}>Got it</button>
        </div>
      )}
      {room.book && !decorating && <Book key={room.book} id={room.book} close={() => { sfx('page'); set((r) => void (r.book = null)) }} />}
      {!decorating && (
        <nav className="hud" aria-label="Room">
          <div className="hud-group">
            <button onClick={() => act('computer')}>Computer</button>
            <button onClick={() => act('vanta')}>TV</button>
            <button onClick={() => act('go')}>Pixel Go</button>
            <button onClick={() => act('door')}>Go outside</button>
            <select aria-label="Things to do" value="" onChange={(e) => act(e.target.value as Action)}>
              <option value="" disabled>Things to do</option>
              {thingsToDo(room).map((t) => <option key={t.id} value={t.action}>{hintFor(t)}</option>)}
            </select>
          </div>
          <div className="hud-group">
            <button aria-pressed={!allOff} onClick={() => { sfx('switch'); set((r) => { if (!allOff) r.ledOn = false; for (const k of Object.keys(r.lamps)) r.lamps[k] = allOff }) }}>Lights</button>
            <button aria-pressed={room.rain} onClick={() => set((r) => { r.rain = !r.rain; r.liveWeather = false })}>Rain</button>
            <select aria-label="Time of day" value={room.time} onChange={(e) => set((r) => void (r.time = e.target.value as TimeMode))}>
              {TIMES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
            <button aria-pressed={playing} onClick={toggle}>{playing ? 'Pause music' : 'Play music'}</button>
            {track?.kind === 'station' && <button onClick={() => skip(1)}>Next station</button>}
            <button onClick={() => { setLabel(null); setDecorating(true) }}>Decorate</button>
          </div>
        </nav>
      )}
      {chosen && (
        <div className="piece-bar" role="group" aria-label={chosen.label}>
          <strong>{chosen.label}</strong>
          {chosen.hung ? <span>Slides along the wall</span> : <button onClick={() => turnPiece(chosen)}>↻ Turn</button>}
          {chosen.optional && <button onClick={() => { sfx('soft'); set((r) => void r.hidden.push(chosen.id)) }}>Put away</button>}
        </div>
      )}
      {decorating && (
        <aside className="decorate" aria-label="Decorate" style={{ '--accent': '#f2b56b' } as CSSProperties}>
          <header><h2>Decorate</h2><button onClick={() => { setDecorating(false); session.set((s) => void (s.picked = null)) }}>Done</button></header>
          <RoomDesigner />
        </aside>
      )}
      {track && !isVisual(track) && playing && <p className="now-playing" role="status">♪ {track.title}</p>}
    </main>
  )
}
/** Which book comes off the shelf next, for this visit. */
let localBook = ''
