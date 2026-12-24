import { useEffect, useState } from 'react'
import { setAmbience, sfx } from './core/audio'
import { MediaHost, playUsual } from './core/media'
import { notify, session, store } from './core/store'
import { clockText, dateKey } from './core/time'
import { matchWeather } from './core/weather'
import { PixelGo } from './consoles/PixelGo'
import { Vanta } from './consoles/Vanta'
import { City } from './city/City'
import { Horizon } from './os/Horizon'
import { Room } from './room/Room'

/** Timers and calendar reminders go off wherever you are in the room. */
function useReminders() {
  useEffect(() => {
    const check = () => {
      const { timerEnd, events } = store.get()
      const now = new Date()
      if (timerEnd && timerEnd <= now.getTime()) {
        store.set((s) => void (s.timerEnd = null))
        notify('Timer finished')
        sfx('chime')
      }
      const today = dateKey(now)
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const due = events.filter((e) => !e.notified && e.time && e.date === today && e.time <= time)
      if (!due.length) return
      store.set((s) => void s.events.forEach((e) => { if (due.some((d) => d.id === e.id)) e.notified = true }))
      due.forEach((e) => notify(e.title, `Today at ${clockText(new Date(`${e.date}T${e.time}`))}`))
      sfx('chime')
    }
    const t = setInterval(check, 1000)
    return () => clearInterval(t)
  }, [])
}

/** Music and rain are on from the start, but browsers keep sound off until the first click or key. */
function useSound() {
  const { ambience, rain, lamps, hidden } = store.use((s) => s.room)
  const fire = lamps.stove !== false && !hidden.includes('stove') ? ambience.fire ?? 0.5 : 0
  const out = session.use((s) => s.view === 'outside')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    // On window, so a click on a play button has already chosen something by the time this runs.
    const start = () => {
      removeEventListener('click', start)
      removeEventListener('keydown', start)
      setReady(true)
      if (!session.get().track) playUsual()
    }
    addEventListener('click', start)
    addEventListener('keydown', start)
    return () => { removeEventListener('click', start); removeEventListener('keydown', start) }
  }, [])
  useEffect(() => {
    if (!ready) return
    setAmbience('rain', rain ? Math.min(1, ambience.rain * (out ? 1.4 : 1)) : 0)
    setAmbience('hum', out ? Math.max(0.3, ambience.hum) : ambience.hum)
    setAmbience('fire', out ? 0 : fire)
  }, [ready, rain, ambience, fire, out])
}

function useWeather() {
  const on = store.use((s) => s.room.liveWeather)
  useEffect(() => {
    if (!on) return
    let told = false
    const go = () => matchWeather().then(() => { told = false }, () => {
      if (!told) notify("Couldn't check your weather", 'AFTERHOURS needs your location and a connection for that. It will try again in 15 minutes.')
      told = true
    })
    void go()
    const t = setInterval(go, 900_000)
    return () => clearInterval(t)
  }, [on])
}

function Toast() {
  const id = session.use((s) => s.toast)
  const n = session.use((s) => s.notices.find((x) => x.id === id))
  return (
    <div className="toast-area" role="status">
      {n && <button className="toast" onClick={() => session.set((s) => void (s.toast = null))}><strong>{n.title}</strong>{n.body && <span>{n.body}</span>}</button>}
    </div>
  )
}

/** Some hosts forbid showing other sites inside the page; say so instead of leaving a blank box. */
function useBlockedEmbeds() {
  useEffect(() => {
    const on = (e: SecurityPolicyViolationEvent) => {
      if (/^(frame|child)-src/.test(e.effectiveDirective)) notify("Other websites can't load here", 'The place hosting this copy of AFTERHOURS blocks them. Open the link outside instead.')
    }
    document.addEventListener('securitypolicyviolation', on)
    return () => document.removeEventListener('securitypolicyviolation', on)
  }, [])
}

export function App() {
  const view = session.use((s) => s.view)
  const storageOk = session.use((s) => s.storageOk)
  useReminders()
  useSound()
  useWeather()
  useBlockedEmbeds()
  return (
    <>
      {view === 'room' && <Room />}
      {view === 'computer' && <Horizon />}
      {view === 'vanta' && <Vanta />}
      {view === 'go' && <PixelGo />}
      {view === 'outside' && <City />}
      <MediaHost />
      <Toast />
      {!storageOk && <p className="storage-warning" role="alert">This browser is not letting AFTERHOURS save. Changes will be lost when you close the tab.</p>}
    </>
  )
}
