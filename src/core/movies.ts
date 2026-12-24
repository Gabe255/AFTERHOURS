import type { Track } from './embeds'

export interface Movie { title: string; about: string; poster: string; track: Track }
const short = (id: string, title: string, about: string): Movie => ({
  title, about, poster: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
  track: { id: `https://www.youtube-nocookie.com/embed/${id}`, kind: 'embed', provider: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${id}`, height: 0, title },
})
const film = (id: string, title: string, about: string): Movie => ({
  title, about, poster: `https://archive.org/services/img/${encodeURIComponent(id)}`,
  track: { id: `https://archive.org/embed/${encodeURIComponent(id)}`, kind: 'embed', provider: 'Internet Archive', src: `https://archive.org/embed/${encodeURIComponent(id)}`, height: 0, title },
})

/** Blender's open films, from its own channels. */
export const SHORTS = [
  short('_cMxraX_5RE', 'Sprite Fright', 'Spooky comedy'), short('u9lj-c29dxI', 'Wing It!', 'Cartoon chaos'), short('aqz-KE-bpKQ', 'Big Buck Bunny', 'Cartoon'),
  short('WhWc3b3KhnY', 'Spring', 'Fantasy'), short('UXqq0ZvbOnk', 'Charge', 'Action'), short('mN0zPOpADL4', 'Agent 327', 'Spy comedy'),
  short('eRsGyueVLvQ', 'Sintel', 'Fantasy'), short('R6MlUcmOul8', 'Tears of Steel', 'Sci-fi'), short('PVGeM40dABA', 'Coffee Run', 'Cartoon'), short('Y-rmzh0PI3c', 'Cosmos Laundromat', 'Strange adventure'),
]
/** Full films in the public domain. */
export const FILMS = [
  film('Sita_Sings_the_Blues', 'Sita Sings the Blues', '2008, animated musical'), film('house_on_haunted_hill_ipod', 'House on Haunted Hill', '1959, horror'), film('his_girl_friday', 'His Girl Friday', '1940, comedy'),
  film('CarnivalofSouls', 'Carnival of Souls', '1962, horror'), film('gullivers_travels1939', "Gulliver's Travels", '1939, animated'), film('mclintok_widescreen', 'McLintock!', '1963, western comedy'),
  film('teenagers_from_outerspace', 'Teenagers from Outer Space', '1959, sci-fi'), film('Horror_Express', 'Horror Express', '1972, horror'), film('secret_weapon', 'Sherlock Holmes and the Secret Weapon', '1943, mystery'),
  film('ThePhantomoftheOpera', 'The Phantom of the Opera', '1925, silent horror'), film('JungleBook', 'Jungle Book', '1942, adventure'), film('TheStranger_0', 'The Stranger', '1946, thriller'),
  film('royal_wedding', 'Royal Wedding', '1951, musical'), film('lost_world', 'The Lost World', '1925, dinosaurs'), film('Detour', 'Detour', '1945, crime'),
]

/** Search the Archive's feature films that say they are free to share. */
export async function findFilms(words: string, signal: AbortSignal): Promise<Movie[]> {
  const clean = words.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim()
  if (!clean) return []
  const q = `title:(${clean}) AND collection:feature_films AND licenseurl:*`
  const r = await fetch(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=year&sort[]=downloads+desc&rows=24&output=json`, { signal })
  if (!r.ok) throw new Error(String(r.status))
  const d = await r.json()
  // The same film is often there several times; the most watched copy comes first.
  const seen = new Set<string>()
  return ((d.response?.docs ?? []) as { identifier: string; title: string | string[]; year?: string }[]).map((x) => film(String(x.identifier), String([x.title].flat()[0]), x.year ? String(x.year) : 'Film'))
    .filter((m) => { const k = m.title.toLowerCase().replace(/\(.*|\bhq\b|[^\p{L}\p{N}]/gu, ''); return !seen.has(k) && !!seen.add(k) })
}
