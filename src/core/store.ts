import { createStore } from './createStore'
import { loadState, saveState } from './db'
import type { Track } from './embeds'

export type GameId = 'skybound' | 'biscuit' | 'blockshift' | 'noodle' | 'bricks' | 'comet'
export type AppId =
  | 'wave' | 'store' | 'files' | 'settings' | 'calculator' | 'notes' | 'calendar'
  | 'clock' | 'music' | 'video' | 'library' | 'designer' | 'bin' | GameId

export type FileKind = 'folder' | 'text' | 'audio' | 'video' | 'image' | 'other'
export interface FileNode {
  id: string
  name: string
  parent: string
  kind: FileKind
  at: number
  size: number
  text?: string
  /** Set on the item the user deleted; its children stay attached to it. */
  trashed?: boolean
}

export interface CalEvent { id: string; date: string; time: string; title: string; notified?: boolean }
export type TimeMode = 'live' | 'cycle' | 'day' | 'dusk' | 'night'

export interface State {
  v: 1
  room: {
    wall: string; floor: string; wood: string; rug: string; bed: string; curtain: string; led: string
    ledOn: boolean; lamps: Record<string, boolean>; curtainsClosed: boolean
    time: TimeMode; rain: boolean
    wallPattern: string; floorPattern: string
    hidden: string[]
    place: Record<string, { x: number; y: number; rot?: number }>
    /** Camera position, in quarter turns. */
    turn: number
    plant: { growth: number; at: number }
    book: string | null
    catSpot: number; fedAt: number
    doorOpen: boolean; poster: number
    /** File id of the picture in the frame. */
    photo: string | null
    liveWeather: boolean
    ambience: { rain: number; hum: number; fire?: number }
    welcomed: boolean
  }
  os: {
    dark: boolean; accent: string; wallpaper: string; volume: number; brightness: number
    nightLight: boolean; dnd: boolean; poweredOn: boolean
    /** Which round of new apps this save has been given. */
    catalog: number
    installed: AppId[]; pinned: AppId[]; desktop: AppId[]
  }
  files: FileNode[]
  events: CalEvent[]
  timerEnd: number | null
  wave: { bookmarks: { title: string; url: string }[]; history: { url: string; at: number }[] }
  library: Track[]
  /** The station that starts by itself when you come in. */
  station: string
  games: {
    saves: Partial<Record<GameId, unknown>>
    recent: { id: GameId; at: number; device: string }[]
    sound: boolean
  }
}

export const ROOTS = ['desktop', 'documents', 'music', 'videos', 'pictures'] as const
export const OPTIONAL_APPS: AppId[] = [
  'wave', 'calculator', 'notes', 'calendar', 'clock', 'music', 'video', 'library', 'designer', 'skybound', 'biscuit', 'blockshift', 'noodle', 'bricks', 'comet',
]

/** Furniture that starts in the catalog instead of the room. */
export const EXTRAS = ['fishtank', 'lava', 'teddy', 'cactus', 'fridge']

export const defaults = (): State => ({
  v: 1,
  room: {
    wall: 'sage', floor: 'honey', wood: 'teak', rug: 'ocean', bed: 'forest', curtain: 'rose', led: '#8a5cff',
    ledOn: false, lamps: { string: true, desklamp: true, floorlamp: true, nightstand: true, lava: true, stove: true }, curtainsClosed: false,
    time: 'live', rain: true, wallPattern: 'stripes', floorPattern: 'planks', turn: 0,
    plant: { growth: 1, at: Date.now() }, book: null, catSpot: 0, fedAt: 0, doorOpen: false, poster: 0, photo: null, liveWeather: false,
    hidden: [...EXTRAS], place: {}, ambience: { rain: 0.5, hum: 0, fire: 0.5 }, welcomed: false,
  },
  os: {
    dark: true, accent: '#f2b56b', wallpaper: 'horizon', volume: 0.6, brightness: 1,
    nightLight: false, dnd: false, poweredOn: false,
    catalog: 3, installed: [...OPTIONAL_APPS], pinned: ['files', 'wave', 'music', 'store', 'library'],
    desktop: ['files', 'wave', 'music', 'skybound', 'biscuit', 'blockshift', 'noodle', 'bricks', 'comet', 'designer', 'bin'],
  },
  files: [{
    id: 'welcome', name: 'Read me first.txt', parent: 'desktop', kind: 'text', at: Date.now(), size: 0,
    text: 'Welcome to your room.\n\nEverything here is saved in this browser: notes, files, game progress and how you decorate.\n\nTo get up from the desk, press Exit at the right end of the taskbar.',
  }],
  events: [],
  timerEnd: null,
  wave: {
    bookmarks: [
      { title: 'Wikipedia', url: 'https://en.m.wikipedia.org/wiki/Main_Page' },
      { title: 'OpenStreetMap', url: 'https://www.openstreetmap.org/export/embed.html?bbox=-0.18,51.47,-0.05,51.54&layer=mapnik' },
      { title: 'Internet Archive', url: 'https://archive.org/' },
    ],
    history: [],
  },
  library: [],
  station: 'late-bus',
  games: { saves: {}, recent: [], sound: true },
})

