import type { ComponentType } from 'react'
import type { AppId } from '../core/store'
import { GameView } from '../games/GameView'
import { Bin, Files } from './apps/Files'
import { Calculator } from './apps/Calculator'
import { CalendarApp, ClockApp } from './apps/Time'
import { RoomDesigner } from './apps/Designer'
import { Library, Store } from './apps/Store'
import { Music, Video } from './apps/Media'
import { Notes } from './apps/Notes'
import { Settings } from './apps/Settings'
import { Wave } from './apps/Wave'

export interface AppProps { arg?: string; front: boolean; id: string }
export interface AppInfo { name: string; about: string; w: number; h: number; view: ComponentType<AppProps>; game?: boolean; flush?: boolean }

export const APPS: Record<AppId, AppInfo> = {
  wave: { name: 'Wave', about: 'Browse the web in tabs, with bookmarks and history.', w: 940, h: 620, view: Wave, flush: true },
  store: { name: 'App Store', about: 'Add and remove apps.', w: 760, h: 560, view: Store },
  files: { name: 'Files', about: 'Your folders, documents and media.', w: 760, h: 500, view: Files, flush: true },
  settings: { name: 'Settings', about: 'Look, sound, apps and data.', w: 760, h: 560, view: Settings, flush: true },
  calculator: { name: 'Calculator', about: 'Everyday sums, with keyboard support.', w: 320, h: 470, view: Calculator, flush: true },
  notes: { name: 'Notes', about: 'Write things down. Notes are text files in Documents.', w: 720, h: 480, view: Notes, flush: true },
  calendar: { name: 'Calendar', about: 'Plan your days and get reminders.', w: 800, h: 560, view: CalendarApp },
  clock: { name: 'Clock', about: 'Clock, timer and stopwatch.', w: 420, h: 440, view: ClockApp },
  music: { name: 'Music', about: 'Built-in stations, your own files, and links from Spotify, Apple Music and SoundCloud.', w: 780, h: 560, view: Music },
  video: { name: 'Video', about: 'Watch your own videos, here and on the bedroom TV, or head to YouTube.', w: 820, h: 620, view: Video },
  library: { name: 'Game Library', about: 'Every game you have, with your progress.', w: 720, h: 500, view: Library },
  designer: { name: 'Room Designer', about: 'Repaint, rearrange and decorate your bedroom.', w: 420, h: 640, view: RoomDesigner },
  bin: { name: 'Recycle Bin', about: 'Deleted files wait here.', w: 640, h: 420, view: Bin, flush: true },
  skybound: { name: 'Skybound', about: 'Climb a chain of floating islands at sunset and gather every star.', w: 1000, h: 620, view: ({ front }) => <GameView game="skybound" device="Horizon OS" active={front} />, game: true, flush: true },
  biscuit: { name: 'Biscuit Run', about: 'Run, jump and bump biscuit tins as Pim, a red panda with a bakery to open.', w: 1000, h: 620, view: ({ front }) => <GameView game="biscuit" device="Horizon OS" active={front} />, game: true, flush: true },
  blockshift: { name: 'Blockshift', about: 'Slide whole rows and columns to line up colors. No clock, no rush.', w: 1000, h: 620, view: ({ front }) => <GameView game="blockshift" device="Horizon OS" active={front} />, game: true, flush: true },
  noodle: { name: 'Noodle', about: 'Grow the longest noodle in the bowl.', w: 1000, h: 620, view: ({ front }) => <GameView game="noodle" device="Horizon OS" active={front} />, game: true, flush: true },
  bricks: { name: 'Brickglow', about: 'Bounce the light and break the wall.', w: 1000, h: 620, view: ({ front }) => <GameView game="bricks" device="Horizon OS" active={front} />, game: true, flush: true },
  comet: { name: 'Comet Post', about: 'Deliver letters between planets.', w: 1000, h: 620, view: ({ front }) => <GameView game="comet" device="Horizon OS" active={front} />, game: true, flush: true },
}
export const SYSTEM: AppId[] = ['files', 'settings', 'store', 'bin']
