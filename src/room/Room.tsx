import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { sfx } from '../core/audio'
import { isVisual, toggle, videoElement } from '../core/media'
import { session, store, type State, type TimeMode } from '../core/store'
import { daylight, goldenHour, roomHour } from '../core/time'
import { cover } from '../games/covers'
import { RoomDesigner } from '../os/apps/Designer'
import { hex, project, Raster, RH, RW, rnd, shade } from './render'
import { buildRoom, itemAt, itemById, MONITOR, placeOf, roomLights, SURF, TV, type Action, type Item } from './scene'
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
const ZED = ['xxxx', '..x.', '.x..', 'xxxx']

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
      const lightOnly = b && (Object.keys(room) as (keyof State['room'])[]).every((k) => ['time', 'rain', 'ambience', 'welcomed'].includes(k) || room[k] === b[k])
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
    this.particles(rc, room, t)
    g.drawImage(this.roomCanvas, rx, ry)
  }

  particles(g: CanvasRenderingContext2D, room: State['room'], t: number) {
    const at = (id: string, dx: number, dy: number, z: number) => { const p = placeOf(room, itemById(id)!); return project(p.x + dx, p.y + dy, z) }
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

  emit(id: string, dx: number, dy: number, z: number, shape: string[], color: number, room: State['room']) {
    const p = placeOf(room, itemById(id)!)
    const [x, y] = project(p.x + dx, p.y + dy, z)
    this.bits.push({ x: x - 2 + Math.random() * 8 - 4, y: y - 6, vx: Math.random() * 0.4 - 0.2, vy: -0.6, life: 1.8, color, shape })
  }
}

const TIMES: [TimeMode, string][] = [['live', 'Real time'], ['cycle', 'Fast days'], ['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']]

