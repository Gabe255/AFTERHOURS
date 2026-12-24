import { useEffect, useRef, useState } from 'react'
import { sfx } from '../core/audio'
import { store } from '../core/store'
import { daylight, goldenHour, roomHour } from '../core/time'
import { outline, SURF } from '../room/scene'
import { fire, lava, tank } from '../room/Room'
import { Raster, RH, RW, rnd, shade } from '../room/render'
import { crossing, paintOrb, paintSky } from '../room/sky'
import { sort, spin } from '../room/spin'
import { PANE, SCREEN, type Scene, type Thing } from './kit'
import { FOLK, townLife } from './movers'

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const canvas = (w: number, h: number) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); c.getContext('2d', { willReadFrequently: true }); return c }

interface Side { raster: Raster; ao: Float32Array; maps: Float32Array[]; live: number[]; lit?: { key: string; img: ImageData; light: number[] } }
function* build(scene: Scene, turn: number): Generator<void, Side> {
  const raster = new Raster(turn)
  scene.build(raster)
  outline(raster)
  yield
  const ao = raster.occlusion()
  const maps: Float32Array[] = []
  for (const g of scene.glows) { yield; maps.push(raster.lightMap(g.light)) }
  const live: number[] = []
  raster.surf.forEach((s, i) => { if (s) live.push(i) })
  yield
  sort(raster)
  return { raster, ao, maps, live }
}
/** Places stay built once seen, so going back is instant. */
const built = new Map<Scene, { sides: (Side | undefined)[]; jobs: (ReturnType<typeof build> | undefined)[]; turn: number }>()
const of = (scene: Scene) => { let b = built.get(scene); if (!b) built.set(scene, (b = { sides: [], jobs: [], turn: 0 })); return b }

class Painter {
  angle: number | null = null
  shots = new Map<number, Uint8ClampedArray>()
  frame = new ImageData(RW, RH)
  sheet = canvas(RW, RH)
  over = new Uint8Array(RW * RH)
  hush = { who: -1, at: 0 }
  hover = 0
  sky?: HTMLCanvasElement
  open: number[] = []
  skyKey = ''
  screens = new Map<number, HTMLCanvasElement>()
  constructor(readonly scene: Scene) {}

  side(turn: number, budget = Infinity) {
    const b = of(this.scene)
    const end = performance.now() + budget
    while (!b.sides[turn]) {
      const step = (b.jobs[turn] ??= build(this.scene, turn)).next()
      if (step.done) { b.sides[turn] = step.value; b.jobs[turn] = undefined }
      if (performance.now() > end) break
    }
    return b.sides[turn]
  }

  lit(s: Side, hour: number, rain: boolean) {
    const key = this.scene.ambient === 'sky' ? `${Math.round(hour * 6)},${rain}` : ''
    if (s.lit?.key === key) return s.lit
    const [day, gold, wet] = [daylight(hour), goldenHour(hour), rain ? 0.8 : 1]
    const light = this.scene.ambient === 'sky' ? [0.44 + day * 0.4 * wet + gold * 0.16, 0.44 + day * 0.4 * wet + gold * 0.02, 0.68 + day * 0.22 * wet - gold * 0.08] : this.scene.ambient
    const img = new ImageData(RW, RH)
    shade(s.raster, s.ao, light, this.scene.glows.map((g, i) => {
      const k = g.light.kind === 'sun' ? Math.max(day, gold * 0.8) * (rain ? 0.2 : 1) : g.night ? 1 - day * 0.95 : 1
      return { map: s.maps[i], rgb: g.rgb.map((c, n) => c * k * (g.light.kind === 'sun' ? [1 + gold * 0.3, 1 - gold * 0.15, 1 - gold * 0.45][n] : 1)) }
    }), img.data)
    return (s.lit = { key, img, light })
  }

