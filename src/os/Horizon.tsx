import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { sfx } from '../core/audio'
import { canPause, toggle } from '../core/media'
import { childrenOf, importFiles, trashNode } from '../core/files'
import { session, store, type AppId, type Win } from '../core/store'
import { clockText } from '../core/time'
import { wallpaperCanvas } from '../room/wallpapers'
import { openFile } from './apps/open'
import { Glyph, Icon } from './icons'
import { APPS, SYSTEM } from './registry'
import { area, BAR, closeWin, focusWin, frontWin, isSmall, leaveDesk, minWin, openApp, place, snap, taskClick, toggleMax, uninstall, zoneAt, zoneRect, type Zone } from './wm'

export function useNow(ms = 1000) {
  const [now, set] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => set(new Date()), ms); return () => clearInterval(t) }, [ms])
  return now
}

export function Wallpaper({ id, w = 384 }: { id: string; w?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const h = Math.round((w * 9) / 16)
  useEffect(() => { ref.current!.getContext('2d')!.drawImage(wallpaperCanvas(id, w, h), 0, 0) }, [id, w, h])
  return <canvas ref={ref} width={w} height={h} aria-hidden="true" />
}

const HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

function Window({ win, front, onZone }: { win: Win; front: boolean; onZone: (z: Zone | null) => void }) {
  const app = APPS[win.app]
  const small = isSmall()
  const full = win.max || small
  const View = app.view

  const track = (e: React.PointerEvent, move: (dx: number, dy: number, m: PointerEvent) => void, done?: (m: PointerEvent) => void) => {
    const t = e.currentTarget as HTMLElement
    const [sx, sy] = [e.clientX, e.clientY]
    t.setPointerCapture(e.pointerId)
    // Embedded pages would otherwise swallow the pointer mid-drag.
    document.body.classList.add('dragging')
    t.onpointermove = (m) => move(m.clientX - sx, m.clientY - sy, m)
    t.onpointerup = t.onpointercancel = (m) => {
      t.onpointermove = t.onpointerup = t.onpointercancel = null
      document.body.classList.remove('dragging')
      if (m.type === 'pointerup') { move(m.clientX - sx, m.clientY - sy, m); done?.(m) }
      onZone(null)
    }
  }

  const startMove = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button') || small || e.button) return
    const a = area()
    let from = { x: win.x, y: win.y, w: win.w, h: win.h }
    let loose = !win.max && !win.restore
    let zone: Zone | null = null
    track(e, (dx, dy, m) => {
      if (!loose) {
        if (Math.hypot(dx, dy) < 8) return
        // Pull a snapped or maximized window off: back to its own size, under the pointer.
        const size = win.restore ?? { w: win.w, h: win.h }
        const wide = win.max ? a.w : win.w
        const grab = (e.clientX - (win.max ? 0 : win.x)) / wide
        from = { ...size, x: e.clientX - size.w * grab, y: win.max ? 0 : win.y }
        loose = true
      }
      zone = zoneAt(m.clientX, m.clientY, a.w, a.h)
      onZone(zone)
      place(win.id, { ...from, max: false, restore: undefined, x: Math.round(Math.max(90 - from.w, Math.min(a.w - 90, from.x + dx))), y: Math.round(Math.max(0, Math.min(a.h - 36, from.y + dy))) })
    }, () => { if (zone) { place(win.id, { ...from, restore: undefined }); snap(win.id, zone) } })
  }

  const startSize = (dir: string) => (e: React.PointerEvent) => {
    const f = { ...win }
    const a = area()
    const [mw, mh] = [280, 220]
    track(e, (dx, dy) => {
      const r = { x: f.x, y: f.y, w: f.w, h: f.h, restore: undefined }
      if (dir.includes('e')) r.w = Math.max(mw, Math.min(a.w - f.x, f.w + dx))
      if (dir.includes('s')) r.h = Math.max(mh, Math.min(a.h - f.y, f.h + dy))
      if (dir.includes('w')) { r.w = Math.max(mw, Math.min(f.x + f.w, f.w - dx)); r.x = f.x + f.w - r.w }
      if (dir.includes('n')) { r.h = Math.max(mh, Math.min(f.y + f.h, f.h - dy)); r.y = f.y + f.h - r.h }
      place(win.id, r)
    })
  }

  return (
    <section className={`win ${front ? 'front' : ''} ${full ? 'full' : ''} ${win.min ? 'minimized' : ''}`} aria-label={app.name} inert={win.min}
      style={full ? { zIndex: win.z } : { left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z }}
      onPointerDownCapture={() => focusWin(win.id)}>
      <header onPointerDown={startMove} onDoubleClick={(e) => !(e.target as HTMLElement).closest('button') && toggleMax(win.id)}>
        <Icon name={win.app} size={16} />
        <h2>{app.name}</h2>
        <button onClick={() => minWin(win.id)} aria-label="Minimize"><Glyph name="min" /></button>
        {!small && <button onClick={() => toggleMax(win.id)} aria-label={win.max ? 'Restore' : 'Maximize'}><Glyph name={win.max ? 'restore' : 'max'} /></button>}
        <button className="close" onClick={() => closeWin(win.id)} aria-label={`Close ${app.name}`}><Glyph name="close" /></button>
      </header>
      <div className={`win-body ${app.flush ? 'flush' : ''}`}><View arg={win.arg} front={front && !win.min} id={win.id} /></div>
      {!full && HANDLES.map((d) => <i key={d} className={`grip ${d}`} onPointerDown={startSize(d)} />)}
    </section>
  )
}

