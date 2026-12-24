import { useEffect, useState } from 'react'
import { fullSearch } from '../../core/embeds'

interface Hit { title: string; text: string; url: string; from: string; image?: string }
const get = async (url: string, signal: AbortSignal) => {
  const r = await fetch(url, { signal })
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}
const q = (o: Record<string, string>) => new URLSearchParams(o).toString()

// Each source answers any page's requests, and its pages can be shown inside Wave.
async function answer(words: string, signal: AbortSignal): Promise<Hit[]> {
  const d = await get(`https://api.duckduckgo.com/?${q({ q: words, format: 'json', no_html: '1', skip_disambig: '1' })}`, signal)
  const url = String(d.AbstractURL ?? '').replace('//en.wikipedia.org', '//en.m.wikipedia.org')
  return d.AbstractText && url.startsWith('https://') ? [{ title: String(d.Heading), text: String(d.AbstractText), url, from: `DuckDuckGo, from ${d.AbstractSource}`, image: d.Image ? new URL(d.Image, 'https://duckduckgo.com').href : undefined }] : []
}
interface WikiPage { index: number; title: string; extract?: string; thumbnail?: { source: string } }
async function wikipedia(words: string, signal: AbortSignal): Promise<Hit[]> {
  const d = await get(`https://en.wikipedia.org/w/api.php?${q({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: words, gsrlimit: '10', prop: 'extracts|pageimages', exintro: '1', explaintext: '1', exsentences: '2', exlimit: '10', piprop: 'thumbnail', pithumbsize: '160', pilimit: '10' })}`, signal)
  return (Object.values(d.query?.pages ?? {}) as WikiPage[]).sort((a, b) => a.index - b.index).map((p) => ({
    title: p.title, text: p.extract ?? '', from: 'Wikipedia', image: p.thumbnail?.source, url: `https://en.m.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
  }))
}
async function archive(words: string, signal: AbortSignal): Promise<Hit[]> {
  const d = await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(`${words.replace(/[^\p{L}\p{N}\s]/gu, ' ')} AND mediatype:(movies OR audio OR texts OR software)`)}&fl[]=identifier&fl[]=title&fl[]=mediatype&rows=6&output=json`, signal)
  const kinds: Record<string, string> = { movies: 'Video', audio: 'Audio', texts: 'Book', software: 'Software' }
  return ((d.response?.docs ?? []) as { identifier: string; title: string; mediatype: string }[]).map((x) => ({
    title: String(x.title), text: kinds[x.mediatype] ?? '', from: 'Internet Archive', url: `https://archive.org/embed/${encodeURIComponent(x.identifier)}`,
  }))
}

/** Search results shown in Wave itself. */
export function Results({ words, open }: { words: string; open: (url: string) => void }) {
  const [lists, setLists] = useState<(Hit[] | 'failed' | null)[]>([null, null, null])
  useEffect(() => {
    const stop = new AbortController()
    ;[answer, wikipedia, archive].forEach((f, i) => {
      const put = (v: Hit[] | 'failed') => { if (!stop.signal.aborted) setLists((l) => l.map((old, k) => (k === i ? v : old))) }
      f(words, stop.signal).then(put, () => put('failed'))
    })
    return () => stop.abort()
  }, [words])
  const seen = new Set<string>()
  const hits = lists.flatMap((l) => (Array.isArray(l) ? l : [])).filter((h) => !seen.has(h.url) && seen.add(h.url))
  const waiting = lists.includes(null)
  const failed = lists.every((l) => l === 'failed')
  return (
    <div className="results">
      <h3>{words}</h3>
      {hits.map((h) => (
        <button key={h.url} onClick={() => open(h.url)}>
          {h.image && <img src={h.image} alt="" loading="lazy" onError={(e) => e.currentTarget.remove()} />}
          <span><b>{h.title}</b><small>{h.from}</small>{h.text && <span>{h.text}</span>}</span>
        </button>
      ))}
      <p role="status">{failed ? "Search couldn't be reached. Check your connection, then press Reload." : waiting ? 'Searching…' : hits.length ? '' : 'Nothing found. Try other words.'}</p>
      {!waiting && <p className="muted">These come from DuckDuckGo, Wikipedia and the Internet Archive. <a href={fullSearch(words)} target="_blank" rel="noopener noreferrer">All results on DuckDuckGo</a> open in a new tab, as its own page can't be shown in here.</p>}
    </div>
  )
}