  picture(s: Side, hour: number, rain: boolean, t: number) {
    const { img, light } = this.lit(s, hour, rain)
    const out = this.frame.data
    out.set(img.data)
    const dark = daylight(hour) < 0.5
    const r = s.raster
    const data = new Map<number, { d: Uint8ClampedArray; w: number }>()
    for (const [n, scr] of Object.entries(this.scene.screens ?? {})) {
      let c = this.screens.get(+n)
      if (!c) this.screens.set(+n, (c = canvas(scr.w, scr.h)))
      const g = c.getContext('2d')!
      scr.paint(g, t + +n * 3)
      data.set(+n, { d: g.getImageData(0, 0, scr.w, scr.h).data, w: scr.w })
    }
    for (const i of s.live) {
      const [u, v, surf] = [r.uv[i * 2], r.uv[i * 2 + 1], r.surf[i]]
      let c: number[]
      if (surf >= SCREEN) {
        const from = data.get(surf)!
        const k = (v * from.w + u) * 4
        c = [from.d[k], from.d[k + 1], from.d[k + 2]]
      } else if (surf >= PANE) {
        const sheen = u === v || u === v + 1 ? 24 : 0
        c = dark && surf !== PANE + 2 ? (surf === PANE + 1 ? [255, 214 - v * 4, 140 - v * 4] : [255, 208 - v * 3, 132]) : dark ? [58 + sheen, 62 + sheen, 104 + sheen] : [128 + sheen * 2, 172 + sheen, 196 + sheen]
        if (!dark) c = c.map((x, n) => x * Math.min(1, light[n] + 0.12))
      } else c = surf === SURF.fire ? fire(u, v, t) : surf === SURF.fish ? tank(u, v, t, 99) : surf === SURF.lava ? lava(u, v, t) : [60, 60, 90]
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]
    }
  }

  draw(g: CanvasRenderingContext2D, rx: number, ry: number, t: number) {
    const { width: vw, height: vh } = g.canvas
    const { time, rain } = store.get().room
    const hour = roomHour(time)
    const outside = this.scene.ambient === 'sky'
    const key = `${Math.round(hour * 12)},${rain},${vw},${vh}`
    if (key !== this.skyKey) {
      this.skyKey = key
      this.sky = canvas(vw, vh)
      const img = new ImageData(vw, vh)
      this.open = paintSky(img, hour, rain, 0, Math.min(70, vh * 0.2))
      this.sky.getContext('2d')!.putImageData(img, 0, 0)
    }
    g.drawImage(this.sky!, 0, 0)
    paintOrb(g, this.open, hour, rain, still() ? 0.72 : crossing(time, hour), Math.min(vw, vh) * 0.05)
    const pour = (n: number, soft: number) => {
      g.fillStyle = daylight(hour) > 0.5 ? `rgba(232,240,255,${soft})` : `rgba(160,184,236,${soft * 0.8})`
      for (let i = 0; i < n; i++) {
        const y = (rnd(i, 1) * 999 + t * (150 + (i % 5) * 26)) % (vh + 10)
        g.fillRect((((rnd(i, 2) * vw - y * 0.18) % vw) + vw) % vw | 0, (y - 8) | 0, 1, 3 + (i % 3))
      }
    }
    if (rain) pour((vw * vh) / 900, 0.45)
    const b = of(this.scene)
    const sc = this.sheet.getContext('2d')!
    if (this.angle !== null) {
      const near = Math.round(this.angle)
      const far = this.angle > near ? near + 1 : near - 1
      const shots: { raster: Raster; pixels: Uint8ClampedArray }[] = []
      for (const [k, n] of [near, far, near + 2, near * 2 - far].entries()) {
        const turn = ((n % 4) + 4) % 4
        const s = k > 1 ? b.sides[turn] : this.side(turn, this.shots.size ? 7 : k ? 7 : Infinity)
        if (!s) continue
        let had = this.shots.get(turn)
        if (!had) { this.picture(s, hour, rain, t); had = new Uint8ClampedArray(this.frame.data); this.shots.set(turn, had); if (k > 1) { shots.push({ raster: s.raster, pixels: had }); break } }
        shots.push({ raster: s.raster, pixels: had })
      }
      if (!shots.length) for (const [turn, pixels] of this.shots) shots.push({ raster: b.sides[turn]!.raster, pixels })
      spin(shots, this.angle, this.frame.data)
    } else {
      this.shots.clear()
      const s = this.side(b.turn)!
      this.picture(s, hour, rain, t)
      if (outside) townLife(this.frame.data, this.over, s.raster, t, s.lit!.light, daylight(hour) < 0.5, rain, this.hush)
      const { id } = s.raster
      if (this.hover && this.hover < FOLK || this.hover >= 200) for (let i = RW; i < id.length - RW; i++)
        if (id[i] !== this.hover && (id[i - 1] === this.hover || id[i + 1] === this.hover || id[i - RW] === this.hover || id[i + RW] === this.hover)) this.frame.data.set([255, 240, 196, 255], i * 4)
      // The other sides, a little at a time
      for (const n of [1, 3, 2]) { const turn = (b.turn + n) % 4; if (!b.sides[turn]) { this.side(turn, 6); break } if (b.sides[turn]!.lit === undefined) { this.lit(b.sides[turn]!, hour, rain); break } }
    }
    sc.putImageData(this.frame, 0, 0)
    g.drawImage(this.sheet, rx, ry)
    if (rain && outside) pour((vw * vh) / 1600, 0.5)
  }
}

