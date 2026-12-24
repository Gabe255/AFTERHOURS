import { useState } from 'react'
import { OPTIONAL_APPS, store, type AppId, type GameId } from '../../core/store'
import { Cover } from '../../games/Cover'
import { progress } from '../../games/progress'
import { Icon } from '../icons'
import { APPS } from '../registry'
import { install, openApp, uninstall } from '../wm'

export function Store() {
  const installed = store.use((s) => s.os.installed)
  const [busy, setBusy] = useState<AppId | null>(null)
  const [tab, setTab] = useState<'All' | 'Apps' | 'Games' | 'Installed'>('All')
  const list = OPTIONAL_APPS.filter((a) => tab === 'All' || (tab === 'Installed' ? installed.includes(a) : !!APPS[a].game === (tab === 'Games')))
  return (
    <div className="store">
      <div className="tabs" role="tablist">{(['All', 'Apps', 'Games', 'Installed'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
      {!list.length && <p className="empty">Nothing installed yet. Pick something from All.</p>}
      <ul>{list.map((a) => {
        const has = installed.includes(a)
        return (
          <li key={a}>
            <Icon name={a} size={48} />
            <div><h3>{APPS[a].name}</h3><p className="muted">{APPS[a].about}</p></div>
            {has ? <><button className="btn" onClick={() => uninstall(a)}>Uninstall</button><button className="btn primary" onClick={() => openApp(a)}>Open</button></>
              : <button className="btn primary" disabled={busy !== null} onClick={() => { setBusy(a); setTimeout(() => { install(a); setBusy(null) }, 700) }}>{busy === a ? 'Installing' : 'Install'}</button>}
          </li>
        )
      })}</ul>
      <p className="muted">Uninstalling an app keeps its data, so your notes and saves are there if you come back.</p>
    </div>
  )
}

export function Library() {
  const installed = store.use((s) => s.os.installed)
  const { saves, recent } = store.use((s) => s.games)
  const games = OPTIONAL_APPS.filter((a): a is GameId => !!APPS[a].game).filter((g) => installed.includes(g))
  return (
    <div className="library">
      {!games.length && <p className="empty">No games installed. <button className="btn" onClick={() => openApp('store')}>Open App Store</button></p>}
      {games.map((g) => {
        const last = recent.find((r) => r.id === g)
        return (
          <article key={g}>
            <Cover id={g} w={200} h={112} />
            <h3>{APPS[g].name}</h3>
            <p className="muted">{progress(g, saves[g])}</p>
            {last && <p className="muted">Last played {new Date(last.at).toLocaleDateString()} on {last.device}</p>}
            <button className="btn primary" onClick={() => openApp(g)}>{saves[g] ? 'Continue' : 'Play'}</button>
          </article>
        )
      })}
    </div>
  )
}