interface MenuItem { label: string; run: () => void }
type Menu = { x: number; y: number; items: MenuItem[] } | null

export function ContextMenu({ menu, close }: { menu: Menu; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.querySelector('button')?.focus() }, [menu])
  if (!menu) return null
  return (
    <div className="menu-shade" onPointerDown={close} onContextMenu={(e) => { e.preventDefault(); close() }}>
      <div ref={ref} className="menu" role="menu" style={{ left: Math.min(menu.x, innerWidth - 220), top: Math.min(menu.y, innerHeight - menu.items.length * 36 - 24) }}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.stopPropagation(); close() }
          const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
          if (!step) return
          e.preventDefault()
          const all = [...e.currentTarget.querySelectorAll('button')]
          all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length].focus()
        }}>
        {menu.items.map((i) => <button key={i.label} role="menuitem" onClick={() => { close(); i.run() }}>{i.label}</button>)}
      </div>
    </div>
  )
}

const flip = (list: AppId[], a: AppId) => { const i = list.indexOf(a); if (i < 0) list.push(a); else list.splice(i, 1) }
export function appMenu(a: AppId): MenuItem[] {
  const { pinned, desktop } = store.get().os
  return [
    { label: 'Open', run: () => openApp(a) },
    { label: pinned.includes(a) ? 'Unpin from taskbar' : 'Pin to taskbar', run: () => store.set((s) => flip(s.os.pinned, a)) },
    { label: desktop.includes(a) ? 'Remove from desktop' : 'Add to desktop', run: () => store.set((s) => flip(s.os.desktop, a)) },
    ...(SYSTEM.includes(a) ? [] : [{ label: 'Uninstall', run: () => uninstall(a) }]),
  ]
}

