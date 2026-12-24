import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { sfx, type Sfx } from '../core/audio'
import { isVisual, skip, toggle, videoElement } from '../core/media'
import { notify, session, store, type State, type TimeMode } from '../core/store'
import { getBlob } from '../core/db'
import { importFiles, pickFiles } from '../core/files'
import { clockText, daylight, goldenHour, roomHour } from '../core/time'
import { cover } from '../games/covers'
import { RoomDesigner } from '../os/apps/Designer'
import { BOOKS } from './books'
import { floorAt, hex, project, Raster, RH, RW, rnd, shade } from './render'
import { buildRoom, catSpots, clampPlace, FISH, isDry, itemAt, itemById, MONITOR, overlaps, PALETTES, PHOTO, placeOf, POSTERS, roomLights, sizeOf, spot, SURF, thingsToDo, TV, type Action, type Place, type Thing } from './scene'
import { paintSky } from './sky'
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
function tank(u: number, v: number, t: number, fed: number): RGB {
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
function lava(u: number, v: number, t: number): RGB {
  let k = 0
  for (let i = 0; i < 3; i++) k += 2.4 / (1 + (u - 2.5 - Math.sin(t * 0.4 + i * 2)) ** 2 + (v - 8 - Math.sin(t * (0.22 + i * 0.07) + i * 2.1) * 7) ** 2)
  return k > 0.55 ? [255, 140, 120] : [150, 50, 140]
}

/** Everything drawn, kept outside React: it repaints 15 times a second. */
class RoomPainter {
  raster!: Raster
  ao!: Float32Array
  maps = new Map<string, Float32Array>()
  lit = new ImageData(RW, RH)
  frame = new ImageData(RW, RH)
  roomCanvas = canvas(RW, RH)
  sky?: HTMLCanvasElement
  skyKey = ''
  litKey = ''
  live: number[] = []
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

  rebuild(room: State['room']) {
    this.raster = buildRoom(room)
    this.ao = this.raster.occlusion()
    this.maps.clear()
    for (const l of roomLights(room)) this.maps.set(l.key, this.raster.lightMap(l.light))
    this.live = []
    this.raster.surf.forEach((s, i) => { if (s) this.live.push(i) })
    this.litKey = ''
    this.built = room
  }

  relight(room: State['room'], hour: number, tvOn: boolean, pcOn: boolean) {
    const day = daylight(hour)
    const gold = goldenHour(hour)
    const wet = room.rain ? 0.72 : 1
    const shut = room.curtainsClosed ? 0.45 : 1
    const d = day * wet * shut
    const ambient = [0.5 + d * 0.5 + gold * 0.12 * shut, 0.48 + d * 0.52, 0.64 + d * 0.36]
    // Lamps matter less once the sun is up.
    const dim = 1 - day * 0.55
    const lights = roomLights(room).flatMap((l) => {
      let rgb = l.rgb(room)
      let k = dim
      if (l.key === 'sun') {
        if (room.curtainsClosed) return []
        const s = day > 0.05 || gold > 0.1 ? (room.rain ? 0.22 : 0.95) * Math.max(day, gold) : room.rain ? 0.22 : 0.42
        rgb = day > 0.05 || gold > 0.1 ? [s, s * (0.86 - gold * 0.3), s * (0.66 - gold * 0.35)] : [s * 0.6, s * 0.75, s * 1.25]
        k = 1
      }
      if (l.key === 'monitor') k *= pcOn ? 1 : 0.3
      if (l.key === 'tv') k *= tvOn ? 1.25 : 0.55
      return rgb ? [{ map: this.maps.get(l.key)!, rgb: rgb.map((v) => v * k) }] : []
    })
    shade(this.raster, this.ao, ambient, lights, this.lit.data)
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
    if (track?.kind === 'embed' && track.provider === 'YouTube') {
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
    // Rebuilding casts new shadows; relighting only re-weighs them.
    if (!this.raster || this.built !== room) {
      const b = this.built
      const lightOnly = b && (Object.keys(room) as (keyof State['room'])[]).every((k) => ['time', 'rain', 'ambience', 'welcomed', 'liveWeather', 'photo'].includes(k) || room[k] === b[k])
      if (lightOnly) { this.built = room; this.litKey = ''; this.skyKey = '' } else this.rebuild(room)
    }
    const tvOn = this.paintTv(t)
    const litKey = `${step},${tvOn},${s.os.poweredOn}`
    if (litKey !== this.litKey) {
      this.relight(room, hour, tvOn, s.os.poweredOn)
      this.litKey = litKey
    }
    const skyKey = `${step},${room.rain},${vw},${vh}`
    if (skyKey !== this.skyKey) {
      this.skyKey = skyKey
      this.sky = canvas(vw, vh)
      const img = new ImageData(vw, vh)
      paintSky(img, hour, room.rain, 0, Math.min(70, vh * 0.2))
      this.sky.getContext('2d')!.putImageData(img, 0, 0)
      this.windows.forEach((w, i) => {
        const wi = new ImageData(w.width, w.height)
        paintSky(wi, hour, room.rain, i + 1, 30)
        w.getContext('2d')!.putImageData(wi, 0, 0)
      })
    }
    g.drawImage(this.sky!, 0, 0)
    const drop = daylight(hour) > 0.5 ? 'rgba(232,240,255,.5)' : 'rgba(143,168,224,.38)'
    if (room.rain) {
      g.fillStyle = drop
      for (let i = 0; i < (vw * vh) / 900; i++) {
        const speed = 150 + (i % 5) * 26
        const y = (rnd(i, 1) * 999 + t * speed) % (vh + 10)
        g.fillRect((((rnd(i, 2) * vw - y * 0.18) % vw) + vw) % vw | 0, (y - 8) | 0, 1, 3 + (i % 3))
      }
    }

    // Live surfaces
    this.paintMonitor(s, t)
    const out = this.frame.data
    out.set(this.lit.data)
    const mon = this.monitor.getContext('2d')!.getImageData(0, 0, MONITOR.w, MONITOR.h).data
    const tv = this.tv.getContext('2d')!.getImageData(0, 0, TV.w, TV.h).data
    this.paintPhoto(room.photo)
    const photo = this.photo.getContext('2d')!.getImageData(0, 0, PHOTO.w, PHOTO.h).data
    const now = new Date()
    const views = this.windows.map((w) => w.getContext('2d')!.getImageData(0, 0, w.width, w.height))
    const r = this.raster
    for (const i of this.live) {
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
    if (this.hover) {
      const id = r.id
      const same = (i: number) => id[i] === this.hover || (id[i] >= 200 && this.hover! >= 200)
      for (let i = RW; i < id.length - RW; i++)
        if (!same(i) && (same(i - 1) || same(i + 1) || same(i - RW) || same(i + RW))) out.set([255, 240, 196, 255], i * 4)
    }
    const rc = this.roomCanvas.getContext('2d')!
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

const SNACKS = ['Cold noodles. Perfect.', 'Half a lemon and a mystery jar.', 'Strawberry milk!', 'Leftover pizza. Two slices.', 'Just the light. And a carrot.', 'Somebody saved you a dumpling.']
const nextOf = <T,>(list: T[], now: T) => list[(list.indexOf(now) + 1) % list.length]

function Book({ id, close }: { id: string; close: () => void }) {
  const [page, setPage] = useState(0)
  const book = BOOKS.find((b) => b.id === id) ?? BOOKS[0]
  const turn = (by: number) => { sfx('page'); setPage(page + by) }
  return (
    <div className="book" role="dialog" aria-label={book.title} style={{ '--cover': book.color } as CSSProperties} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <h2>{book.title}</h2>
      <p>{book.pages[page]}</p>
      <footer>
        <button disabled={!page} onClick={() => turn(-1)}>Back a page</button>
        <span>{page + 1} of {book.pages.length}</span>
        {page < book.pages.length - 1 ? <button autoFocus onClick={() => turn(1)}>Next page</button> : <button autoFocus onClick={close}>Put it back</button>}
      </footer>
      {page < book.pages.length - 1 && <button className="book-close" onClick={close}>Put it back</button>}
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
  const press = useRef<{ x: number; y: number; id?: string; dx: number; dy: number; moved: boolean } | null>(null)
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
      if (now - last < (slow ? 1000 : 62)) return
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

  const rotate = (by: number) => {
    if (busy.current) return
    sfx('turn')
    setLabel(null)
    setSaid(null)
    const flip = () => set((r) => void (r.turn = (r.turn + by + 4) % 4))
    if (still()) return flip()
    busy.current = true
    const w = wrap.current!
    w.style.transformOrigin = '50% 50%'
    const out = w.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${by * -5}%) scaleX(.86)`, opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' })
    out.onfinish = () => {
      flip()
      // Give the new angle two frames to be drawn before showing it.
      setTimeout(() => {
        out.cancel()
        w.animate([{ transform: `translateX(${by * 5}%) scaleX(.86)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'ease-out' })
        busy.current = false
      }, 130)
    }
  }

  const enter = (view: 'computer' | 'vanta' | 'go', id: string) => {
    if (busy.current) return
    const go = () => session.set((s) => void (s.view = view))
    if (still()) return go()
    busy.current = true
    setLabel(null)
    const now = store.get().room
    const rot = placeOf(now, itemById(id)!).rot
    // Screens only show on two of the four sides; walk round to one of them first.
    const front = view === 'computer' ? [0, 1] : view === 'vanta' ? [0, 3] : [0, 1, 2, 3]
    const away = !front.includes((rot + now.turn) % 4)
    if (away) set((r) => void (r.turn = (front[0] - rot + 4) % 4))
    setTimeout(() => {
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
      w.animate(steps.map((k) => ({ transform: to(k, s ** k), opacity: 1 })), { duration: 1050, fill: 'forwards' }).onfinish = go
    }, away ? 450 : 0)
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
      case 'door': sfx('door'); return set((r) => void (r.doorOpen = !r.doorOpen))
      case 'clock': sfx('chime'); return setSaid({ text: `It's ${clockText(new Date())}.`, x: innerWidth / 2, y: innerHeight * 0.25 })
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
    : it.action === 'door' ? (room.doorOpen ? 'Close the door' : 'Open the door')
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
  const down = (e: React.PointerEvent) => {
    press.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false }
    if (!decorating) return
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
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) p.moved = true
    if (p?.id && p.moved) {
      const { i, place, bad } = dragTo(e)
      painter.current!.ghost = { id: i.id, place, bad }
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
    } else if (!p.id && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - p.y) * 1.5) rotate(dx < 0 ? 1 : -1)
  }

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'q' || e.key === 'e') rotate(e.key === 'q' ? -1 : 1)
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }) // no list: rotate is remade each render

  const lampsOn = Object.values(room.lamps).some(Boolean)
  const allOff = !lampsOn && !room.ledOn
  return (
    <main className="room">
      <div ref={wrap} className="room-stage">
        <canvas ref={ref} aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up}
          onPointerCancel={() => { press.current = null }}
          onPointerLeave={() => { painter.current!.hover = null; setLabel(null) }}
          onClick={(e) => {
            const p = press.current
            press.current = null
            if (decorating || p?.moved) return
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
          <p>This is your room, and nearly everything in it does something. Swipe or use the arrows at the side to look around.</p>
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
