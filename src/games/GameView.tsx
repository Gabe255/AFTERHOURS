import { useCallback, useEffect, useRef, useState } from 'react'
import { sfx } from '../core/audio'
import { BUTTONS, listenKeys, readPad, type Pad } from '../core/input'
import { store, type GameId } from '../core/store'
import { usePadNav } from '../consoles/usePadNav'
import { GAME_INFO } from '../consoles/Vanta'
import { biscuit } from './biscuit'
import { blockshift } from './blockshift'
import { bricks } from './bricks'
import { comet } from './comet'
import { noodle } from './noodle'
import { skybound } from './skybound'
import { DPad, PadButton } from './TouchPad'
import { GH, GW, type Game, type Play } from './types'

const GAMES: Record<GameId, (save: unknown, play: Play) => Game> = { skybound, biscuit, blockshift, noodle, bricks, comet }
const HELP: Record<GameId, string> = {
  skybound: 'Arrows or A and D to run, Space to jump. Hold it to jump higher. Esc pauses.',
  biscuit: 'Arrows or A and D to move, Space to jump, hold Shift or X to run. Land on trouble, bump tins from below.',
  noodle: 'Steer with the arrows. The edges join up, so only your own tail can stop you.',
  blockshift: 'Drag a row or column to slide it. With keys, move with the arrows and hold Space while pressing one to slide. Line up three.',
  bricks: 'Move with the mouse or arrows. Click or press Space to launch. Catch what falls.',
  comet: 'Fly with the arrows, hold Space to zap rocks. Gather letters, then fly through a planet\'s ring to deliver them.',
}
/** On-screen buttons beside the pad; a game that is not listed is played by touch alone. */
const PADS: Partial<Record<GameId, ['a' | 'b', string][]>> = {
  skybound: [['a', 'Jump']], biscuit: [['b', 'Run'], ['a', 'Jump']], noodle: [], bricks: [['a', 'Launch']], comet: [['a', 'Zap']],
}
const TOUCH_HELP: Record<GameId, string> = {
  skybound: 'Run with the pad and jump with the button. Hold it to jump higher.',
  biscuit: 'Hold Run for speed and longer jumps. Land on trouble, bump tins from below.',
  noodle: 'Swipe or use the pad to steer. Only your own tail can stop you.',
  blockshift: 'Drag a row or column to slide it. Line up three.',
  bricks: 'Slide your finger to move, tap to launch. Catch what falls.',
  comet: 'Drag to fly, and it zaps by itself. Gather letters, then fly through a planet\'s ring to deliver them.',
}
const play: Play = (n, p) => { if (store.get().games.sound) sfx(n, p) }

