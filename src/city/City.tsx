import { useEffect, useState } from 'react'
import { sfx, STATIONS, type Sfx } from '../core/audio'
import { isFilm } from '../core/embeds'
import { MediaSlot, play, skip, toggle } from '../core/media'
import { session, store, type GameId } from '../core/store'
import { daylight, roomHour } from '../core/time'
import { GameView } from '../games/GameView'
import { Movies } from '../os/apps/Media'
import { cover } from '../games/covers'
import { Book } from '../room/Room'
import { Diorama } from './Diorama'
import { SCREEN } from './kit'
import { FILM, LINES, SCENES, type PlaceId } from './scenes'

// The cinema shows what is on: a film's own pixels are off limits, so the screen glows with moving color instead.
SCENES.cinema.screens = { [SCREEN]: { ...FILM, paint(g, t) {
  if (!isFilm(session.get().track)) return cover(g, 'skybound', FILM.w, FILM.h, t)
  for (let y = 0; y < FILM.h; y += 4) for (let x = 0; x < FILM.w; x += 4) { g.fillStyle = ['#3a2f68', '#5b4a86', '#b0607c', '#e08a78', '#f2b56b'][Math.floor(((Math.sin(x * 0.06 + t * 0.8) + Math.sin(y * 0.12 - t * 0.6) + 2) / 4) * 4.99)]; g.fillRect(x, y, 4, 4) }
} } }

/** Out of town and back in: which place you were in last. */
let last: PlaceId = 'town'
const turns: Record<string, number> = {}

export function City() {
  const [place, setPlace] = useState<PlaceId>(last)
  const [game, setGame] = useState<GameId | null>(null)
  const [book, setBook] = useState('')
  const [film, setFilm] = useState(false)
  const [said, setSaid] = useState<{ text: string; x: number; y: number } | null>(null)
  const [focus, setFocus] = useState<{ act: string; n: number }>()
  const track = session.use((s) => s.track)
  const playing = session.use((s) => s.playing)
  const rain = store.use((s) => s.room.rain)
  const scene = SCENES[place]
  const busy = !!game || !!book || film
  useEffect(() => { if (said) { const t = setTimeout(() => setSaid(null), 3200); return () => clearTimeout(t) } }, [said])

  const go = (to: PlaceId) => { sfx('door'); last = to; setSaid(null); setFocus(undefined); setPlace(to) }
  const home = () => { sfx('door'); last = 'town'; session.set((s) => void (s.view = 'room')) }
  const onPick = (act: string, at: { x: number; y: number }) => {
    const say = (text: string) => setSaid({ text, x: Math.max(120, Math.min(innerWidth - 120, at.x)), y: Math.max(74, at.y) })
    const [what, a, b] = act.split(':')
    if (what === 'to') go(a as PlaceId)
    else if (what === 'home') home()
    else if (what === 'game') { sfx('chime'); setGame(a as GameId) }
    else if (what === 'book') { sfx('page'); setBook(a) }
    else if (what === 'movies') { sfx('switch'); setFilm(true) }
    else if (what === 'skip') { sfx('switch'); skip(1); say(`♪ ${session.get().track?.title ?? 'Something new'}`) }
    else if (what === 'toggle') { toggle(); say(session.get().playing ? 'The needle drops.' : 'The needle lifts.') }
    else if (what === 'station') { const s = STATIONS.find((x) => x.id === a)!; sfx('page'); play({ id: s.id, kind: 'station', title: s.title }); say(`♪ ${s.title}. ${s.about}.`) }
    else if (what === 'time') { sfx('chime'); store.set((s) => void (s.room.time = daylight(roomHour(s.room.time)) > 0.3 ? 'night' : 'day')); say('The bus takes its time. So does the sky.') }
    else if (what === 'say') { sfx(a as Sfx); turns[b] = ((turns[b] ?? -1) + 1) % LINES[b].length; say(LINES[b][turns[b]]) }
  }
  const seen = new Set<string>()
  const list = scene.things.filter((t) => !seen.has(t.act) && seen.add(t.act))

  return (
    <main className="room city">
      <Diorama key={place} scene={scene} onPick={onPick} active={!busy} focus={focus} />
      {!busy && <h1 className="wordmark">{scene.name}</h1>}
      {said && !busy && <div className="room-said" role="status" style={{ left: said.x, top: said.y }}>{said.text}</div>}
      {!busy && (
        <nav className="hud" aria-label="Outside">
          <div className="hud-group">
            {place !== 'town' && <button onClick={() => go('town')}>Back to town</button>}
            <button onClick={home}>Go home</button>
            <select aria-label={place === 'town' ? 'Walk to' : 'Things to do'} value="" onChange={(e) => setFocus({ act: e.target.value, n: Date.now() })}>
              <option value="" disabled>{place === 'town' ? 'Walk to' : 'Things to do'}</option>
              {list.map((t) => <option key={t.id} value={t.act}>{place === 'town' ? t.name : t.hint}</option>)}
            </select>
          </div>
          <div className="hud-group">
            <button aria-pressed={rain} onClick={() => store.set((s) => { s.room.rain = !s.room.rain; s.room.liveWeather = false })}>Rain</button>
            <button aria-pressed={playing} onClick={toggle}>{playing ? 'Pause music' : 'Play music'}</button>
          </div>
        </nav>
      )}
      {game && <div className="city-game"><GameView game={game} device="Outside" active exit={() => setGame(null)} /></div>}
      {book && <Book id={book} close={() => { sfx('page'); setBook('') }} />}
      {film && (
        <div className="cinema" role="dialog" aria-label="Pick a movie" onKeyDown={(e) => e.key === 'Escape' && setFilm(false)}>
          <header><h2>{isFilm(track) ? track!.title : 'What are we watching?'}</h2><button autoFocus onClick={() => setFilm(false)}>Back to the lobby</button></header>
          {isFilm(track) && <div className="screen"><MediaSlot /></div>}
          <div className="media"><Movies /></div>
        </div>
      )}
    </main>
  )
}
