import { useState } from 'react'
import { fullSearch, resolveAddress, type Destination } from '../../core/embeds'
import { store } from '../../core/store'
import { Glyph } from '../icons'
import { Results } from './Results'

interface Tab { id: number; trail: (Destination | null)[]; at: number; loads: number }
let nextId = 1
const blank = (): Tab => ({ id: nextId++, trail: [null], at: 0, loads: 0 })
const nameOf = (d: Destination | null) => (d?.mode === 'search' ? d.url : d ? new URL(d.url).hostname.replace(/^(www|en\.m)\./, '') : 'New tab')
export function Wave() {
  const { bookmarks, history } = store.use((s) => s.wave)
  const [tabs, setTabs] = useState(() => [blank()])
  const [cur, setCur] = useState(tabs[0].id)
  const [text, setText] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [quick, setQuick] = useState(false)
  const tab = tabs.find((t) => t.id === cur) ?? tabs[0]
  const page = tab.trail[tab.at]
  const change = (f: (t: Tab) => Tab) => { setTabs(tabs.map((t) => (t === tab ? f(t) : t))); setText(null); setShowHistory(false) }
  const go = (input: string) => {
    const d = resolveAddress(input)
    if (!d) return
    change((t) => ({ ...t, trail: [...t.trail.slice(0, t.at + 1), d], at: t.at + 1 }))
    store.set((s) => { s.wave.history.unshift({ url: d.url, at: Date.now() }); s.wave.history.length = Math.min(200, s.wave.history.length) })
  }
  const add = () => { const t = blank(); setTabs([...tabs, t]); setCur(t.id); setText(null); setShowHistory(false) }
  const close = (id: number) => {
    const rest = tabs.filter((t) => t.id !== id)
    const next = rest.length ? rest : [blank()]
    setTabs(next)
    if (id === tab.id) setCur(next[Math.max(0, tabs.indexOf(tab) - 1)].id)
  }
  const saved = page && bookmarks.some((b) => b.url === page.url)
  return (
    <div className="wave">
      <div className="wave-tabs" role="tablist">
        {tabs.map((t) => (
          <div key={t.id} className={t === tab ? 'on' : ''}>
            <button role="tab" aria-selected={t === tab} onClick={() => { setCur(t.id); setText(null); setShowHistory(false) }}>{nameOf(t.trail[t.at])}</button>
            <button aria-label="Close tab" onClick={() => close(t.id)}><Glyph name="close" size={12} /></button>
          </div>
        ))}
        <button aria-label="New tab" onClick={add}><Glyph name="plus" /></button>
      </div>
      <div className="toolbar">
        <button aria-label="Back" disabled={!tab.at} onClick={() => change((t) => ({ ...t, at: t.at - 1 }))}><Glyph name="back" /></button>
        <button aria-label="Forward" disabled={tab.at === tab.trail.length - 1} onClick={() => change((t) => ({ ...t, at: t.at + 1 }))}><Glyph name="fwd" /></button>
        <button aria-label="Reload" disabled={!page} onClick={() => change((t) => ({ ...t, loads: t.loads + 1 }))}><Glyph name="reload" /></button>
        <form onSubmit={(e) => { e.preventDefault(); go(text ?? page?.url ?? '') }}>
          <input aria-label="Address or search" placeholder="Search or type an address" value={text ?? page?.url ?? ''} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} spellCheck={false} autoCapitalize="off" />
        </form>
        <button aria-label={saved ? 'Remove bookmark' : 'Bookmark this page'} aria-pressed={!!saved} disabled={!page} onClick={() => store.set((s) => {
          s.wave.bookmarks = saved ? s.wave.bookmarks.filter((b) => b.url !== page!.url) : [...s.wave.bookmarks, { title: nameOf(page), url: page!.url }]
        })}><Glyph name="star" fill={!!saved} /></button>
        <button className="btn" aria-pressed={showHistory} onClick={() => setShowHistory(!showHistory)}>History</button>
        {page && <a className="btn" href={page.mode === 'search' ? fullSearch(page.url) : page.url} target="_blank" rel="noopener noreferrer">Open outside</a>}
      </div>
      <div className="wave-page">
        {tabs.map((t) => t.trail.map((d, i) => (d?.mode === 'embed' || (d?.mode === 'search' && !quick)) && i === t.at && (
          // allow-same-origin gives the site its own origin back, never ours.
          <iframe key={`${t.id}-${i}-${t.loads}`} title={nameOf(d)} src={d.mode === 'search' ? fullSearch(d.url) : d.url} className={t === tab && !showHistory ? '' : 'hidden'}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" allow="fullscreen; autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" />
        )))}
        {!showHistory && page?.mode === 'external' && (
          <div className="wave-note"><h3>{nameOf(page)} won't open inside other sites</h3><p>It blocks being shown in here, and Wave can't get around that.</p>{/youtube/.test(page.url)
            ? <form className="wave-search" onSubmit={(e) => { e.preventDefault(); const words = String(new FormData(e.currentTarget).get('q')).trim(); if (words) go(fullSearch(words, true)) }}><input name="q" aria-label="Search videos" placeholder="Search videos here instead" autoComplete="off" /><button className="btn primary">Search</button></form>
            : <button className="btn primary" onClick={() => go(nameOf(page).replace(/\.\w+$/, ''))}>Search for it here</button>}<a className="btn" href={page.url} target="_blank" rel="noopener noreferrer">Open it in a new tab</a></div>
        )}
        {!showHistory && quick && page?.mode === 'search' && <Results key={`${page.url}-${tab.loads}`} words={page.url} open={go} />}
        {!showHistory && !page && (
          <div className="wave-home">
            <form className="wave-search" onSubmit={(e) => { e.preventDefault(); go(String(new FormData(e.currentTarget).get('q'))) }}><input name="q" aria-label="Search the web" placeholder="Search the web with Bing" autoComplete="off" /><button className="btn primary">Search</button></form>
            <h3>Bookmarks</h3>
            {bookmarks.length ? <div>{bookmarks.map((b) => <button key={b.url} onClick={() => go(b.url)}>{b.title}</button>)}</div> : <p className="muted">Use the star to keep pages here.</p>}
          </div>
        )}
        {showHistory && (
          <div className="wave-home"><h3>History {history.length > 0 && <button className="btn" onClick={() => store.set((s) => void (s.wave.history = []))}>Clear history</button>}</h3>
            {!history.length && <p className="muted">Pages you visit will be listed here.</p>}
            <ul className="rows">{history.map((h, i) => <li key={i}><button className="row-play" onClick={() => go(h.url)}><span>{h.url}</span><small>{new Date(h.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</small></button></li>)}</ul>
          </div>
        )}
      </div>
      {page?.mode === 'search' && !showHistory && <p className="wave-foot">{quick ? 'Every one of these opens in here.' : 'Bing opens the pages you pick in a new tab.'} <button className="btn" onClick={() => setQuick(!quick)}>{quick ? 'Back to Bing' : 'Show results that open in here'}</button></p>}
      {page?.mode === 'embed' && !showHistory && <p className="wave-foot">Blank page? The site may refuse to be embedded. Use Open outside. Links you follow inside a page aren't added to history.</p>}
    </div>
  )
}