export function Room() {
  const wrap = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  const painter = useRef<RoomPainter>(null)
  painter.current ??= new RoomPainter()
  const geo = useRef({ rx: 0, ry: 0, css: 1 })
  const [label, setLabel] = useState<{ text: string; x: number; y: number } | null>(null)
  const [decorating, setDecorating] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const room = store.use((s) => s.room)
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

  const find = (e: React.PointerEvent | React.MouseEvent, reach: number) => {
    const { rx, ry, css } = geo.current
    const r = painter.current!.raster
    if (!r) return null
    const [x, y] = [Math.floor(e.clientX / css) - rx, Math.floor(e.clientY / css) - ry]
    // Fingers are blunt: look around the point for something that does something.
    for (let d = 0; d <= reach; d++) for (const [dx, dy] of d ? [[d, 0], [-d, 0], [0, d], [0, -d]] : [[0, 0]]) {
      const [px, py] = [x + dx, y + dy]
      if (px < 0 || py < 0 || px >= RW || py >= RH) continue
      const it = itemAt(r, px, py)
      if (it === 'curtains' || it?.action) return { it, id: r.id[py * RW + px] }
    }
    return null
  }

  const enter = (view: 'computer' | 'vanta' | 'go', item: string) => {
    if (leaving) return
    const go = () => session.set((s) => void (s.view = view))
    if (still()) return go()
    const p = placeOf(store.get().room, itemById(item)!)
    const [x, y] = view === 'computer' ? project(p.x + 46, p.y + 12, 54) : view === 'vanta' ? project(p.x + 10, p.y + 33, 40) : project(p.x + 17, p.y + 14, 16)
    const { rx, ry, css } = geo.current
    setLeaving(true)
    setLabel(null)
    wrap.current!.style.transformOrigin = `${(x + rx) * css}px ${(y + ry) * css}px`
    wrap.current!.animate(
      [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: `translate(${innerWidth / 2 - (x + rx) * css}px, ${innerHeight / 2 - (y + ry) * css}px) scale(8)`, opacity: 0 }],
      { duration: 750, easing: 'cubic-bezier(.6,0,.8,.4)' },
    ).onfinish = go
  }

  const act = (a: Action) => {
    if (a === 'computer') return enter('computer', 'desk')
    if (a === 'vanta') return enter('vanta', 'tv')
    if (a === 'go') return enter('go', 'table')
    const p = painter.current!
    if (a === 'radio') return toggle()
    if (a === 'cat') { sfx('purr'); for (let i = 0; i < 3; i++) p.emit('cat', 12, 10, 16 + i * 4, HEART, 0xff8fa8, room); return }
    if (a === 'guitar') { sfx('strum', [1, 1.122, 1.335, 0.891][Math.floor(Math.random() * 4)]); return p.emit('guitar', 10, 6, 40, NOTE, 0xf2b56b, room) }
    sfx('switch')
    if (a === 'sleep') for (let i = 0; i < 3; i++) p.emit('bed', 14 + i * 4, 24, 34 + i * 5, ZED, 0xe6dcf6, room)
    store.set((s) => {
      if (a === 'curtains') s.room.curtainsClosed = !s.room.curtainsClosed
      else if (a === 'sleep') s.room.time = daylight(roomHour(s.room.time)) > 0.3 ? 'night' : 'day'
      else { const id = a.slice(5); s.room.lamps[id] = !s.room.lamps[id] }
    })
  }

  const hintFor = (it: Item | 'curtains') =>
    it === 'curtains' ? (room.curtainsClosed ? 'Open the curtains' : 'Close the curtains')
    : it.action?.startsWith('lamp:') ? `Turn ${room.lamps[it.id] ? 'off' : 'on'} the ${it.label.toLowerCase()}`
    : it.hint ?? it.label

  const set = (f: (r: State['room']) => void) => store.set((s) => f(s.room))
  const allOff = !Object.values(room.lamps).some(Boolean) && !room.ledOn

  return (
    <main className="room">
      <div ref={wrap} className="room-stage">
        <canvas ref={ref} aria-hidden="true"
          onPointerMove={(e) => {
            if (e.pointerType !== 'mouse') return
            const f = find(e, 0)
            painter.current!.hover = f?.id ?? null
            e.currentTarget.style.cursor = f ? 'pointer' : 'default'
            setLabel(f ? { text: hintFor(f.it), x: e.clientX, y: e.clientY } : null)
          }}
          onPointerLeave={() => { painter.current!.hover = null; setLabel(null) }}
          onClick={(e) => { const f = find(e, 5); if (f) act(f.it === 'curtains' ? 'curtains' : f.it.action!) }} />
      </div>
      {label && <div className="room-label" style={{ left: Math.min(label.x, innerWidth - 220), top: label.y }}>{label.text}</div>}
      <h1 className="wordmark">AFTERHOURS</h1>
      {!room.welcomed && !decorating && (
        <div className="welcome" role="status">
          <p>This is your room. Try the computer, the TV or the handheld on the table. Lamps, curtains and the cat work too.</p>
          <button onClick={() => set((r) => void (r.welcomed = true))}>Got it</button>
        </div>
      )}
      {!decorating && (
        <nav className="hud" aria-label="Room">
          <div className="hud-group">
            <button onClick={() => act('computer')}>Computer</button>
            <button onClick={() => act('vanta')}>TV</button>
            <button onClick={() => act('go')}>Pixel Go</button>
          </div>
          <div className="hud-group">
            <button aria-pressed={!allOff} onClick={() => { sfx('switch'); set((r) => { if (!allOff) r.ledOn = false; for (const k of Object.keys(r.lamps)) r.lamps[k] = allOff }) }}>Lights</button>
            <button aria-pressed={room.rain} onClick={() => set((r) => void (r.rain = !r.rain))}>Rain</button>
            <button aria-pressed={room.ambience.rain > 0} onClick={() => set((r) => void (r.ambience.rain = r.ambience.rain ? 0 : 0.5))}>Rain sound</button>
            <select aria-label="Time of day" value={room.time} onChange={(e) => set((r) => void (r.time = e.target.value as TimeMode))}>
              {TIMES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
            <button aria-pressed={playing} onClick={toggle}>{track ? (playing ? 'Pause music' : 'Play music') : 'Play music'}</button>
            <button onClick={() => setDecorating(true)}>Decorate</button>
          </div>
        </nav>
      )}
      {decorating && (
        <aside className="decorate" aria-label="Decorate" style={{ '--accent': '#f2b56b' } as CSSProperties}>
          <header><h2>Decorate</h2><button onClick={() => setDecorating(false)}>Done</button></header>
          <RoomDesigner />
        </aside>
      )}
      {track && !isVisual(track) && playing && <p className="now-playing" role="status">♪ {track.title}</p>}
    </main>
  )
}