function StartMenu({ close, power, onMenu }: { close: () => void; power: (restart: boolean) => void; onMenu: (m: Menu) => void }) {
  const [q, setQ] = useState('')
  const installed = store.use((s) => s.os.installed)
  const files = store.use((s) => s.files)
  const match = (n: string) => n.toLowerCase().includes(q.trim().toLowerCase())
  const apps = [...SYSTEM, ...installed].filter((a) => match(APPS[a].name)).sort((a, b) => APPS[a].name.localeCompare(APPS[b].name))
  const found = q.trim() ? files.filter((f) => !f.trashed && match(f.name)).slice(0, 5) : []
  const go = (f: () => void) => { close(); f() }
  return (
    <div className="start" role="dialog" aria-label="Start">
      <form onSubmit={(e) => { e.preventDefault(); if (apps[0]) go(() => openApp(apps[0])); else if (found[0]) go(() => openFile(found[0])) }}>
        <input autoFocus={!isSmall()} type="search" placeholder="Search apps and files" aria-label="Search apps and files" value={q} onChange={(e) => setQ(e.target.value)} />
      </form>
      <div className="start-apps">
        {apps.map((a) => (
          <button key={a} onClick={() => go(() => openApp(a))} onContextMenu={(e) => { e.preventDefault(); onMenu({ x: e.clientX, y: e.clientY, items: appMenu(a) }) }}>
            <Icon name={a} size={36} /><span>{APPS[a].name}</span>
          </button>
        ))}
        {!apps.length && !found.length && <p className="muted">Nothing matches "{q}".</p>}
      </div>
      {found.length > 0 && <div className="start-files">{found.map((f) => <button key={f.id} onClick={() => go(() => openFile(f))}><Icon name={f.kind} size={20} />{f.name}</button>)}</div>}
      <footer>
        <button onClick={leaveDesk}><Glyph name="door" /> Back to the room</button>
        <button onClick={() => power(true)}><Glyph name="reload" /> Restart</button>
        <button onClick={() => power(false)}><Glyph name="power" /> Shut down</button>
      </footer>
    </div>
  )
}

function QuickSettings() {
  const os = store.use((s) => s.os)
  const room = store.use((s) => s.room)
  const { track, playing } = session.use((s) => s)
  const tile = (label: string, on: boolean, run: (s: ReturnType<typeof store.get>) => void) =>
    <button className="tile" aria-pressed={on} onClick={() => store.set(run)}>{label}</button>
  return (
    <div className="flyout" role="dialog" aria-label="Quick settings">
      <div className="tiles">
        {tile('Dark theme', os.dark, (s) => void (s.os.dark = !s.os.dark))}
        {tile('Night light', os.nightLight, (s) => void (s.os.nightLight = !s.os.nightLight))}
        {tile('Do not disturb', os.dnd, (s) => void (s.os.dnd = !s.os.dnd))}
        {tile('Room LEDs', room.ledOn, (s) => void (s.room.ledOn = !s.room.ledOn))}
        {tile('Rain sound', room.ambience.rain > 0, (s) => void (s.room.ambience.rain = s.room.ambience.rain ? 0 : 0.5))}
        {tile('Rain outside', room.rain, (s) => void (s.room.rain = !s.room.rain))}
      </div>
      <label className="slider"><span>Volume</span><input type="range" min="0" max="1" step="0.01" value={os.volume} onChange={(e) => store.set((s) => void (s.os.volume = +e.target.value))} /></label>
      <label className="slider"><span>Brightness</span><input type="range" min="0.4" max="1" step="0.01" value={os.brightness} onChange={(e) => store.set((s) => void (s.os.brightness = +e.target.value))} /></label>
      <div className="quick-music">
        <span>{track ? track.title : 'Nothing playing'}</span>
        {(!track || canPause(track)) && <button className="btn" onClick={toggle}>{playing ? 'Pause' : 'Play'}</button>}
      </div>
    </div>
  )
}

