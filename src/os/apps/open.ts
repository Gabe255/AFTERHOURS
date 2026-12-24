import { isVisual, play } from '../../core/media'
import { store, type AppId, type FileNode } from '../../core/store'
import type { Track } from '../../core/embeds'
import { openApp } from '../wm'

const has = (a: AppId) => store.get().os.installed.includes(a)

/** Open a file in the app that handles it. */
export function openFile(f: FileNode) {
  if (f.kind === 'folder') return openApp('files', f.id)
  if (f.kind === 'text' && has('notes')) return openApp('notes', f.id)
  if (f.kind === 'audio' || f.kind === 'video') {
    const t: Track = { id: f.id, kind: 'file', title: f.name, media: f.kind }
    play(t)
    const app = isVisual(t) ? 'video' : 'music'
    if (has(app)) openApp(app)
    return
  }
  openApp('files', f.id) // Files previews everything else
}
