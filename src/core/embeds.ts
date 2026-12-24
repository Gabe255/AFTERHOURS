export type Provider = 'YouTube' | 'Spotify' | 'Apple Music' | 'SoundCloud' | 'Internet Archive'
export type Track =
  | { id: string; kind: 'station'; title: string }
  | { id: string; kind: 'file'; title: string; media: 'audio' | 'video' }
  | { id: string; kind: 'embed'; title: string; provider: Provider; src: string; height: number }

type Embed = Extract<Track, { kind: 'embed' }>
/** Players that show a picture, as opposed to a music widget. */
export const isFilm = (t: Track | null) => t?.kind === 'embed' && (t.provider === 'YouTube' || t.provider === 'Internet Archive')

/** Turn a share link into the provider's official embed, or null if it isn't one we support. */
export function parseEmbed(input: string): Embed | null {
  let u: URL
  try { u = new URL(input.trim()) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const host = u.hostname.replace(/^(www|m|music)\.(?=youtube\.com$)|^www\./, '')
  const make = (provider: Provider, src: string, height: number, title: string): Embed =>
    ({ id: src, kind: 'embed', provider, src, height, title })

  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    const parts = u.pathname.split('/').filter(Boolean)
    const id = host === 'youtu.be' ? parts[0] : u.searchParams.get('v') ?? (['embed', 'shorts', 'live'].includes(parts[0]) ? parts[1] : undefined)
    const list = u.searchParams.get('list')
    if (id && /^[\w-]{11}$/.test(id)) return make('YouTube', `https://www.youtube-nocookie.com/embed/${id}`, 0, 'YouTube video')
    if (list && /^[\w-]+$/.test(list)) return make('YouTube', `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`, 0, 'YouTube playlist')
    return null
  }
  if (host === 'open.spotify.com') {
    const m = u.pathname.match(/^\/(?:intl-[\w-]+\/)?(?:embed\/)?(track|album|playlist|artist|episode|show)\/(\w+)/)
    return m && make('Spotify', `https://open.spotify.com/embed/${m[1]}/${m[2]}`, m[1] === 'track' ? 152 : 352, `Spotify ${m[1]}`)
  }
  if (host === 'music.apple.com' || host === 'embed.music.apple.com') {
    const m = u.pathname.match(/^\/\w{2}\/(album|playlist|song|station)\/[^?#]+/)
    const song = u.searchParams.get('i')
    return m && make('Apple Music', `https://embed.music.apple.com${m[0]}${song ? `?i=${encodeURIComponent(song)}` : ''}`, song || m[1] === 'song' ? 175 : 450, `Apple Music ${song ? 'song' : m[1]}`)
  }
  if (host === 'soundcloud.com' && u.pathname.split('/').filter(Boolean).length >= 2)
    return make('SoundCloud', `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com${u.pathname}`)}&visual=false`, 166, 'SoundCloud track')
  return null
}

// Sites known to refuse being shown inside another page. Wave says so and offers a window.
const REFUSES = [
  'google.com', 'bing.com', 'duckduckgo.com', 'brave.com', 'ecosia.org', 'mojeek.com', 'github.com', 'x.com', 'twitter.com', 'facebook.com', 'instagram.com',
  'reddit.com', 'netflix.com', 'tubitv.com', 'amazon.com', 'twitch.tv', 'tiktok.com', 'linkedin.com', 'chatgpt.com', 'claude.ai',
  'discord.com', 'youtube.com', 'spotify.com', 'soundcloud.com', 'apple.com', 'nytimes.com', 'stackoverflow.com',
]
/** For a search, url holds the words themselves. */
export type Destination = { url: string; mode: 'embed' | 'external' | 'search' }
/** Bing is the one big engine whose results pages allow being shown inside other sites. */
export const fullSearch = (words: string, videos = false) => `https://www.bing.com/${videos ? 'videos/' : ''}search?q=${encodeURIComponent(words)}`

/** Resolve what was typed in the address bar. Never returns a non-web scheme. */
export function resolveAddress(input: string): Destination | null {
  const text = input.trim()
  if (!text) return null
  const looksLikeUrl = /^https?:\/\//i.test(text) || (/^[^\s/]+\.[a-z]{2,}([/:?#]|$)/i.test(text) && !/\s/.test(text))
  if (!looksLikeUrl) return { url: text, mode: 'search' }
  let u: URL
  try { u = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`) } catch { return null }
  // Bing's front page refuses to be framed; its results, and searches meant for other engines, open in Wave.
  if (/^(www\.)?bing\.com$/.test(u.hostname) && /^\/(videos|images|news)\/search$/.test(u.pathname)) return { url: u.href, mode: 'embed' }
  const words = /^((www|html|search)\.)?(google|duckduckgo|bing|brave)\.com$/.test(u.hostname) && u.searchParams.get('q')?.trim()
  const videos = /(^|\.)youtube\.com$/.test(u.hostname) && u.searchParams.get('search_query')?.trim()
  if (videos) return { url: fullSearch(videos, true), mode: 'embed' }
  if (words) return { url: words, mode: 'search' }
  const embed = parseEmbed(u.href)
  if (embed) return { url: embed.src, mode: 'embed' }
  if (/^(www\.youtube-nocookie|open\.spotify|w\.soundcloud|embed\.music\.apple)\.com$/.test(u.hostname) && /embed|player|^\/\w\w\//.test(u.pathname))
    return { url: u.href, mode: 'embed' }
  const refuses = REFUSES.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`))
  // A secure page can't show an insecure one.
  return { url: u.href, mode: refuses || u.protocol === 'http:' ? 'external' : 'embed' }
}
