import type { Track } from './embeds'

export interface Movie { title: string; about: string; poster: string; track: Track }
const tube = (id: string, title: string, about: string): Movie => ({
  title, about, poster: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
  track: { id: `https://www.youtube-nocookie.com/embed/${id}`, kind: 'embed', provider: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${id}`, height: 0, title },
})
const film = (id: string, title: string, about: string): Movie => ({
  title, about, poster: `https://archive.org/services/img/${encodeURIComponent(id)}`,
  track: { id: `https://archive.org/embed/${encodeURIComponent(id)}`, kind: 'embed', provider: 'Internet Archive', src: `https://archive.org/embed/${encodeURIComponent(id)}`, height: 0, title },
})

/** Full films that studios put up free on their own verified YouTube channels, and allow on other sites. YouTube may show ads, and some countries miss some films. */
export const NEWER = [
  tube('1HrMID5Sm_0', 'Marlowe', '2022, detective with Liam Neeson'), tube('Doo3UivJhtc', "Henry's Crime", '2010, comedy with Keanu Reeves'), tube('GXF2zw2UOe8', 'Sugar Mountain', '2016, thriller with Jason Momoa'),
  tube('im6Cy6Cc2Oo', 'Minotaur', '2006, monster with Tom Hardy'), tube('AdxL9r3Wx_g', 'Automata', '2014, robots'), tube('0qnLFKQxB90', 'Guardians', '2017, superheroes'),
  tube('TB5DrpVNw5A', 'Ninja: Shadow of a Tear', '2013, martial arts'), tube('uFqyHj0qo60', 'Shark Killer', 'Action with sharks'), tube('sFor96D1PPk', 'The Blackout: Invasion Earth', '2019, alien invasion'),
  tube('q-JSCbHAaJ8', 'Halo Legends', '2010, animated'), tube('ozwywy1eeXs', 'Jurassic Triangle', 'Lost dinosaur island'), tube('6yenmPC1jOM', 'Robert the Bruce', '2019, medieval action'),
  tube('Bsx1SEZtM6Y', 'Proximity', '2020, alien abduction'), tube('xAYducrtUk4', 'Yoga Hosers', '2016, comedy with Johnny Depp'), tube('m_AyrIUnel0', 'Bunker: Project 12', '2016, sci-fi action'),
  tube('_TRyCfIzejI', 'Dinocroc vs. Supergator', '2010, giant monsters'), tube('Oy5saVn-XmI', 'Atlantic Rim', '2013, giant robots'), tube('dIBe61oSoLI', 'Tomb Invader', '2018, adventure'),
  tube('fc4fdvPH-zg', 'Gremlin', '2017, horror'), tube('RhnJ-TsMaWw', 'Stone of Destiny', '2008, heist with Charlie Cox'), tube('hfM-YbDxqKE', 'Clara', '2018, sci-fi romance'),
  tube('i5k-EwIGZiY', 'Curvature', '2017, time travel'), tube('aMtfp9rmTS0', 'Wyvern', '2009, dragon'), tube('dZiVve_MUbc', 'Elephant White', '2011, action with Kevin Bacon'),
  tube('6nJ8n3MIiZY', 'A Christmas Karen', '2022, holiday comedy'), tube('4z7iUWs-Ox4', 'Operation Neighborhood Watch', '2015, family adventure'), tube('36C74wcr9JI', 'eXistenZ', '1999, video game sci-fi'),
  tube('uDEGZwk_nOI', 'Drive', '1997, martial arts'),
  tube('UsrbNtUgEaY', 'Prospect', '2018, sci-fi with Pedro Pascal'), tube('57YMa7kaZCA', 'The Contract', '2006, action with Morgan Freeman'), tube('AZj3Is6Upng', 'Halo 4: Forward Unto Dawn', '2012, sci-fi action'),
  tube('ra0vF8YSvps', 'Rendel: Dark Vengeance', '2017, superhero'), tube('B7HM7XnSx5o', 'Killing Season', '2013, action with Robert De Niro'), tube('TWMrLsmoPM8', 'The Illusionist', '2006, magic and mystery'),
  tube('1Ioc7q_26tE', 'Howl', '2015, werewolves on a train'), tube('yufwlqOVufY', 'Edge of Extinction', 'Survival sci-fi'), tube('a7Wbgp3KwdI', 'Elliot: The Littlest Reindeer', '2018, animated'),
  tube('_YCLxSHVwLA', 'Puncture', '2011, drama with Chris Evans'), tube('ArEnBmZgpxo', 'Day of the Dead', '2008, zombies'), tube('3Eh7dVNKWNU', 'Marvelous and the Black Hole', '2021, comedy'),
  tube('m2EDg4_YUEs', 'Ultimate Justice', 'Martial arts action'), tube('zq8TuNWFl4g', 'Transsiberian', '2008, train thriller'), tube('UTCQHKLleAc', 'Behemoth', '2011, giant monster'),
  tube('nW1pVutjpt4', 'Hillwalkers', 'Survival thriller'), tube('lUsbhHisRj0', 'Blood and Money', '2020, crime thriller'), tube('_9uzCpsANQs', 'Lair', '2021, horror'),
  tube('73X2Dru7cWU', "We've Forgotten More Than We Ever Knew", 'After the end of the world'), tube('bopJV_Xk_Ls', "A Birder's Guide to Everything", '2013, comedy'), tube('pR2HPLfxh9c', 'Grizzly Rage', '2007, angry bear'),
  tube('ltlbPX20tr0', 'A Little Trip to Heaven', '2005, mystery'), tube('xiLnAGs7yj8', 'Fong Sai Yuk', '1993, kung fu with Jet Li'), tube('cm2FbJE2wsQ', 'The Lawnmower Man', '1992, sci-fi with Pierce Brosnan'),
]
/** On Tubi, which is free and legal but refuses to be shown inside another site, so these are links.
 *  shortcut: Tubi swaps films monthly, so refresh this list when links go stale. */
export const TUBI = [
  ['100000302/real-steel', 'Real Steel', 'Robot boxing'], ['100057705/john-wick-chapter-4', 'John Wick: Chapter 4', 'Action'], ['100069380/transformers-rise-of-the-beasts', 'Transformers: Rise of the Beasts', 'Action'],
  ['100025912/kong-skull-island', 'Kong: Skull Island', 'Giant monsters'], ['100069046/the-martian', 'The Martian', 'Sci-fi'], ['100069042/alita-battle-angel', 'Alita: Battle Angel', 'Sci-fi action'],
  ['100002907/the-secret-life-of-pets', 'The Secret Life of Pets', 'Animated'], ['100062280/bee-movie', 'Bee Movie', 'Animated'], ['667315/coraline', 'Coraline', 'Spooky animated'],
  ['656638/the-maze-runner', 'The Maze Runner', 'Sci-fi'], ['609721/the-karate-kid', 'The Karate Kid', 'Martial arts'], ['694398/central-intelligence', 'Central Intelligence', 'Comedy'],
  ['578912/i-robot', 'I, Robot', 'Sci-fi'], ['672282/jumanji', 'Jumanji', 'Adventure'], ['633088/jingle-all-the-way', 'Jingle All the Way', 'Christmas comedy'],
  ['100002888/2012', '2012', 'Disaster'],
].map(([path, title, about]) => ({ title, about, url: `https://tubitv.com/movies/${path}` }))
export const tubiSearch = (words: string) => `https://tubitv.com/search/${encodeURIComponent(words)}`
/** Blender's open films, from its own channels. */
export const SHORTS = [
  tube('_cMxraX_5RE', 'Sprite Fright', 'Spooky comedy'), tube('u9lj-c29dxI', 'Wing It!', 'Cartoon chaos'), tube('aqz-KE-bpKQ', 'Big Buck Bunny', 'Cartoon'),
  tube('WhWc3b3KhnY', 'Spring', 'Fantasy'), tube('UXqq0ZvbOnk', 'Charge', 'Action'), tube('mN0zPOpADL4', 'Agent 327', 'Spy comedy'),
  tube('eRsGyueVLvQ', 'Sintel', 'Fantasy'), tube('R6MlUcmOul8', 'Tears of Steel', 'Sci-fi'), tube('PVGeM40dABA', 'Coffee Run', 'Cartoon'), tube('Y-rmzh0PI3c', 'Cosmos Laundromat', 'Strange adventure'),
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
