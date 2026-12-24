import { useEffect, useState } from 'react'
import { STATIONS } from '../../core/audio'
import { isFilm, parseEmbed, type Track } from '../../core/embeds'
import { importFiles, pickFiles } from '../../core/files'
import { canPause, isVisual, MediaSlot, play, playlist, skip, toggle } from '../../core/media'
import { FILMS, findFilms, NEWER, SHORTS, TUBI, tubiSearch, type Movie } from '../../core/movies'
import { notify, session, store } from '../../core/store'
import { Glyph } from '../icons'
import type { AppProps } from '../registry'

function AddLink({ accept, placeholder }: { accept: (t: Track) => boolean; placeholder: string }) {
  const [error, setError] = useState('')
  return (
    <form className="add-link" onSubmit={(e) => {
      e.preventDefault()
      const box = e.currentTarget.elements[0] as HTMLInputElement
      const t = parseEmbed(box.value)
      if (!t || !accept(t)) return setError("That link isn't one this app can play. Use the Share link of a track, album, playlist or video.")
      setError('')
      const name = (e.currentTarget.elements[1] as HTMLInputElement).value.trim()
      const named = { ...t, title: name || t.title }
      store.set((s) => { s.library = [...s.library.filter((x) => x.id !== t.id), named] })
      play(named)
      e.currentTarget.reset()
    }}>
      <input type="url" required placeholder={placeholder} aria-label="Link" />
      <input placeholder="Name (optional)" aria-label="Name" />
      <button className="btn primary">Add and play</button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

function Row({ t, now, onRemove }: { t: Track; now: boolean; onRemove?: () => void }) {
  return (
    <li className={now ? 'now' : ''}>
      <button className="row-play" onClick={() => play(t)}><Glyph name="play" fill size={14} /><span>{t.title}</span>{t.kind === 'embed' && <small>{t.provider}</small>}{t.kind === 'station' && <small>{STATIONS.find((s) => s.id === t.id)?.about}</small>}</button>
      {onRemove && <button aria-label={`Remove ${t.title}`} onClick={onRemove}><Glyph name="trash" /></button>}
    </li>
  )
}
const forget = (id: string) => store.set((s) => void (s.library = s.library.filter((t) => t.id !== id)))
const bring = async (accept: string) => {
  try { await importFiles(await pickFiles(accept)) } catch { notify("Couldn't import that", 'Browser storage may be full.') }
}

export function Transport() {
  const { track, playing } = session.use((s) => s)
  const volume = store.use((s) => s.os.volume)
  return (
    <div className="transport">
      <button aria-label="Previous" disabled={!track || track.kind === 'embed'} onClick={() => skip(-1)}><Glyph name="prev" fill /></button>
      <button className="big-play" aria-label={playing ? 'Pause' : 'Play'} disabled={!!track && !canPause(track)} onClick={toggle}><Glyph name={playing ? 'pause' : 'play'} fill size={20} /></button>
      <button aria-label="Next" disabled={!track || track.kind === 'embed'} onClick={() => skip(1)}><Glyph name="next" fill /></button>
      <div><strong>{track?.title ?? 'Nothing playing'}</strong><p className="muted">{track && !canPause(track) ? 'Use the controls inside the player.' : track ? 'Keeps playing when you leave the desk.' : 'Pick something below.'}</p></div>
      <input type="range" aria-label="Volume" min="0" max="1" step="0.01" value={volume} onChange={(e) => store.set((s) => void (s.os.volume = +e.target.value))} />
    </div>
  )
}

export function Music({ front }: AppProps) {
  const track = session.use((s) => s.track)
  const library = store.use((s) => s.library)
  store.use((s) => s.files)
  const songs = playlist('audio')
  const links = library.filter((t) => t.kind === 'embed' && !isFilm(t))
  const embed = track?.kind === 'embed' && !isFilm(track) ? track : null
  return (
    <div className="media">
      <Transport />
      {embed && <div style={{ height: embed.height }}><MediaSlot active={front} /></div>}
      <section><h3>Stations</h3><p className="muted">Composed live in your browser. The one you pick is what plays when you come back.</p>
        <ul className="rows">{STATIONS.map((s) => <Row key={s.id} t={{ id: s.id, kind: 'station', title: s.title }} now={track?.id === s.id} />)}</ul></section>
      <section><h3>Your files <button className="btn" onClick={() => bring('audio/*')}>Import music</button></h3>
        {songs.length ? <ul className="rows">{songs.map((t) => <Row key={t.id} t={t} now={track?.id === t.id} />)}</ul> : <p className="muted">Songs you import stay on this device.</p>}</section>
      <section><h3>From the web</h3>
        <p className="muted">Paste a share link from Spotify, Apple Music or SoundCloud. It plays in their official player, which may offer previews unless you are signed in there.</p>
        <AddLink accept={(t) => t.kind === 'embed' && !isFilm(t)} placeholder="https://open.spotify.com/album/..." />
        <ul className="rows">{links.map((t) => <Row key={t.id} t={t} now={track?.id === t.id} onRemove={() => forget(t.id)} />)}</ul></section>
    </div>
  )
}

function Posters({ list }: { list: Movie[] }) {
  const track = session.use((s) => s.track)
  return (
    <div className="posters">{list.map((m) => (
      <button key={m.track.id} aria-pressed={track?.id === m.track.id} onClick={(e) => { play(m.track); e.currentTarget.closest('.media, .vanta-video')?.querySelector('.screen')?.scrollIntoView({ block: 'nearest' }) }}>
        <img src={m.poster} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} /><strong>{m.title}</strong><small>{m.about}</small>
      </button>
    ))}</div>
  )
}

export function Movies() {
  const [words, setWords] = useState('')
  const [found, setFound] = useState<Movie[] | 'failed' | null>(null)
  useEffect(() => {
    if (!words) return
    const stop = new AbortController()
    findFilms(words, stop.signal).then(setFound, () => { if (!stop.signal.aborted) setFound('failed') })
    return () => stop.abort()
  }, [words])
  return (
    <section className="movies">
      <form className="add-link" onSubmit={(e) => { e.preventDefault(); const w = String(new FormData(e.currentTarget).get('q')).trim(); if (w !== words) setFound(null); setWords(w) }}>
        <input name="q" type="search" aria-label="Search free movies" placeholder="Search thousands of older free movies" autoComplete="off" /><button className="btn primary">Search</button>
      </form>
      {words && <><h3>{words} <button className="btn" onClick={() => setWords('')}>Clear search</button></h3>
        {Array.isArray(found) && found.length ? <Posters list={found} /> : <p role="status" className="muted">{found === 'failed' ? "The movie search couldn't be reached. Try again in a moment." : found ? 'No free movie by that name. Search only covers older movies; the newer ones are listed below.' : 'Searching…'}</p>}
        <a className="btn primary" href={tubiSearch(words)} target="_blank" rel="noopener noreferrer" onClick={floatTubi}>Search Tubi for {words}</a></>}
      <h3>Newer movies</h3><p className="muted">Put up free by the studios on YouTube. If one says it's unavailable, it isn't shown in your country.</p><Posters list={NEWER} />
      <h3>Big movies on Tubi</h3><p className="muted">Free with ads. Tubi doesn't let other sites play its movies, so these open in their own window on a computer, or a new tab on a phone. Its lineup changes and depends on your country.</p>
      <div className="posters">{TUBI.map((m) => <a key={m.url} href={m.url} target="_blank" rel="noopener noreferrer" onClick={floatTubi}><strong>{m.title}</strong><small>{m.about}</small></a>)}</div>
      <h3>Short films</h3><Posters list={SHORTS} />
      <h3>Old classics</h3><Posters list={FILMS} />
    </section>
  )
}

/** Two soundtracks at once is no fun. */
const pauseForSite = () => { if (session.get().playing) toggle() }
/** A window over the site, where the device has windows; phones follow the link. */
const floatTubi = (e: React.MouseEvent<HTMLAnchorElement>) => {
  pauseForSite()
  if (matchMedia('(pointer: coarse)').matches || e.ctrlKey || e.metaKey || e.shiftKey) return
  e.preventDefault()
  const [w, h] = [Math.min(1100, screen.availWidth * 0.8), Math.min(700, screen.availHeight * 0.8)].map(Math.round)
  open(e.currentTarget.href, '_blank', `popup,noopener,noreferrer,width=${w},height=${h},left=${Math.round(screenX + (outerWidth - w) / 2)},top=${Math.round(screenY + (outerHeight - h) / 2)}`)
}

export function VideoShelf() {
  const track = session.use((s) => s.track)
  const library = store.use((s) => s.library)
  store.use((s) => s.files)
  const clips = playlist('video')
  const links = library.filter(isFilm)
  return <>
    <Movies />
    <div className="video-go">
      <a className="btn primary" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer" onClick={pauseForSite}>Open YouTube</a>
      <button className="btn" onClick={() => bring('video/*')}>Import video</button>
    </div>
    <ul className="rows">
      {clips.map((t) => <Row key={t.id} t={t} now={track?.id === t.id} />)}
      {links.map((t) => <Row key={t.id} t={t} now={track?.id === t.id} onRemove={() => forget(t.id)} />)}
    </ul>
  </>
}

export function Video({ front }: AppProps) {
  const track = session.use((s) => s.track)
  const on = isVisual(track) && (track?.kind !== 'embed' || isFilm(track))
  return (
    <div className="media">
      {on && <div className="screen"><MediaSlot active={front} /></div>}
      <VideoShelf />
    </div>
  )
}
