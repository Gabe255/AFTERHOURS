import { store } from './store'

let ctx: AudioContext | undefined
let master: GainNode
let noiseBuf: AudioBuffer

export function audio(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = store.get().os.volume
    master.connect(ctx.destination)
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    store.subscribe(() => master.gain.setTargetAtTime(store.get().os.volume, ctx!.currentTime, 0.05))
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(out: AudioNode, freq: number, at: number, len: number, vol: number, type: OscillatorType, to = freq) {
  const c = audio()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, at)
  if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, at + len)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(vol, at + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(out)
  o.start(at)
  o.stop(at + len + 0.05)
}

function burst(out: AudioNode, at: number, len: number, vol: number, freq: number, type: BiquadFilterType) {
  const c = audio()
  const s = c.createBufferSource()
  const f = c.createBiquadFilter()
  const g = c.createGain()
  s.buffer = noiseBuf
  f.type = type
  f.frequency.value = freq
  g.gain.setValueAtTime(vol, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  s.connect(f).connect(g).connect(out)
  s.start(at, Math.random())
  s.stop(at + len)
}

const SFX = {
  jump: [[330, 660, 0.12, 0]], star: [[880, 880, 0.09, 0], [1320, 1320, 0.16, 0.07]], hurt: [[300, 90, 0.25, 0]],
  spring: [[260, 1040, 0.2, 0]], stomp: [[220, 110, 0.12, 0]], check: [[523, 523, 0.1, 0], [784, 784, 0.18, 0.09]],
  win: [[523, 523, 0.12, 0], [659, 659, 0.12, 0.1], [784, 784, 0.12, 0.2], [1047, 1047, 0.35, 0.3]],
  shift: [[190, 240, 0.06, 0]], clear: [[587, 587, 0.12, 0], [880, 880, 0.2, 0.06]],
  chime: [[659, 659, 0.3, 0], [988, 988, 0.5, 0.16]], switch: [[1400, 700, 0.03, 0]],
  boot: [[196, 196, 1.2, 0], [294, 294, 1.1, 0.14], [440, 440, 1.2, 0.3]],
  vanta: [[65, 131, 1.4, 0], [262, 262, 0.9, 0.7], [392, 392, 1, 0.8]],
  go: [[988, 988, 0.08, 0], [1319, 1319, 0.3, 0.09]],
  strum: [[165, 165, 1.4, 0], [247, 247, 1.4, 0.04], [330, 330, 1.4, 0.08], [415, 415, 1.4, 0.12], [494, 494, 1.4, 0.16]],
  water: [[900, 500, 0.08, 0], [1200, 700, 0.08, 0.09], [800, 420, 0.1, 0.19], [1100, 600, 0.09, 0.3]],
  soft: [[180, 90, 0.16, 0]], page: [[1900, 900, 0.05, 0], [1300, 700, 0.06, 0.05]], ouch: [[700, 1100, 0.07, 0], [1100, 500, 0.12, 0.07]],
  door: [[110, 150, 0.35, 0], [90, 70, 0.12, 0.35]], turn: [[300, 380, 0.09, 0]],
  purr: [[520, 760, 0.16, 0], [760, 480, 0.25, 0.15]],
} as const
export type Sfx = keyof typeof SFX

export function sfx(name: Sfx, pitch = 1) {
  const now = audio().currentTime
  for (const [a, b, len, delay] of SFX[name]) tone(master, a * pitch, now + delay, len, 0.1, name === 'strum' ? 'triangle' : 'sine', b * pitch)
}

// ---- Ambience: filtered noise loops -------------------------------------------------
type Ambience = 'rain' | 'hum' | 'fire'
const loops: Partial<Record<Ambience, GainNode>> = {}
export function setAmbience(kind: Ambience, level: number) {
  if (!level && !loops[kind]) return
  const c = audio()
  if (!loops[kind]) {
    const s = c.createBufferSource()
    const f = c.createBiquadFilter()
    const g = c.createGain()
    s.buffer = noiseBuf
    s.loop = true
    f.type = kind === 'rain' ? 'bandpass' : 'lowpass'
    f.frequency.value = { rain: 1150, hum: 110, fire: 240 }[kind]
    f.Q.value = 0.4
    g.gain.value = 0
    s.connect(f).connect(g).connect(master)
    s.start()
    loops[kind] = g
    // Logs snapping, in little clusters
    if (kind === 'fire') setInterval(() => { if (g.gain.value > 0.01 && Math.random() < 0.4) for (let i = Math.random() * 4; i > 0; i--) burst(g, c.currentTime + Math.random() * 0.2, 0.012 + Math.random() * 0.03, 0.5 + Math.random(), 900 + Math.random() * 2600, 'bandpass') }, 220)
  }
  loops[kind]!.gain.setTargetAtTime(level * { rain: 0.4, hum: 0.5, fire: 0.45 }[kind], c.currentTime, 0.3)
}

// ---- Built-in stations: each has its own tempo, harmony, instruments and beat -----------
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12)
interface Station {
  id: string; title: string; about: string; bpm: number
  /** Sixteenth steps in a bar; 12 makes a waltz. */
  bar: number
  tone: number
  play: (out: AudioNode, at: number, s: number, bar: number, step: number) => void
}
const kick = (o: AudioNode, at: number, v = 0.32) => tone(o, 120, at, 0.2, v, 'sine', 42)
const snare = (o: AudioNode, at: number, v = 0.1) => burst(o, at, 0.15, v, 1700, 'bandpass')
const hat = (o: AudioNode, at: number, v = 0.035) => burst(o, at, 0.04, v, 7000, 'highpass')
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]