function Notifications() {
  const notices = session.use((s) => s.notices)
  return (
    <div className="flyout" role="dialog" aria-label="Notifications">
      <header><h2>Notifications</h2>{notices.length > 0 && <button className="btn" onClick={() => session.set((s) => void (s.notices = []))}>Clear all</button>}</header>
      {!notices.length && <p className="muted">You're all caught up. Timers and calendar reminders appear here.</p>}
      {notices.map((n) => (
        <article key={n.id}>
          <div><strong>{n.title}</strong>{n.body && <p>{n.body}</p>}<time>{clockText(new Date(n.at))}</time></div>
          <button aria-label={`Dismiss ${n.title}`} onClick={() => session.set((s) => void (s.notices = s.notices.filter((x) => x.id !== n.id)))}><Glyph name="close" size={14} /></button>
        </article>
      ))}
    </div>
  )
}

function Taskbar({ panel, setPanel, onMenu }: { panel: string; setPanel: (p: string) => void; onMenu: (m: Menu) => void }) {
  const pinned = store.use((s) => s.os.pinned)
  const volume = store.use((s) => s.os.volume)
  const windows = session.use((s) => s.windows)
  const count = session.use((s) => s.notices.length)
  const now = useNow()
  const apps = [...new Set([...pinned, ...windows.map((w) => w.app)])]
  const front = frontWin()
  const flipPanel = (p: string) => setPanel(panel === p ? '' : p)
  return (
    <div className="taskbar" role="toolbar" aria-label="Taskbar">
      <div className="task-apps">
        <button className="start-btn" aria-label="Start" aria-expanded={panel === 'start'} onClick={() => flipPanel('start')}>
          <svg width="26" height="26" viewBox="0 0 13 13" shapeRendering="crispEdges" aria-hidden="true"><path fill="var(--accent)" d="M4 2h5v1h1v1h1v3H2V4h1V3h1z" /><path fill="currentColor" d="M0 8h13v1H0zM2 10h9v1H2z" /></svg>
        </button>
        {apps.map((a) => {
          const open = windows.some((w) => w.app === a)
          return (
            <button key={a} aria-label={APPS[a].name} title={APPS[a].name} className={`${open ? 'open' : ''} ${front?.app === a ? 'front' : ''}`}
              onClick={() => { setPanel(''); taskClick(a) }}
              onContextMenu={(e) => {
                e.preventDefault()
                onMenu({ x: e.clientX, y: e.clientY, items: [...appMenu(a), ...(open ? [{ label: 'Close window', run: () => windows.filter((w) => w.app === a).forEach((w) => closeWin(w.id)) }] : [])] })
              }}><Icon name={a} size={26} /></button>
          )
        })}
      </div>
      <div className="task-tray">
        <button aria-label="Quick settings" aria-expanded={panel === 'quick'} onClick={() => flipPanel('quick')}><Glyph name={volume ? 'sound' : 'mute'} /></button>
        <button className="clock" aria-label={`Notifications, ${count} waiting`} aria-expanded={panel === 'notices'} onClick={() => flipPanel('notices')}>
          <span>{clockText(now)}<br /><small>{now.toLocaleDateString([], { month: 'short', day: 'numeric' })}</small></span>
          <Glyph name="bell" fill={count > 0} />
        </button>
        <button className="leave" aria-label="Back to the room" title="Back to the room" onClick={leaveDesk}><Glyph name="door" size={18} /> Exit</button>
      </div>
    </div>
  )
}

export function Horizon() {
  const os = store.use((s) => s.os)
  const files = store.use((s) => s.files)
  const windows = session.use((s) => s.windows)
  const [phase, setPhase] = useState<'boot' | 'on' | 'down'>(os.poweredOn ? 'on' : 'boot')
  const [panel, setPanel] = useState('')
  const [zone, setZone] = useState<Zone | null>(null)
  const [menu, setMenu] = useState<Menu>(null)
  const front = frontWin()

  useEffect(() => {
    if (phase !== 'boot') return
    sfx('boot')
    const t = setTimeout(() => { store.set((s) => void (s.os.poweredOn = true)); setPhase('on') }, 2100)
    return () => clearTimeout(t)
  }, [phase])

  const power = (restart: boolean) => {
    setPanel('')
    setPhase('down')
    setTimeout(() => {
      session.set((s) => void (s.windows = []))
      store.set((s) => void (s.os.poweredOn = false))
      if (restart) setPhase('boot')
      else leaveDesk()
    }, 1100)
  }

  // Ctrl+Alt+arrows arrange the front window; plain dragging does the same with a pointer.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanel('')
      if (!e.ctrlKey || !e.altKey) return
      const w = frontWin()
      const z = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'max' } as Record<string, Zone>)[e.key]
      if (w && z) { e.preventDefault(); snap(w.id, z) }
      if (w && e.key === 'ArrowDown') { e.preventDefault(); if (w.max) toggleMax(w.id); else minWin(w.id) }
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])

  // Bring windows back on screen when the browser shrinks.
  useEffect(() => {
    const fit = () => {
      const a = area()
      session.set((s) => s.windows.forEach((w) => { w.w = Math.min(w.w, a.w); w.h = Math.min(w.h, a.h); w.x = Math.max(0, Math.min(w.x, a.w - w.w)); w.y = Math.max(0, Math.min(w.y, a.h - w.h)) }))
    }
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])

  const style = { '--accent': os.accent, '--bar': `${BAR}px` } as CSSProperties
  if (phase !== 'on') return (
    <div className={`horizon boot ${phase}`} style={style} role="status" aria-label={phase === 'boot' ? 'Starting Horizon OS' : 'Shutting down'}>
      <div className="boot-sun" /><div className="boot-line" /><p>{phase === 'boot' ? 'Horizon OS' : 'Good night'}</p>
    </div>
  )

  const r = zone && zoneRect(zone, area().w, area().h)
  return (
    <div className={`horizon ${os.dark ? 'dark' : 'light'}`} style={{ ...style, filter: `brightness(${os.brightness})${os.nightLight ? ' sepia(.32) saturate(1.15)' : ''}` }}>
      <div className="wallpaper"><Wallpaper id={os.wallpaper} /></div>
      <div className="desktop" onPointerDown={() => setPanel('')}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); void importFiles(e.dataTransfer.files, 'desktop') }}
        onContextMenu={(e) => {
          if (e.target !== e.currentTarget) return
          e.preventDefault()
          setMenu({ x: e.clientX, y: e.clientY, items: [
            { label: 'Change wallpaper', run: () => openApp('settings', 'look') },
            { label: 'Open Desktop folder', run: () => openApp('files', 'desktop') },
            { label: 'Decorate the room', run: () => openApp(os.installed.includes('designer') ? 'designer' : 'store') },
          ] })
        }}>
        {os.desktop.map((a) => (
          <button key={a} className="shortcut" onClick={() => openApp(a)} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, items: appMenu(a) }) }}>
            <Icon name={a} size={48} /><span>{APPS[a].name}</span>
          </button>
        ))}
        {childrenOf(files, 'desktop').map((f) => (
          <button key={f.id} className="shortcut" onClick={() => openFile(f)} onContextMenu={(e) => {
            e.preventDefault()
            setMenu({ x: e.clientX, y: e.clientY, items: [{ label: 'Open', run: () => openFile(f) }, { label: 'Delete', run: () => trashNode(f.id) }] })
          }}>
            <Icon name={f.kind} size={48} /><span>{f.name}</span>
          </button>
        ))}
      </div>
      {r && <div className="snap-preview" style={{ left: r.x + 8, top: r.y + 8, width: r.w - 16, height: r.h - 16 }} />}
      {windows.map((w) => <Window key={w.id} win={w} front={front?.id === w.id} onZone={setZone} />)}
      {panel && <div className="panel-shade" onPointerDown={() => setPanel('')} />}
      {panel === 'start' && <StartMenu close={() => setPanel('')} power={power} onMenu={setMenu} />}
      {panel === 'quick' && <QuickSettings />}
      {panel === 'notices' && <Notifications />}
      <Taskbar panel={panel} setPanel={setPanel} onMenu={setMenu} />
      <ContextMenu menu={menu} close={() => setMenu(null)} />
    </div>
  )
}