/** Fill anything missing from an older or damaged save with defaults. */
export function hydrate(raw: unknown): State {
  const base = defaults()
  if (!raw || typeof raw !== 'object' || (raw as State).v !== 1) return base
  // Saves from before the room could turn: keep the new furniture out, and switch the rain sound on.
  const old = (raw as State).room as State['room'] | undefined
  if (old && old.turn === undefined && Array.isArray(old.hidden))
    raw = { ...raw, room: { ...old, hidden: [...old.hidden, ...EXTRAS], ambience: { ...old.ambience, rain: 0.5 } } }
  // New games arrive ready to play; removing them afterwards sticks.
  const os = (raw as State).os as State['os'] | undefined
  if (os && !(os.catalog >= 3) && Array.isArray(os.installed)) {
    const fresh: AppId[] = [...(os.catalog === 2 ? [] : ['biscuit', 'noodle'] as const), 'bricks', 'comet']
    raw = { ...(raw as State), os: { ...os, catalog: 3, installed: [...os.installed, ...fresh], desktop: [...(os.desktop ?? []), ...fresh] } }
  }
  const out = base as unknown as Record<string, unknown>
  for (const [k, def] of Object.entries(base)) {
    const got = (raw as Record<string, unknown>)[k]
    if (got === undefined) continue
    if (Array.isArray(def)) { if (Array.isArray(got)) out[k] = got }
    else if (def && typeof def === 'object') { if (got && typeof got === 'object') out[k] = { ...def, ...got } }
    else out[k] = got
  }
  return base
}

export const store = createStore<State>(defaults())
export const uid = () => crypto.randomUUID()

export interface Win {
  id: string; app: AppId; arg?: string
  x: number; y: number; w: number; h: number
  min: boolean; max: boolean; z: number
  /** Size to go back to after a snap. */
  restore?: { w: number; h: number }
}
export type View = 'room' | 'computer' | 'vanta' | 'go' | 'outside'

export const session = createStore({
  view: 'room' as View,
  windows: [] as Win[],
  notices: [] as { id: string; title: string; body: string; at: number }[],
  toast: null as string | null,
  track: null as Track | null,
  playing: false,
  storageOk: true,
  vantaOn: false,
  goOn: false,
  /** Furniture selected while decorating. */
  picked: null as string | null,
})

export function notify(title: string, body = '') {
  const id = uid()
  session.set((s) => {
    s.notices.unshift({ id, title, body, at: Date.now() })
    s.notices.length = Math.min(s.notices.length, 30)
    if (!store.get().os.dnd) s.toast = id
  })
  setTimeout(() => session.set((s) => { if (s.toast === id) s.toast = null }), 5000)
}

export async function startPersistence() {
  try {
    store.replace(hydrate(await loadState()))
  } catch {
    session.set((s) => void (s.storageOk = false))
    return
  }
  // Keep a second open tab in step, otherwise the last one to save would erase the other's work.
  const channel = new BroadcastChannel('afterhours')
  let remote = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = async () => {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    try {
      await saveState(store.get())
      if (!session.get().storageOk) session.set((s) => void (s.storageOk = true))
    } catch {
      if (session.get().storageOk) {
        session.set((s) => void (s.storageOk = false))
        notify('Changes are not being saved', 'This browser is blocking storage or is out of space.')
      }
    }
  }
  channel.onmessage = (e) => {
    remote = true
    store.replace(e.data)
    remote = false
  }
  store.subscribe(() => {
    if (remote) return
    channel.postMessage(store.get())
    timer ??= setTimeout(flush, 250)
  })
  addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => document.hidden && flush())
}