export const STATIONS: Station[] = [
  { id: 'late-bus', title: 'Late Bus Home', about: 'Dusty lo-fi keys', bpm: 74, bar: 16, tone: 2400, play(o, at, s, bar, step) {
    const c = [[0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 9], [3, 7, 10, 14]][bar % 4]
    if (s % 2) return
    if (s === 0 || s === 10) { c.forEach((n, k) => tone(o, hz(60 + n), at + k * 0.012, s ? 1 : 2.4, 0.055, 'triangle')); kick(o, at) }
    if (s === 0 || s === 10) tone(o, hz(36 + c[0]), at, 0.5, 0.16, 'sine')
    if (s === 4 || s === 12) snare(o, at)
    hat(o, at + (s % 4 ? step * 0.3 : 0))
    if (Math.random() < 0.22) tone(o, hz(72 + pick(c)), at, 0.7, 0.05, 'sine')
  } },
  { id: 'rain-check', title: 'Rain Check', about: 'Slow, warm and no drums', bpm: 50, bar: 16, tone: 1400, play(o, at, s, bar) {
    const c = [[0, 7, 11, 16], [-4, 3, 8, 12], [-7, 5, 9, 12], [-5, 2, 7, 11]][Math.floor(bar / 2) % 4]
    if (s === 0 && bar % 2 === 0) c.forEach((n) => { tone(o, hz(50 + n), at, 9, 0.05, 'sawtooth'); tone(o, hz(50.08 + n), at, 9, 0.04, 'triangle') })
    if (s % 4 === 0 && Math.random() < 0.55) tone(o, hz(74 + pick(c)), at, 3.5, 0.06, 'sine')
  } },
  { id: 'soft-reset', title: 'Soft Reset', about: 'Bouncy handheld chiptune', bpm: 126, bar: 16, tone: 5200, play(o, at, s, bar, step) {
    const c = [[0, 4, 7, 12], [7, 11, 14, 19], [9, 12, 16, 21], [5, 9, 12, 17]][bar % 4]
    tone(o, hz(60 + c[[0, 2, 1, 3][s % 4]]), at, step * 0.8, 0.022, 'square')
    if (s % 4 === 0) tone(o, hz(36 + c[0] + (s % 8 ? 12 : 0)), at, step * 3, 0.09, 'triangle')
    const tune = [[12, -1, 16, 19, -1, 16, 14, -1], [14, -1, 11, 14, -1, 19, 14, -1], [16, -1, 12, 16, -1, 21, 19, 16], [17, 16, 14, 12, -1, 9, 12, -1]][bar % 4][s / 2]
    if (s % 2 === 0 && tune > 0 && bar % 8 > 1) tone(o, hz(60 + tune), at, step * 1.8, 0.04, 'square')
    if (s % 8 === 0) kick(o, at, 0.2)
    if (s % 8 === 4) burst(o, at, 0.07, 0.05, 3200, 'highpass')
  } },
  { id: 'night-drive', title: 'Empty Motorway', about: 'Driving synths after midnight', bpm: 100, bar: 16, tone: 3000, play(o, at, s, bar, step) {
    const c = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]][Math.floor(bar / 2) % 4]
    if (s % 2 === 0) tone(o, hz(33 + c[0] + (s % 8 === 6 ? 12 : 0)), at, step * 1.7, 0.075, 'sawtooth')
    if (s === 0) c.forEach((n) => tone(o, hz(57 + n), at, step * 15, 0.024, 'sawtooth'))
    if (s % 4 === 0) kick(o, at, 0.34)
    if (s % 8 === 4) { snare(o, at, 0.18); burst(o, at, 0.4, 0.03, 2600, 'bandpass') }
    if (s % 4 === 2) hat(o, at, 0.04)
    if (bar % 4 > 1 && s % 3 === 0) tone(o, hz(69 + c[(s / 3) % 3]), at, 0.5, 0.032, 'square')
  } },
  { id: 'paper-moon', title: 'Paper Lantern Waltz', about: 'A music box in three', bpm: 92, bar: 12, tone: 4200, play(o, at, s, bar) {
    const c = [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]][bar % 4]
    const bell = (n: number, v: number) => { tone(o, hz(n), at, 1.6, v, 'sine'); tone(o, hz(n) * 3.01, at, 0.4, v * 0.25, 'sine') }
    if (s === 0) tone(o, hz(41 + c[0]), at, 1.1, 0.13, 'triangle')
    if (s === 4 || s === 8) c.forEach((n) => tone(o, hz(65 + n), at, 0.45, 0.028, 'triangle'))
    if (s % 2 === 0 && (s === 0 || Math.random() < 0.45)) bell(77 + pick(c), 0.07)
  } },
]

let stop: (() => void) | undefined
export function playStation(id: string | null) {
  stop?.()
  stop = undefined
  const st = STATIONS.find((s) => s.id === id)
  if (!st) return
  const c = audio()
  const out = c.createGain()
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = st.tone
  out.gain.value = 0.9
  out.connect(lp).connect(master)
  const step = 60 / st.bpm / 4
  let i = 0
  let next = c.currentTime + 0.1
  const tick = () => {
    // Look 1.5s ahead: hidden tabs only get one timer tick a second.
    for (; next < c.currentTime + 1.5; next += step, i++) st.play(out, next, i % st.bar, Math.floor(i / st.bar), step)
  }
  tick()
  const t = setInterval(tick, 200)
  stop = () => {
    clearInterval(t)
    out.gain.setTargetAtTime(0, c.currentTime, 0.08)
    setTimeout(() => lp.disconnect(), 600)
  }
}
