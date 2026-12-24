import { useEffect, useState } from 'react'
import { store, uid } from '../../core/store'
import { clockText, dateKey } from '../../core/time'
import { Glyph } from '../icons'
import { useNow } from '../Horizon'

export function CalendarApp() {
  const events = store.use((s) => s.events)
  const today = dateKey(useNow(30_000))
  const [day, setDay] = useState(today)
  const [[y, m], setMonth] = useState(() => { const d = new Date(); return [d.getFullYear(), d.getMonth()] })
  const shift = (by: number) => { const d = new Date(y, m + by, 1); setMonth([d.getFullYear(), d.getMonth()]) }
  const first = new Date(y, m, 1)
  const cells = Array.from({ length: 42 }, (_, i) => new Date(y, m, 1 - first.getDay() + i))
  const mine = events.filter((e) => e.date === day).sort((a, b) => a.time.localeCompare(b.time))
  return (
    <div className="calendar">
      <div>
        <div className="cal-head">
          <h3>{first.toLocaleDateString([], { month: 'long', year: 'numeric' })}</h3>
          <button aria-label="Previous month" onClick={() => shift(-1)}><Glyph name="back" /></button>
          <button className="btn" onClick={() => { const d = new Date(); setMonth([d.getFullYear(), d.getMonth()]); setDay(today) }}>Today</button>
          <button aria-label="Next month" onClick={() => shift(1)}><Glyph name="fwd" /></button>
        </div>
        <div className="cal-grid">
          {cells.slice(0, 7).map((d) => <span key={d.getDay()}>{d.toLocaleDateString([], { weekday: 'short' })}</span>)}
          {cells.map((d) => {
            const k = dateKey(d)
            const n = events.filter((e) => e.date === k).length
            return <button key={k} aria-pressed={k === day} aria-label={`${d.toLocaleDateString([], { dateStyle: 'full' })}${n ? `, ${n} planned` : ''}`} className={`${d.getMonth() === m ? '' : 'dim'} ${k === today ? 'today' : ''}`} onClick={() => setDay(k)}>{d.getDate()}{n > 0 && <i />}</button>
          })}
        </div>
      </div>
      <div className="cal-day">
        <h3>{new Date(`${day}T12:00`).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
        {!mine.length && <p className="muted">Nothing planned.</p>}
        <ul className="rows">{mine.map((e) => <li key={e.id}><time>{e.time ? clockText(new Date(`${e.date}T${e.time}`)) : 'All day'}</time><span>{e.title}</span><button aria-label={`Delete ${e.title}`} onClick={() => store.set((s) => void (s.events = s.events.filter((x) => x.id !== e.id)))}><Glyph name="trash" /></button></li>)}</ul>
        <form onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const title = String(f.get('title')).trim()
          if (!title) return
          const time = String(f.get('time'))
          // Something added for earlier today should not remind you at once.
          const past = !!time && new Date(`${day}T${time}`) < new Date()
          store.set((s) => void s.events.push({ id: uid(), date: day, time, title, notified: past }))
          e.currentTarget.reset()
        }}>
          <input name="title" placeholder="What's happening?" aria-label="Event" required />
          <input name="time" type="time" aria-label="Time, optional" />
          <button className="btn primary">Add event</button>
        </form>
      </div>
    </div>
  )
}

const span = (ms: number, tenths = false) => {
  const t = Math.max(0, tenths ? Math.floor(ms / 100) / 10 : Math.ceil(ms / 1000))
  const [h, m, s] = [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
  return `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${tenths ? s.toFixed(1).padStart(4, '0') : String(s).padStart(2, '0')}`
}
// Lives outside the component so closing the window does not lose a running stopwatch.
const watch = { since: 0, banked: 0 }

export function ClockApp() {
  const [tab, setTab] = useState<'Clock' | 'Timer' | 'Stopwatch'>('Clock')
  const [now, setNow] = useState(Date.now)
  const [mins, setMins] = useState('5')
  const end = store.use((s) => s.timerEnd)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), tab === 'Stopwatch' ? 100 : 500); return () => clearInterval(t) }, [tab])
  const d = new Date(now)
  const run = watch.since > 0
  const hand = (deg: number, len: number, w: number, c = 'currentColor') => <line x1="50" y1="50" x2={50 + Math.sin((deg * Math.PI) / 180) * len} y2={50 - Math.cos((deg * Math.PI) / 180) * len} stroke={c} strokeWidth={w} strokeLinecap="round" />
  return (
    <div className="clock-app">
      <div className="tabs" role="tablist">{(['Clock', 'Timer', 'Stopwatch'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'Clock' && <>
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="var(--sunk)" />{Array.from({ length: 12 }, (_, i) => <circle key={i} cx={50 + Math.sin(i * Math.PI / 6) * 40} cy={50 - Math.cos(i * Math.PI / 6) * 40} r={i % 3 ? 1 : 2} fill="currentColor" />)}
          {hand(d.getHours() * 30 + d.getMinutes() / 2, 22, 4)}{hand(d.getMinutes() * 6, 33, 3)}{hand(d.getSeconds() * 6, 36, 1.2, 'var(--accent)')}</svg>
        <p className="big">{clockText(d)}</p><p className="muted">{d.toLocaleDateString([], { dateStyle: 'full' })}</p>
      </>}
      {tab === 'Timer' && (end ? <>
        <p className="big">{span(end - now)}</p><p className="muted">It will ring anywhere in the room.</p>
        <button className="btn" onClick={() => store.set((s) => void (s.timerEnd = null))}>Cancel timer</button>
      </> : <form onSubmit={(e) => { e.preventDefault(); const n = parseFloat(mins); if (n > 0) store.set((s) => void (s.timerEnd = Date.now() + n * 60_000)) }}>
        <div className="presets">{['1', '5', '10', '25', '45'].map((n) => <button type="button" key={n} className="btn" aria-pressed={mins === n} onClick={() => setMins(n)}>{n} min</button>)}</div>
        <label>Minutes <input type="number" min="0.1" max="1440" step="any" value={mins} onChange={(e) => setMins(e.target.value)} /></label>
        <button className="btn primary">Start timer</button>
      </form>)}
      {tab === 'Stopwatch' && <>
        <p className="big">{span(watch.banked + (run ? now - watch.since : 0), true)}</p>
        <div className="presets">
          <button className="btn primary" onClick={() => { const t = Date.now(); if (run) { watch.banked += t - watch.since; watch.since = 0 } else watch.since = t; setNow(t) }}>{run ? 'Stop' : 'Start'}</button>
          <button className="btn" onClick={() => { watch.banked = 0; if (run) watch.since = Date.now(); setNow(Date.now() + Math.random() * 0.001) }}>Reset</button>
        </div>
      </>}
    </div>
  )
}
