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
  purr: [[520, 760, 0.16, 0], [760, 480, 0.25, 0.15]],
} as const
export type Sfx = keyof typeof SFX

export function sfx(name: Sfx, pitch = 1) {
  const now = audio().currentTime
  for (const [a, b, len, delay] of SFX[name]) tone(master, a * pitch, now + delay, len, 0.1, name === 'strum' ? 'triangle' : 'sine', b * pitch)
}

// ---- Ambience: filtered noise loops -------------------------------------------------
const loops: Partial<Record<'rain' | 'hum', GainNode>> = {}
export function setAmbience(kind: 'rain' | 'hum', level: number) {
  if (!level && !loops[kind]) return
  const c = audio()
  if (!loops[kind]) {
    const s = c.createBufferSource()
    const f = c.createBiquadFilter()
    const g = c.createGain()
    s.buffer = noiseBuf
    s.loop = true
    f.type = kind === 'rain' ? 'bandpass' : 'lowpass'
    f.frequency.value = kind === 'rain' ? 1900 : 110
    f.Q.value = 0.4
    g.gain.value = 0
    s.connect(f).connect(g).connect(master)
    s.start()
    loops[kind] = g
  }
  loops[kind]!.gain.setTargetAtTime(level * (kind === 'rain' ? 0.35 : 0.5), c.currentTime, 0.3)
}

// ---- Built-in stations: small generative lo-fi loops --------------------------------
export const STATIONS = [
  { id: 'late-bus', title: 'Late Bus Home', bpm: 74, chords: [[0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 9], [3, 7, 10, 14]], root: 48 },
  { id: 'rain-check', title: 'Rain Check', bpm: 66, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [2, 5, 9, 12], [-5, -1, 2, 5]], root: 50 },
  { id: 'soft-reset', title: 'Soft Reset', bpm: 82, chords: [[0, 3, 7, 14], [-4, 0, 3, 7], [-2, 2, 5, 12], [-5, -2, 2, 7]], root: 45 },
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
  lp.frequency.value = 2400
  out.gain.value = 0.9
  out.connect(lp).connect(master)
  const hz = (n: number) => 440 * 2 ** ((n - 69) / 12)
  const step = 60 / st.bpm / 4
  let i = 0
  let next = c.currentTime + 0.1
  const tick = () => {
    // Look 1.5s ahead: hidden tabs only get one timer tick a second.
    for (; next < c.currentTime + 1.5; next += step, i++) {
      const s = i % 16
      const at = next + (s % 2 ? step * 0.18 : 0)
      const chord = st.chords[Math.floor(i / 16) % st.chords.length]
      if (s === 0 || s === 10) chord.forEach((n, k) => tone(out, hz(st.root + 12 + n), at + k * 0.012, s ? 1 : 2.4, 0.055, 'triangle'))
      if (s === 0 || s === 7 || s === 10) tone(out, hz(st.root - 12 + chord[0]), at, 0.5, 0.16, 'sine')
      if (s === 0 || s === 10) tone(out, 120, at, 0.2, 0.32, 'sine', 42)
      if (s === 4 || s === 12) burst(out, at, 0.14, 0.09, 1700, 'bandpass')
      if (s % 2 === 0) burst(out, at, 0.04, 0.035, 7000, 'highpass')
      if (s % 2 === 0 && Math.random() < 0.22) tone(out, hz(st.root + 24 + chord[Math.floor(Math.random() * 4)]), at, 0.7, 0.05, 'sine')
    }
  }
  tick()
  const t = setInterval(tick, 200)
  stop = () => {
    clearInterval(t)
    out.gain.setTargetAtTime(0, c.currentTime, 0.08)
    setTimeout(() => lp.disconnect(), 600)
  }
}
