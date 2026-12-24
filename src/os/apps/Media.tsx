import { useState } from 'react'
import { STATIONS } from '../../core/audio'
import { parseEmbed, type Track } from '../../core/embeds'
import { importFiles, pickFiles } from '../../core/files'
import { canPause, isVisual, MediaSlot, play, playlist, skip, toggle } from '../../core/media'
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
  const links = library.filter((t) => t.kind === 'embed' && t.provider !== 'YouTube')
  const embed = track?.kind === 'embed' && track.provider !== 'YouTube' ? track : null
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
        <AddLink accept={(t) => t.kind === 'embed' && t.provider !== 'YouTube'} placeholder="https://open.spotify.com/album/..." />
        <ul className="rows">{links.map((t) => <Row key={t.id} t={t} now={track?.id === t.id} onRemove={() => forget(t.id)} />)}</ul></section>
    </div>
  )
}

/** Two soundtracks at once is no fun. */
const pauseForYouTube = () => { if (session.get().playing) toggle() }

export function VideoShelf() {
  const track = session.use((s) => s.track)
  const library = store.use((s) => s.library)
  store.use((s) => s.files)
  const clips = playlist('video')
  const links = library.filter((t) => t.kind === 'embed' && t.provider === 'YouTube')
  return <>
    <div className="video-go">
      <a className="btn primary" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer" onClick={pauseForYouTube}>Open YouTube</a>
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
  const on = isVisual(track) && !(track?.kind === 'embed' && track.provider !== 'YouTube')
  return (
    <div className="media">
      <div className="screen">{on ? <MediaSlot active={front} /> : <p>Import a video to watch it here and on the bedroom TV. YouTube opens in its own tab, because it doesn't let other sites show it.</p>}</div>
      <VideoShelf />
    </div>
  )
}
