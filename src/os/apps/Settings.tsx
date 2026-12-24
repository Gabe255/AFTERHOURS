import { useState } from 'react'
import { wipe } from '../../core/db'
import { store, type TimeMode } from '../../core/store'
import { WALLPAPERS } from '../../room/wallpapers'
import { Wallpaper } from '../Horizon'
import { Icon } from '../icons'
import { APPS, type AppProps } from '../registry'
import { openApp, uninstall } from '../wm'

const ACCENTS = [['#f2b56b', 'Lamp'], ['#ee8aa4', 'Rose'], ['#8fa8f0', 'Moon'], ['#74c9a8', 'Fern'], ['#b48ae6', 'Violet']]
const PAGES = { look: 'Look', sound: 'Sound', room: 'Room and time', apps: 'Apps', accounts: 'Accounts', data: 'Your data', about: 'About' }
type Page = keyof typeof PAGES
const TIMES: [TimeMode, string][] = [['live', 'Follow my clock'], ['cycle', 'Fast days, one every 12 minutes'], ['day', 'Always day'], ['dusk', 'Always dusk'], ['night', 'Always night']]

const Switch = ({ label, on, set }: { label: string; on: boolean; set: () => void }) => <label className="switch"><span>{label}</span><input type="checkbox" role="switch" checked={on} onChange={set} /></label>
const Slide = ({ label, value, set, min = 0 }: { label: string; value: number; set: (n: number) => void; min?: number }) => <label className="slider"><span>{label}</span><input type="range" min={min} max="1" step="0.01" value={value} onChange={(e) => set(+e.target.value)} /></label>

export function Settings({ arg }: AppProps) {
  const [page, setPage] = useState<Page>((arg as Page) ?? 'look')
  const { os, room, games } = store.use((s) => s)
  const [sure, setSure] = useState(false)
  return (
    <div className="settings">
      <nav aria-label="Settings">{(Object.keys(PAGES) as Page[]).map((p) => <button key={p} aria-current={p === page} onClick={() => setPage(p)}>{PAGES[p]}</button>)}</nav>
      <div>
        <h3>{PAGES[page]}</h3>
        {page === 'look' && <>
          <div className="wallpapers">{Object.entries(WALLPAPERS).map(([id, w]) => <button key={id} aria-pressed={os.wallpaper === id} onClick={() => store.set((s) => void (s.os.wallpaper = id))}><Wallpaper id={id} w={128} />{w.name}</button>)}</div>
          <p className="muted">Your wallpaper also shows on the monitor in the bedroom.</p>
          <fieldset className="swatches"><legend>Accent</legend>{ACCENTS.map(([c, n]) => <button key={c} aria-label={n} title={n} aria-pressed={os.accent === c} style={{ background: c }} onClick={() => store.set((s) => void (s.os.accent = c))} />)}</fieldset>
          <Switch label="Dark theme" on={os.dark} set={() => store.set((s) => void (s.os.dark = !s.os.dark))} />
          <Switch label="Night light" on={os.nightLight} set={() => store.set((s) => void (s.os.nightLight = !s.os.nightLight))} />
          <Slide label="Brightness" min={0.4} value={os.brightness} set={(n) => store.set((s) => void (s.os.brightness = n))} />
        </>}
        {page === 'sound' && <>
          <Slide label="Volume" value={os.volume} set={(n) => store.set((s) => void (s.os.volume = n))} />
          <Slide label="Rain" value={room.ambience.rain} set={(n) => store.set((s) => void (s.room.ambience.rain = n))} />
          <Slide label="Computer hum" value={room.ambience.hum} set={(n) => store.set((s) => void (s.room.ambience.hum = n))} />
          <Switch label="Game sounds" on={games.sound} set={() => store.set((s) => void (s.games.sound = !s.games.sound))} />
          <Switch label="Do not disturb" on={os.dnd} set={() => store.set((s) => void (s.os.dnd = !s.os.dnd))} />
        </>}
        {page === 'room' && <>
          <fieldset className="radios"><legend>Time of day</legend>{TIMES.map(([t, n]) => <label key={t}><input type="radio" name="time" checked={room.time === t} onChange={() => store.set((s) => void (s.room.time = t))} /> {n}</label>)}</fieldset>
          <Switch label="Rain outside" on={room.rain} set={() => store.set((s) => void (s.room.rain = !s.room.rain))} />
          <button className="btn" onClick={() => openApp(os.installed.includes('designer') ? 'designer' : 'store')}>Open Room Designer</button>
        </>}
        {page === 'apps' && <ul className="rows">{os.installed.map((a) => <li key={a}><Icon name={a} /><span>{APPS[a].name}</span><button className="btn" onClick={() => uninstall(a)}>Uninstall</button></li>)}{!os.installed.length && <li>No extra apps installed.</li>}</ul>}
        {page === 'accounts' && <>
          <p>YouTube, Spotify, Apple Music and SoundCloud links play in each service's official player. No account is needed here, and AFTERHOURS never asks for those passwords.</p>
          <p>Signing in to browse your own playlists is not available in this version. Each service requires the site owner to register for developer credentials first.</p>
        </>}
        {page === 'data' && <>
          <p>Everything is kept in this browser on this device. Clearing the browser's site data erases it.</p>
          {sure ? <div className="confirm"><p>This erases your files, notes, saves and room. It can't be undone.</p><button className="btn danger" onClick={async () => { await wipe(); location.reload() }}>Erase everything</button><button className="btn" onClick={() => setSure(false)}>Keep my data</button></div>
            : <button className="btn" onClick={() => setSure(true)}>Erase everything…</button>}
        </>}
        {page === 'about' && <><p>Horizon OS 1.0, part of AFTERHOURS.</p><p className="muted">Arrange windows by dragging them to a screen edge, or press Ctrl+Alt with an arrow key.</p></>}
      </div>
    </div>
  )
}