/** A little world you can spin round and click on. */
export function Diorama({ scene, onPick, active, focus }: { scene: Scene; onPick: (act: string, at: { x: number; y: number }) => void; active: boolean; focus?: { act: string; n: number } }) {
  const wrap = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  const painter = useRef<Painter>(null)
  painter.current ??= new Painter(scene)
  const geo = useRef({ rx: 0, ry: 0, css: 1 })
  const [label, setLabel] = useState<{ text: string; x: number; y: number } | null>(null)
  const press = useRef<{ x: number; from: number | null; moved: boolean; last: number; at: number; speed: number; caught: boolean; sx: number; sy: number } | null>(null)
  const glide = useRef(0)
  const heading = useRef<number | null>(null)
  const leaving = useRef(false)

  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    const fit = () => {
      const dpr = devicePixelRatio || 1
      const k = Math.max(1, Math.floor(Math.min((innerWidth * dpr) / (RW - 8), ((innerHeight - 70) * dpr) / RH)))
      c.width = Math.ceil((innerWidth * dpr) / k)
      c.height = Math.ceil((innerHeight * dpr) / k)
      c.style.width = `${(c.width * k) / dpr}px`
      c.style.height = `${(c.height * k) / dpr}px`
      geo.current = { rx: (c.width - RW) >> 1, ry: Math.floor((c.height - RH) * 0.46), css: k / dpr }
      last = 0
    }
    let last = 0
    let raf = 0
    const slow = still()
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (now - last < (painter.current!.angle !== null ? 0 : slow ? 250 : 62)) return
      last = now
      painter.current!.draw(g, geo.current.rx, geo.current.ry, slow ? 3 : now / 1000)
    }
    fit()
    if (active) raf = requestAnimationFrame(loop)
    addEventListener('resize', fit)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', fit) }
  }, [active])
  useEffect(() => () => cancelAnimationFrame(glide.current), [])

  const settle = (target: number) => {
    const p = painter.current!
    cancelAnimationFrame(glide.current)
    const from = p.angle ?? of(scene).turn
    const done = () => { of(scene).turn = ((target % 4) + 4) % 4; p.angle = null; heading.current = null }
    if (still()) return done()
    heading.current = target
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
  const rotate = (by: number) => { if (leaving.current) return; sfx('turn'); setLabel(null); settle((heading.current ?? of(scene).turn) + by) }

  const things = new Map(scene.things.map((t) => [t.id, t]))
  const person: Thing = { id: FOLK, name: 'Passer-by', hint: 'Say hello', act: 'say:soft:folk' }
  const find = (e: { clientX: number; clientY: number }, reach: number) => {
    const s = of(scene).sides[of(scene).turn]
    if (!s || painter.current!.angle !== null) return null
    const { rx, ry, css } = geo.current
    const [x, y] = [Math.floor(e.clientX / css) - rx, Math.floor(e.clientY / css) - ry]
    for (let d = 0; d <= reach; d++) for (const [dx, dy] of d ? [[d, 0], [-d, 0], [0, d], [0, -d]] : [[0, 0]]) {
      const i = (y + dy) * RW + x + dx
      if (x + dx < 0 || y + dy < 0 || x + dx >= RW || y + dy >= RH) continue
      const o = scene.ambient === 'sky' ? painter.current!.over[i] : 0
      const id = o || s.raster.id[i]
      const t = id >= FOLK && id < 150 ? person : things.get(id)
      if (t) return { t, id }
    }
    return null
  }
  /** Do what a thing does. Buildings zoom up first, and speech floats over whatever was clicked. */
  const pick = (t: Thing, id: number, tapped?: { x: number; y: number }) => {
    if (leaving.current) return
    const { rx, ry, css } = geo.current
    const s = of(scene).sides[of(scene).turn]
    let at = tapped
    if (s) {
      let [left, right, top, bottom] = [RW, 0, RH, 0]
      s.raster.id.forEach((n, i) => { if (n !== id) return; const [x, y] = [i % RW, (i / RW) | 0]; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y) })
      if (right) at = t.act.startsWith('to:') || t.act === 'home' ? { x: ((left + right) / 2 + rx) * css, y: (top * 0.35 + bottom * 0.65 + ry) * css } : { x: tapped?.x ?? ((left + right) / 2 + rx) * css, y: (top + ry) * css }
    }
    at ??= { x: innerWidth / 2, y: innerHeight / 3 }
    if (id >= FOLK && id < 150) painter.current!.hush = { who: id - FOLK, at: performance.now() / 1000 }
    if (!(t.act.startsWith('to:') || t.act === 'home') || still()) return onPick(t.act, at)
    leaving.current = true
    setLabel(null)
    const w = wrap.current!
    w.style.transformOrigin = `${at.x}px ${at.y}px`
    w.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${innerWidth / 2 - at.x}px, ${innerHeight / 2 - at.y}px) scale(5)`, opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }).onfinish = () => onPick(t.act, at)
  }
  useEffect(() => { const t = focus && scene.things.find((x) => x.act === focus.act); if (t) pick(t, t.id) }, [focus?.n]) // only when asked again

  useEffect(() => {
    if (!active) return
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'q' || e.key === 'ArrowLeft') rotate(-1)
      if (e.key === 'e' || e.key === 'ArrowRight') rotate(1)
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }) // no list: rotate is remade each render

  const width = () => RW * geo.current.css * 0.55
  const move = (e: React.PointerEvent) => {
    const p = press.current
    if (!p) {
      if (e.pointerType !== 'mouse') return
      const f = find(e, 0)
      painter.current!.hover = f?.id ?? 0
      ;(e.currentTarget as HTMLElement).style.cursor = f ? 'pointer' : 'default'
      return setLabel(f ? { text: f.t.hint, x: e.clientX, y: e.clientY } : null)
    }
    if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > (e.pointerType === 'mouse' ? 10 : 16)) p.moved = true
    if (!p.moved || still()) return
    if (p.from === null) { p.from = painter.current!.angle ?? of(scene).turn; p.x = e.clientX; setLabel(null); painter.current!.hover = 0; e.currentTarget.setPointerCapture(e.pointerId) }
    painter.current!.angle = p.from + (e.clientX - p.x) / width()
    const dt = e.timeStamp - p.at
    if (dt > 0) p.speed = p.speed * 0.6 + ((e.clientX - p.last) / dt) * 0.4
    p.last = e.clientX
    p.at = e.timeStamp
  }
  const up = (e: React.PointerEvent) => {
    const p = press.current
    press.current = null
    if (!p || leaving.current) return
    if (p.from !== null) return settle(Math.round((painter.current!.angle ?? p.from) + (e.timeStamp - p.at < 80 ? Math.max(-0.7, Math.min(0.7, (p.speed * 260) / width())) : 0)))
    if (p.caught) return settle(Math.round(painter.current!.angle ?? of(scene).turn))
    if (p.moved) { if (Math.abs(e.clientX - p.sx) > 60) rotate(e.clientX > p.sx ? 1 : -1); return }
    const f = find(e, 5)
    if (f) pick(f.t, f.id, { x: e.clientX, y: e.clientY })
  }
  return (
    <>
      <div ref={wrap} className="room-stage">
        <canvas ref={ref} aria-hidden="true" onPointerMove={move} onPointerUp={up}
          onPointerDown={(e) => { const caught = heading.current !== null; if (caught) cancelAnimationFrame(glide.current); press.current = { x: e.clientX, from: null, moved: false, last: e.clientX, at: e.timeStamp, speed: 0, caught, sx: e.clientX, sy: e.clientY } }}
          onPointerCancel={() => { const p = press.current; press.current = null; if (p && painter.current!.angle !== null) settle(Math.round(painter.current!.angle)) }}
          onPointerLeave={() => { painter.current!.hover = 0; setLabel(null) }} />
      </div>
      {label && active && <div className="room-label" style={{ left: Math.min(label.x, innerWidth - 220), top: label.y }}>{label.text}</div>}
      <div className="turn" role="group" aria-label="Turn it round">
        <button aria-label="Turn left" title="Turn left (Q)" onClick={() => rotate(-1)}>↶</button>
        <button aria-label="Turn right" title="Turn right (E)" onClick={() => rotate(1)}>↷</button>
      </div>
    </>
  )
}
