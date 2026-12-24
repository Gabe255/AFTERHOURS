import { useEffect, useRef, useState } from 'react'
import { sfx } from '../core/audio'
import { isVisual, MediaSlot } from '../core/media'
import { session, store, type GameId } from '../core/store'
import { Cover } from '../games/Cover'
import { GameView } from '../games/GameView'
import { progress } from '../games/progress'
import { VideoShelf } from '../os/apps/Media'
import { install } from '../os/wm'
import { useNow } from '../os/Horizon'
import { clockText } from '../core/time'
import { usePadNav } from './usePadNav'

export const GAME_INFO: Record<GameId, { name: string; line: string }> = {
  skybound: { name: 'Skybound', line: 'Climb the floating islands before the sun goes down.' },
  biscuit: { name: 'Biscuit Run', line: 'Pim the red panda has a bakery to open. Run, bump the tins and mind the burnt buns.' },
  blockshift: { name: 'Blockshift', line: 'Slide rows and columns until the colors line up.' },
  bricks: { name: 'Brickglow', line: 'Bounce the light, break the wall, catch what falls.' },
  comet: { name: 'Comet Post', line: 'A tiny rocket, a bag of letters and a lot of rocks.' },
  noodle: { name: 'Noodle', line: 'Grow the longest noodle in the bowl without biting yourself.' },
}
export const ALL_GAMES = Object.keys(GAME_INFO) as GameId[]
export const toRoom = () => session.set((s) => void (s.view = 'room'))

export function Vanta() {
  const [boot, setBoot] = useState(!session.get().vantaOn)
  const [tab, setTab] = useState<'Games' | 'Video' | 'Settings'>('Games')
  const [playing, setPlaying] = useState<GameId | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const installed = store.use((s) => s.os.installed)
  const { saves, recent, sound } = store.use((s) => s.games)
  const volume = store.use((s) => s.os.volume)
  const track = session.use((s) => s.track)
  const now = useNow(10_000)
  const last = recent.find((r) => installed.includes(r.id) && saves[r.id])
  const [focus, setFocus] = useState<GameId>(last?.id ?? 'skybound')
  usePadNav(ref, !boot && !playing, () => (tab === 'Games' ? toRoom() : setTab('Games')))

  useEffect(() => {
    if (!boot) return
    sfx('vanta')
    const t = setTimeout(() => { session.set((s) => void (s.vantaOn = true)); setBoot(false) }, 2300)
    return () => clearTimeout(t)
  }, [boot])

  if (boot) return <div className="vanta vanta-boot" role="status" aria-label="Starting VANTA"><i /><i /><p>VANTA</p></div>
  if (playing) return <div className="vanta"><GameView game={playing} device="VANTA" active exit={() => setPlaying(null)} /></div>

  const has = installed.includes(focus)
  return (
    <div className="vanta" ref={ref}>
      <div className="vanta-art"><Cover key={focus} id={focus} w={320} h={180} /></div>
      <header>
        <strong>VANTA</strong>
        <nav>{(['Games', 'Video', 'Settings'] as const).map((t) => <button key={t} aria-current={tab === t} onClick={() => setTab(t)}>{t}</button>)}</nav>
        <time>{clockText(now)}</time>
        <button onClick={toRoom}>Back to the room</button>
      </header>
      {tab === 'Games' && <>
        <section className="vanta-hero">
          <h2>{GAME_INFO[focus].name}</h2>
          <p>{GAME_INFO[focus].line}</p>
          <p>{has ? progress(focus, saves[focus]) : 'Not installed'}{last?.id === focus && `. Last played on ${last.device}`}</p>
          {has ? <button className="vanta-go" autoFocus onClick={() => setPlaying(focus)}>{saves[focus] ? 'Continue' : 'Play'}</button> : <button className="vanta-go" onClick={() => install(focus)}>Install</button>}
        </section>
        <section className="vanta-row" aria-label="Library, most recent first">
          {[...ALL_GAMES].sort((a, b) => (recent.find((r) => r.id === b)?.at ?? 0) - (recent.find((r) => r.id === a)?.at ?? 0)).map((g) => (
            <button key={g} aria-pressed={focus === g} onFocus={() => setFocus(g)} onClick={() => (focus === g && installed.includes(g) ? setPlaying(g) : setFocus(g))}>
              <Cover id={g} w={112} h={63} /><span>{GAME_INFO[g].name}</span>
            </button>
          ))}
        </section>
      </>}
      {tab === 'Video' && (
        <section className="vanta-video">
          <div className="screen">{isVisual(track) ? <MediaSlot /> : <p>Pick a video to watch it here. It keeps playing on the TV when you go back to the room.</p>}</div>
          <div><VideoShelf /></div>
        </section>
      )}
      {tab === 'Settings' && (
        <section className="vanta-settings">
          <button aria-pressed={sound} onClick={() => store.set((s) => void (s.games.sound = !s.games.sound))}>Game sounds: {sound ? 'on' : 'off'}</button>
          <div><button aria-label="Volume down" onClick={() => store.set((s) => void (s.os.volume = Math.max(0, s.os.volume - 0.1)))}>−</button><span>Volume {Math.round(volume * 100)}%</span><button aria-label="Volume up" onClick={() => { store.set((s) => void (s.os.volume = Math.min(1, s.os.volume + 0.1))); sfx('check') }}>+</button></div>
          <button onClick={() => { session.set((s) => void (s.vantaOn = false)); toRoom() }}>Turn off VANTA</button>
          <p>Saves are shared with Horizon OS and Pixel Go. Any standard controller works: connect it and press a button.</p>
        </section>
      )}
    </div>
  )
}
