import { useEffect, useRef, useState } from 'react'
import { sfx } from '../core/audio'
import { skip } from '../core/media'
import { listenKeys, readPad } from '../core/input'
import { session, store, type GameId } from '../core/store'
import { daylight, goldenHour, roomHour } from '../core/time'
import { ALL_GAMES, GAME_INFO } from '../consoles/Vanta'
import { Cover } from '../games/Cover'
import { GameView } from '../games/GameView'
import { mix, rnd } from '../room/render'
import { BOOKS } from '../room/books'
import { Book } from '../room/Room'
import { crossing, paintOrb, paintSky } from '../room/sky'
import { car, CURB, LONG, LOOKS, paintStreet, person, PLACES, TALL, type PlaceId } from './street'

const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h })
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`
const pickOne = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]

const TALK = [
  "The noodle bar never closes. I've checked.", 'The last bus is always the best bus.', "I'm not lost. I'm taking the long way.", 'My cat has a better social life than I do.',
  'Try the lookout at the end of the street. Go when it rains.', 'I come here just to hear the arcade through the wall.', "Pim puts too much jam in the tarts. Don't tell Pim to stop.", 'You live at number 24? I like your lights.',
]
const DRINKS = ['Warm lemon tea. Perfect.', 'Melon soda. Extremely green.', 'It gives you two. Lucky night.', 'Hot cocoa in a can.', 'It takes your coin and hums at you.']
const FILMS = ['Tonight: How Islands Learned to Fly. Row F is free.', 'Tonight: The Lamp Counter. Bring a tissue.', 'Tonight: Three in the Morning Gallop, starring a cat.']
const WISHES = ['Plip. Wish made.', 'Plop. It skips once first.', 'You hit someone else\'s coin. Shared wish.']

/** Where you were standing, for when you come back out. */
let wasAt = PLACES[0].x

const walkers = LOOKS.slice(1).map((look, i) => ({ look, x: 240 + i * 270, dir: i % 2 ? 1 : -1, pause: 0, speed: 0.35 + i * 0.05, umbrella: ['#c9566f', '#3f7a8c', '#f2b56b', '#5b4a96', '#2c2946'][i] }))
const traffic = [
  { color: '#c8504c', speed: 62, off: 0, dir: 1, bus: false, every: 2600 }, { color: '#5f86d8', speed: 74, off: 900, dir: 1, bus: false, every: 3300 }, { color: '#3f7a6c', speed: 44, off: 1700, dir: 1, bus: true, every: 4200 },
  { color: '#e6dcc4', speed: 68, off: 300, dir: -1, bus: false, every: 2900 }, { color: '#e0a03c', speed: 58, off: 2100, dir: -1, bus: false, every: 3700 },
]

/** Everything that moves outside, kept out of React. */
class Street {
  x = wasAt
  face = 1
  vx = 0
  step = 0
  goal: { x: number; then?: () => void } | null = null
  seated = false
  /** 0 on the street, 1 looking out over the city. */
  gaze = 0
  gazing = false
  cam = 0
  art = canvas(LONG, TALL)
  lit = canvas(LONG, TALL)
  now = canvas(LONG, TALL)
  far?: HTMLCanvasElement
  sky?: HTMLCanvasElement
  open: number[] = []
  key = ''
  ducks = -99
  ripple = -99
  constructor() { paintStreet(this.art.getContext('2d')!, this.lit.getContext('2d')!) }

  near() { return PLACES.find((p) => Math.abs(p.x - this.x) <= p.w / 2 + 6) }
  /** Someone close enough to talk to. */
  friend() { return walkers.find((w) => Math.abs(w.x - this.x) < 13) }

  move(dt: number) {
    const pad = readPad()
    const want = Number(pad.right) - Number(pad.left)
    if (want) this.goal = null
    let dir = want
    if (this.goal) {
      const d = this.goal.x - this.x
      if (Math.abs(d) < 2) { const { then } = this.goal; this.goal = null; then?.() } else dir = Math.sign(d)
    }
    if (dir) { this.seated = false; this.gazing = false; this.face = dir }
    const fast = pad.b || (this.goal && Math.abs(this.goal.x - this.x) > 120) ? 130 : 72
    this.vx += (dir * fast - this.vx) * Math.min(1, dt * 12)
    if (Math.abs(this.vx) < 2) this.vx = 0
    this.x = Math.max(40, Math.min(LONG - 20, this.x + this.vx * dt))
    this.step = this.vx ? this.step + dt * Math.abs(this.vx) * 0.11 : 0
    wasAt = this.x
    const g = this.gazing ? 1 : 0
    this.gaze = still() ? g : this.gaze + (g - this.gaze) * Math.min(1, dt * 2.6)
    for (const w of walkers) {
      if (w.pause > 0) { w.pause -= dt; continue }
      w.x += w.dir * w.speed * 60 * dt
      if (w.x < 60 || w.x > LONG - 60) w.dir *= -1
      else if (Math.random() < dt * 0.05) { w.pause = 2 + Math.random() * 5; if (Math.random() < 0.4) w.dir *= -1 }
    }
    return pad
  }

  /** Colors of the hour. Redrawn only when the light has changed. */
  prepare(W: number, H: number, hour: number, rain: boolean) {
    const key = `${Math.round(hour * 6)},${rain},${W},${H}`
    if (key === this.key) return
    this.key = key
    const day = daylight(hour)
    const gold = goldenHour(hour)
    let tint = mix(0x4a4a86, 0xffffff, day)
    tint = mix(tint, 0xffb48c, gold * 0.6)
    if (rain) tint = mix(tint, 0x6a7098, 0.28)
    const shade = (g: CanvasRenderingContext2D, from: HTMLCanvasElement, c: string) => {
      g.globalCompositeOperation = 'source-over'
      g.clearRect(0, 0, g.canvas.width, g.canvas.height)
      g.drawImage(from, 0, 0)
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = c
      g.fillRect(0, 0, g.canvas.width, g.canvas.height)
      g.globalCompositeOperation = 'destination-in' // keep the sky see-through
      g.drawImage(from, 0, 0)
      g.globalCompositeOperation = 'source-over'
    }
    const now = this.now.getContext('2d')!
    shade(now, this.art, css(tint))
    now.globalAlpha = Math.max(0.12, 1 - day * 0.9)
    now.drawImage(this.lit, 0, 0)
    now.globalAlpha = 1

    this.sky = canvas(W, H)
    const img = new ImageData(W, H)
    this.open = paintSky(img, hour, rain, 0, 175)
    this.sky.getContext('2d')!.putImageData(img, 0, 0)

    // The blocks behind the street, with an elevated railway in front of them
    const span = W + Math.ceil(LONG * 0.35)
    this.far = canvas(span, 210)
    const g = this.far.getContext('2d')!
    const wall = mix(mix(0x2a2654, 0x7684aa, day), 0xd08a88, gold * 0.35)
    for (let layer = 0; layer < 2; layer++) for (let x = -10, b = 0; x < span; b++) {
      const w = 26 + Math.floor(rnd(b, layer, 21) * 34)
      const h = (layer ? 46 : 84) + Math.floor(rnd(b, layer, 22) * (layer ? 56 : 104))
      const c = mix(wall, layer ? 0x100e28 : 0xb0b8d8, layer ? 0.24 : 0.16 * day)
      const y = 210 - h
      g.fillStyle = css(c); g.fillRect(x, y, w, h)
      g.fillStyle = css(mix(c, 0xffffff, 0.1)); g.fillRect(x, y, 2, h); g.fillRect(x, y, w, 1)
      g.fillStyle = css(mix(c, 0, 0.2)); g.fillRect(x + w - 3, y, 3, h)
      const roof = rnd(b, layer, 23)
      g.fillStyle = css(mix(c, 0, 0.15))
      if (roof > 0.7) { g.fillRect(x + 8, y - 12, 1, 12); g.fillRect(x + 6, y - 9, 5, 1) } else if (roof > 0.4) g.fillRect(x + 6, y - 6, 10, 6)
      if (roof > 0.7 && day < 0.5) { g.fillStyle = '#ff6a6a'; g.fillRect(x + 8, y - 13, 1, 1) }
      for (let wy = y + 5; wy < 206; wy += 7) for (let wx = x + 4; wx < x + w - 5; wx += 6) {
        const on = rnd(wx, wy, layer + 24) > 0.52 + day * 0.42
        g.fillStyle = on ? pickOf(rnd(wx, wy, 26)) : css(mix(c, day > 0.5 ? 0xffffff : 0, 0.14))
        g.fillRect(wx, wy, 3, 4)
      }
      x += w + (rnd(b, layer, 25) > 0.75 ? 6 : 0)
    }
    g.fillStyle = css(mix(wall, 0x100e28, 0.5))
    g.fillRect(0, 112, span, 4)
    for (let x = 0; x < span; x += 58) { g.fillRect(x, 116, 4, 94); g.fillRect(x - 4, 116, 12, 3) }
  }

  draw(g: CanvasRenderingContext2D, t: number) {
    const { width: W, height: H } = g.canvas
    const { room } = store.get()
    const hour = roomHour(room.time)
    const { rain } = room
    this.prepare(W, H, hour, rain)
    const dark = daylight(hour) < 0.45
    const goal = Math.max(0, Math.min(LONG - W, this.x - W / 2))
    this.cam = W >= LONG ? 0 : goal
    const cam = Math.round(this.cam)
    const lift = Math.round(this.gaze * 118) // looking out: the street sinks out of the way
    const top = H - TALL + lift
    const ground = top + CURB

    g.drawImage(this.sky!, 0, 0)
    paintOrb(g, this.open, hour, rain, still() ? 0.72 : crossing(room.time, hour), 15)
    if (dark && !rain && t % 23 < 0.7) { // a shooting star now and then
      const k = (t % 23) / 0.7
      const x = rnd(Math.floor(t / 23), 1) * W * 0.6
      g.fillStyle = '#fff6dc'
      for (let i = 0; i < 14; i++) { g.globalAlpha = (1 - i / 14) * (1 - k * 0.6); g.fillRect(Math.round(x + k * 90 - i * 2), Math.round(14 + k * 34 - i * 0.75), 2, 1) }
      g.globalAlpha = 1
    }
    const fy = H - 210 - 30 + Math.round(this.gaze * 26)
    const fx = -Math.round(cam * 0.35)
    g.drawImage(this.far!, fx, fy)
    // The train
    const at = ((t * 88) % 2600) - 500
    if (at < W + 60) for (let c = 0; c < 4; c++) {
      const x = Math.round(at - c * 62)
      g.fillStyle = dark ? '#5a5f8c' : '#d8dce8'; g.fillRect(x, fy + 97, 60, 15)
      g.fillStyle = '#c8504c'; g.fillRect(x, fy + 107, 60, 2)
      g.fillStyle = dark ? '#ffe6a8' : '#8aa8bc'
      for (let i = 0; i < 6; i++) g.fillRect(x + 4 + i * 9, fy + 100, 6, 5)
    }
    // Birds by day
    if (!dark && !rain) for (let i = 0; i < 5; i++) {
      const x = Math.round(((t * 16 + i * 13) % (W + 200)) - 60)
      const y = Math.round(34 + i * 5 + Math.sin(t * 0.8 + i) * 4)
      const up = Math.sin(t * 9 + i) > 0 ? 1 : 0
      g.fillStyle = '#4a4a70'; g.fillRect(x, y, 2, 1); g.fillRect(x - 2, y - up, 2, 1); g.fillRect(x + 2, y - up, 2, 1)
    }

    g.drawImage(this.now, cam, 0, W, TALL, 0, top, W, TALL)
    const seen = (x: number, pad = 60) => x > cam - pad && x < cam + W + pad
    const px = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x) - cam, Math.round(ground + y), w, h) }

    // Steam, smoke and splashes of life
    for (const [x, y, n] of [[636, -22, 6], [682, -22, 6], [300, -92, 5]]) if (seen(x)) for (let i = 0; i < n; i++) {
      const k = (t * 0.35 + i / n) % 1
      g.globalAlpha = 0.4 * (1 - k)
      px('#fff4ec', x + Math.sin(k * 6 + i) * 4 + k * 5, y - k * 26, 2 + Math.round(k * 3), 2 + Math.round(k * 2))
    }
    g.globalAlpha = 1
    if (seen(974)) for (let i = 0; i < 12; i++) { const k = (t * 0.9 + i / 12) % 1; const s = i % 2 ? 1 : -1; px('#d8f0fa', 974 + s * k * 17, -31 + k * k * 22 - Math.sin(k * 3) * 8, 1, 2) }
    if (seen(1082)) for (let i = 0; i < 3; i++) {
      // Ducks drift, and hurry over for crumbs
      const fed = t - this.ducks < 5
      const x = fed ? 1072 + i * 9 + Math.sin(t * 5 + i) : 1080 + Math.sin(t * 0.25 + i * 2.1) * 20
      const d = fed ? 1 : Math.cos(t * 0.25 + i * 2.1) > 0 ? 1 : -1
      px(i ? '#e8dcc4' : '#6a8a5c', x + d * 3, -8, 3, 3); px('#f2a040', x + d * 5 + (d < 0 ? 1 : 0), -7, 2, 1); px(i ? '#d8c8a8' : '#a08468', x - 3, -5, 7, 4)
    }
    if (dark && seen(368, 160) && Math.sin(t * 19) > 0.96) { g.globalAlpha = 0.45; px('#1a1638', 361, -71, 84, 24); g.globalAlpha = 1 } // the arcade sign has a loose tube
    // The street cat keeps an eye on everyone
    if (seen(820)) { const l = this.x > 820 ? 1 : 0; px('#e09a50', 816, -5, 9, 5); px('#e09a50', 817 + l * 5, -10, 5, 5); px('#e09a50', 817 + l * 5, -11, 1, 1); px('#e09a50', 821 + l * 5, -11, 1, 1); px('#2a1e2c', 818 + l * 6, -8, 1, 1); px('#c87a3c', 815, -4 - Math.round(Math.sin(t * 2) + 1), 1, 4) }

    for (const w of walkers) if (seen(w.x)) person(g, Math.round(w.x) - cam, ground + 4, w.dir, w.pause > 0 ? 0 : Math.floor(t * w.speed * 9) + 1, w.look, rain ? w.umbrella : '')
    const y = this.seated ? ground + 1 : ground + 8
    person(g, Math.round(this.x) - cam, y, this.face, this.vx ? Math.floor(this.step) + 1 : 0, LOOKS[0], rain && !this.seated ? '#e0708a' : '', this.seated)

    for (const c of traffic) {
      const x = ((t * c.speed + c.off) % c.every) - 100
      const at = c.dir > 0 ? x : LONG - x
      if (seen(at, 100)) car(g, dark, Math.round(at) - cam, ground + (c.dir > 0 ? 43 : 30), c.dir, c.color, c.bus)
    }
    if (rain) this.rain(g, t, ground, dark)
    if (this.gaze > 0.01) { g.globalAlpha = this.gaze * 0.25; g.fillStyle = '#0c0a1e'; g.fillRect(0, 0, W, 12); g.fillRect(0, H - 12, W, 12); g.globalAlpha = 1 }
  }

  /** The road is a mirror when it's wet. */
  rain(g: CanvasRenderingContext2D, t: number, ground: number, dark: boolean) {
    const { width: W, height: H } = g.canvas
    const road = ground + 20
    if (road < H) {
      g.save()
      g.beginPath(); g.rect(0, road, W, H - road); g.clip()
      g.globalAlpha = dark ? 0.3 : 0.16
      for (let j = 0; road + j < H; j++) g.drawImage(g.canvas, 0, Math.max(0, ground - j * 2.4), W, 1, Math.round(Math.sin(t * 2 + j * 0.9) * (0.6 + j * 0.05)), road + j, W, 1)
      g.restore()
    }
    g.fillStyle = dark ? '#a8bce866' : '#e8f0ff88'
    for (let i = 0; i < W * 0.75; i++) {
      const y = (rnd(i, 1) * 999 + t * (240 + (i % 4) * 40)) % (H + 12)
      g.fillRect((((rnd(i, 2) * W - y * 0.16 - this.cam * 0.6) % W) + W) % W | 0, (y - 9) | 0, 1, 4 + (i % 3))
    }
    g.fillStyle = '#dce8ff99'
    for (let i = 0; i < 26; i++) {
      const k = Math.floor(t * 7 + i * 0.37)
      const [x, y] = [rnd(k, i) * W, ground + 2 + rnd(k, i, 2) * 40]
      if (y < H) { g.fillRect(x | 0, y | 0, 1, 1); g.fillRect((x | 0) - 2, (y | 0) - 1, 1, 1); g.fillRect((x | 0) + 2, (y | 0) - 1, 1, 1) }
    }
  }
}
const pickOf = (k: number) => (k > 0.86 ? '#a8c0ff' : k > 0.75 ? '#ff9ac0' : k > 0.3 ? '#ffd88e' : '#f2a868')

export function City() {
  const ref = useRef<HTMLCanvasElement>(null)
  const street = useRef<Street>(null)
  street.current ??= new Street()
  const scale = useRef(1)
  const [near, setNear] = useState<{ id: PlaceId | 'talk'; name: string; verb: string } | null>(null)
  const [mode, setMode] = useState<'walk' | 'sit' | 'gaze'>('walk')
  const [said, setSaid] = useState('')
  const [game, setGame] = useState<GameId | null>(null)
  const [arcade, setArcade] = useState(false)
  const [book, setBook] = useState('')
  const installed = store.use((s) => s.os.installed)
  const rain = store.use((s) => s.room.rain)
  const indoors = !!game || arcade || !!book
  const say = (text: string) => setSaid(text)
  useEffect(() => { if (said) { const t = setTimeout(() => setSaid(''), 4200); return () => clearTimeout(t) } }, [said])

  const goHome = () => { sfx('door'); session.set((s) => void (s.view = 'room')) }
  const visit = (id: PlaceId | 'talk') => {
    const st = street.current!
    st.goal = null
    switch (id) {
      case 'home': return goHome()
      case 'bakery': sfx('door'); return setGame('biscuit')
      case 'ramen': sfx('door'); return setGame('noodle')
      case 'arcade': sfx('door'); return setArcade(true)
      case 'books': sfx('page'); return setBook(pickOne(BOOKS).id)
      case 'records': sfx('page'); skip(1); return say(`Now playing: ${session.get().track?.title ?? 'something new'}`)
      case 'fountain': sfx('water'); return say(pickOne(WISHES))
      case 'pond': sfx('water'); st.ducks = performance.now() / 1000; return say('The ducks have opinions about your bread.')
      case 'cinema': sfx('chime'); return say(pickOne(FILMS))
      case 'machine': sfx('stomp'); return say(pickOne(DRINKS))
      case 'bench': st.x = 894; st.seated = !st.seated; sfx('soft'); return
      case 'lookout': st.gazing = !st.gazing; return
      case 'talk': {
        const w = st.friend()
        if (!w) return
        w.pause = 5
        w.dir = Math.sign(st.x - w.x) || 1
        sfx('soft')
        return say(pickOne(TALK))
      }
    }
  }
  const act = useRef(visit)
  act.current = visit

  useEffect(() => {
    const c = ref.current!
    const fit = () => {
      const dpr = devicePixelRatio || 1
      // As big as fits a whole house; tall screens see more sky.
      const k = Math.max(1, Math.round(Math.min((innerHeight * dpr) / 205, Math.max((innerWidth * dpr) / 190, 1))))
      c.width = Math.ceil((innerWidth * dpr) / k)
      c.height = Math.ceil((innerHeight * dpr) / k)
      c.style.width = `${(c.width * k) / dpr}px`
      c.style.height = `${(c.height * k) / dpr}px`
      scale.current = k / dpr
    }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  useEffect(() => {
    if (indoors) return
    const c = ref.current!
    const g = c.getContext('2d')!
    const st = street.current!
    const stop = listenKeys()
    let raf = 0
    let last = 0
    let pressed = true
    let shown = ''
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.05, (now - (last || now)) / 1000)
      last = now
      const pad = st.move(dt)
      st.draw(g, still() ? 5 : now / 1000)
      const place = st.near()
      const n = place ?? (st.friend() ? { id: 'talk' as const, name: 'Passer-by', verb: 'Say hello' } : null)
      const m = st.gazing ? 'gaze' : st.seated ? 'sit' : 'walk'
      if (`${n?.id}${m}` !== shown) { shown = `${n?.id}${m}`; setNear(n); setMode(m) }
      const go = pad.a || pad.up
      if (go && !pressed && n) act.current(n.id)
      if (pad.start && !pressed) goHome()
      pressed = go || pad.start
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); stop() }
  }, [indoors])

  /** Walk over to something, then do what it does. */
  const walkTo = (id: PlaceId) => {
    const st = street.current!
    const p = PLACES.find((q) => q.id === id)!
    if (still()) { st.x = p.x; return visit(id) }
    st.goal = { x: p.x, then: () => act.current(id) }
  }
  const tap = (e: React.PointerEvent) => {
    const st = street.current!
    const x = e.clientX / scale.current + st.cam
    const y = e.clientY / scale.current - (ref.current!.height - TALL) - CURB
    if (st.gazing) { st.gazing = false; return }
    const p = PLACES.find((q) => Math.abs(q.x - x) < Math.max(q.w, 26) && y < 10 && y > -110)
    const w = walkers.find((q) => Math.abs(q.x - x) < 9 && y > -24 && y < 12)
    if (w) { w.pause = 6; st.goal = { x: w.x - 11 * Math.sign(w.x - st.x), then: () => act.current('talk') } } else if (p) walkTo(p.id)
    else st.goal = { x: Math.max(40, Math.min(LONG - 20, x)) }
  }

  return (
    <main className="city">
      <canvas ref={ref} aria-hidden="true" onPointerDown={tap} />
      {!indoors && mode !== 'gaze' && <h1 className="wordmark">Outside</h1>}
      {!indoors && (
        <nav className="hud" aria-label="Outside">
          {near && <div className="hud-group city-act"><button onClick={() => visit(near.id)}><small>{near.name}</small>{mode === 'gaze' ? 'Back to the street' : mode === 'sit' ? 'Stand up' : near.verb}</button></div>}
          {mode === 'walk' && <div className="hud-group">
            <button onClick={goHome}>Go home</button>
            <select aria-label="Walk to" value="" onChange={(e) => walkTo(e.target.value as PlaceId)}>
              <option value="" disabled>Walk to</option>
              {PLACES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button aria-pressed={rain} onClick={() => store.set((s) => { s.room.rain = !s.room.rain; s.room.liveWeather = false })}>Rain</button>
          </div>}
        </nav>
      )}
      {said && !indoors && <p className="city-said" role="status">{said}</p>}
      {arcade && !game && (
        <div className="arcade" role="dialog" aria-label="VANTA Arcade" onKeyDown={(e) => e.key === 'Escape' && setArcade(false)}>
          <h2>Pick a cabinet</h2>
          <div>{ALL_GAMES.filter((id) => installed.includes(id)).map((id, i) => <button key={id} autoFocus={!i} onClick={() => setGame(id)}><Cover id={id} w={160} h={100} /><strong>{GAME_INFO[id].name}</strong></button>)}</div>
          <button className="arcade-out" onClick={() => { sfx('door'); setArcade(false) }}>Back to the street</button>
        </div>
      )}
      {game && <div className="city-game"><GameView game={game} device="Outside" active exit={() => setGame(null)} /></div>}
      {book && <Book id={book} close={() => { sfx('page'); setBook('') }} />}
    </main>
  )
}