/** Runs a game on whichever device is showing it. `active` is false when its window is not in front. */
export function GameView({ game: id, device, active, exit, pads = true }: { game: GameId; device: string; active: boolean; exit?: () => void; pads?: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game>(null)
  const [paused, setPaused] = useState(false)
  const [hud, setHud] = useState<string[]>([])
  const running = active && !paused
  const started = store.use((s) => !!s.games.saves[id])
  const [help, setHelp] = useState(!started)
  const pauseMenu = useRef<HTMLDivElement>(null)
  usePadNav(pauseMenu, active && paused, () => setPaused(false))

  const save = useCallback(() => {
    const g = game.current
    if (!g) return
    const next = g.save()
    if (JSON.stringify(next) !== JSON.stringify(store.get().games.saves[id])) store.set((s) => void (s.games.saves[id] = next))
  }, [id])

  useEffect(() => {
    game.current = GAMES[id](store.get().games.saves[id], play)
    store.set((s) => { s.games.recent = [{ id, at: Date.now(), device }, ...s.games.recent.filter((r) => r.id !== id)] })
    const t = setInterval(save, 2000)
    addEventListener('pagehide', save)
    return () => { clearInterval(t); removeEventListener('pagehide', save); save(); game.current = null }
  }, [id, device, save])

  useEffect(() => { if (!running) save() }, [running, save])

  // Whole multiples of the art's own size whenever there is room for one.
  useEffect(() => {
    const fit = () => {
      const [c, r] = [canvas.current!, root.current!]
      const dpr = devicePixelRatio || 1
      const k = Math.min((r.clientWidth * dpr) / GW, (r.clientHeight * dpr) / GH)
      const s = (k >= 2 ? Math.floor(k) : k) / dpr
      c.style.width = `${GW * s}px`
      c.style.height = `${GH * s}px`
    }
    const o = new ResizeObserver(fit)
    o.observe(root.current!)
    return () => o.disconnect()
  }, [])

  useEffect(() => {
    const g = canvas.current!.getContext('2d')!
    game.current!.draw(g)
    setHud(game.current!.hud())
    if (!running) return
    const stopKeys = listenKeys()
    const c = canvas.current!
    const pointer = { x: 0, y: 0, down: false }
    const at = (e: PointerEvent) => { const r = c.getBoundingClientRect(); pointer.x = ((e.clientX - r.left) / r.width) * GW; pointer.y = ((e.clientY - r.top) / r.height) * GH }
    const down = (e: PointerEvent) => { at(e); pointer.down = true; c.setPointerCapture(e.pointerId) }
    const up = (e: PointerEvent) => { at(e); pointer.down = false }
    c.addEventListener('pointerdown', down)
    c.addEventListener('pointermove', at)
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    // Buttons already down when play begins (the A that chose the game) don't count as new presses.
    let prev: Pad = readPad()
    let raf = 0
    let last = performance.now()
    let owed = 0
    let ticks = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      owed = Math.min(owed + now - last, 100) // after a stall, slow down rather than leap ahead
      last = now
      if (owed < 16.6) return
      const pad = readPad()
      while (owed >= 16.6) {
        owed -= 1000 / 60
        const hit = Object.fromEntries(BUTTONS.map((b) => [b, pad[b] && !prev[b]])) as Pad
        prev = pad
        if (hit.start) return setPaused(true)
        game.current!.step({ pad, hit, pointer })
        if (++ticks % 10 === 0) { const h = game.current!.hud(); setHud((o) => (o.join() === h.join() ? o : h)) }
      }
      game.current!.draw(g)
    }
    raf = requestAnimationFrame(loop)
    const hide = () => document.hidden && setPaused(true)
    document.addEventListener('visibilitychange', hide)
    return () => {
      cancelAnimationFrame(raf)
      stopKeys()
      document.removeEventListener('visibilitychange', hide)
      c.removeEventListener('pointerdown', down)
      c.removeEventListener('pointermove', at)
      c.removeEventListener('pointerup', up)
      c.removeEventListener('pointercancel', up)
    }
  }, [running])

  useEffect(() => { if (help) { const t = setTimeout(() => setHelp(false), 9000); return () => clearTimeout(t) } }, [help])

  const full = () => (document.fullscreenElement ? document.exitFullscreen() : root.current!.requestFullscreen?.())?.catch(() => {})
  const choose = (run: () => void) => { run(); save(); setPaused(false) }
  return (
    <div ref={root} className={`game ${id}`}>
      <canvas ref={canvas} width={GW} height={GH} tabIndex={0} aria-label={`${GAME_INFO[id].name}. ${HELP[id]}`} />
      <div className="game-hud">{hud.map((h) => <span key={h}>{h}</span>)}<button onClick={() => setPaused(true)}>Pause</button></div>
      {help && running && <p className="game-help">{(matchMedia('(pointer: coarse)').matches ? TOUCH_HELP : HELP)[id]}</p>}
      {pads && running && PADS[id] && <div className="game-touch"><DPad /><div>{PADS[id].map(([b, label]) => <PadButton key={b} b={b} label={label} />)}</div></div>}
      {!active && !paused && <div className="game-over"><p>Paused. Select this window to continue.</p></div>}
      {paused && (
        <div className="game-over" ref={pauseMenu} role="dialog" aria-label="Paused">
          <h2>Paused</h2>
          <button autoFocus onClick={() => setPaused(false)}>Resume</button>
          {game.current?.menu().map((m) => <button key={m.label} onClick={() => choose(m.run)}>{m.label}</button>)}
          {document.fullscreenEnabled && <button onClick={full}>Fullscreen on or off</button>}
          {exit && <button onClick={exit}>Save and quit</button>}
        </div>
      )}
    </div>
  )
}
