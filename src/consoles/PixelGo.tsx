import { useEffect, useRef, useState } from 'react'
import { sfx } from '../core/audio'
import { session, store, type GameId } from '../core/store'
import { clockText } from '../core/time'
import { Cover } from '../games/Cover'
import { GameView } from '../games/GameView'
import { progress } from '../games/progress'
import { DPad, PadButton } from '../games/TouchPad'
import { useNow } from '../os/Horizon'
import { install } from '../os/wm'
import { ALL_GAMES, GAME_INFO, toRoom } from './Vanta'
import { usePadNav } from './usePadNav'

export function PixelGo() {
  const [boot, setBoot] = useState(!session.get().goOn)
  const [playing, setPlaying] = useState<GameId | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const installed = store.use((s) => s.os.installed)
  const saves = store.use((s) => s.games.saves)
  const now = useNow(10_000)
  usePadNav(ref, !boot && !playing, toRoom)
  useEffect(() => {
    if (!boot) return
    const t = [setTimeout(() => sfx('go'), 900), setTimeout(() => { session.set((s) => void (s.goOn = true)); setBoot(false) }, 1700)]
    return () => t.forEach(clearTimeout)
  }, [boot])
  return (
    <div className="go-table">
      <button className="go-back" onClick={toRoom}>Put it down</button>
      <div className="go">
        <div className="go-side left"><DPad /><PadButton b="start" label="Menu" className="small" /></div>
        <div className="go-glass"><div className="go-screen">
          {boot ? <div className="go-boot" role="status" aria-label="Starting Pixel Go"><i /><p>Pixel Go</p></div>
            : playing ? <GameView game={playing} device="Pixel Go" active pads={false} exit={() => setPlaying(null)} />
            : <div className="go-home" ref={ref}>
                <header><span>Pixel Go</span><time>{clockText(now)}</time></header>
                <div>{ALL_GAMES.map((g) => (
                  <button key={g} onClick={() => (installed.includes(g) ? setPlaying(g) : install(g))}>
                    <Cover id={g} w={120} h={76} /><strong>{GAME_INFO[g].name}</strong><span>{installed.includes(g) ? progress(g, saves[g]) : 'Tap to install'}</span>
                  </button>
                ))}</div>
              </div>}
        </div><p className="go-name"><i className={boot ? '' : 'on'} />PIXEL GO</p></div>
        <div className="go-side right"><div className="go-ab"><PadButton b="b" label="B" /><PadButton b="a" label="A" /></div><div className="go-grille" aria-hidden="true" /></div>
      </div>
    </div>
  )
}
