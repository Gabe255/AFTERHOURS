import { deleteBlob, putBlob } from './db'
import { ROOTS, store, uid, type FileKind, type FileNode } from './store'

export const ROOT_NAMES: Record<string, string> = {
  desktop: 'Desktop', documents: 'Documents', music: 'Music', videos: 'Videos', pictures: 'Pictures',
}

export const childrenOf = (files: FileNode[], parent: string) =>
  files
    .filter((f) => f.parent === parent && !f.trashed)
    .sort((a, b) => Number(b.kind === 'folder') - Number(a.kind === 'folder') || a.name.localeCompare(b.name))

export function pathOf(files: FileNode[], id: string): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = []
  for (let cur: string | undefined = id; cur; ) {
    const at: string = cur
    if (at in ROOT_NAMES) return [{ id: at, name: ROOT_NAMES[at] }, ...out]
    const f = files.find((n) => n.id === at)
    if (!f) break
    out.unshift({ id: f.id, name: f.name })
    cur = f.parent
  }
  return out
}

/** True when the item or any folder above it is in the bin. */
export function isTrashed(files: FileNode[], f: FileNode): boolean {
  for (let cur: FileNode | undefined = f; cur; ) {
    if (cur.trashed) return true
    const p: string = cur.parent
    cur = files.find((n) => n.id === p)
  }
  return false
}

export function subtree(files: FileNode[], id: string): string[] {
  return [id, ...files.filter((f) => f.parent === id).flatMap((f) => subtree(files, f.id))]
}

/** "a.txt" -> "a (2).txt" when the folder already has one. */
export function freeName(files: FileNode[], parent: string, name: string, self?: string): string {
  const taken = new Set(childrenOf(files, parent).filter((f) => f.id !== self).map((f) => f.name.toLowerCase()))
  if (!taken.has(name.toLowerCase())) return name
  const dot = name.lastIndexOf('.')
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
  for (let i = 2; ; i++) if (!taken.has(`${stem} (${i})${ext}`.toLowerCase())) return `${stem} (${i})${ext}`
}

export function createNode(parent: string, name: string, kind: FileKind, text?: string, id = uid(), size = 0) {
  store.set((s) => void s.files.push({ id, name: freeName(s.files, parent, name), parent, kind, at: Date.now(), size, text }))
  return id
}

export function renameNode(id: string, name: string) {
  const clean = name.trim()
  if (!clean) return
  store.set((s) => {
    const f = s.files.find((n) => n.id === id)
    if (f) f.name = freeName(s.files, f.parent, clean, id)
  })
}

export const trashNode = (id: string) =>
  store.set((s) => void s.files.forEach((f) => { if (f.id === id) f.trashed = true }))

export const restoreNode = (id: string) =>
  store.set((s) => {
    const f = s.files.find((n) => n.id === id)
    if (!f) return
    const home = s.files.find((n) => n.id === f.parent)
    // The folder it came from may itself be deleted by now.
    if (!(ROOTS as readonly string[]).includes(f.parent) && (!home || isTrashed(s.files, home))) f.parent = 'documents'
    f.name = freeName(s.files, f.parent, f.name)
    delete f.trashed
  })

export function destroyNodes(ids: string[]) {
  const all = ids.flatMap((id) => subtree(store.get().files, id))
  store.set((s) => void (s.files = s.files.filter((f) => !all.includes(f.id))))
  all.forEach((id) => void deleteBlob(id).catch(() => {}))
}

export const kindOf = (mime: string, name: string): FileKind =>
  mime.startsWith('audio/') ? 'audio'
  : mime.startsWith('video/') ? 'video'
  : mime.startsWith('image/') ? 'image'
  : mime.startsWith('text/') || /\.(txt|md|json|csv)$/i.test(name) ? 'text'
  : 'other'

export async function importFiles(list: Iterable<File>, parent?: string) {
  const ids: string[] = []
  for (const file of list) {
    const kind = kindOf(file.type, file.name)
    const to = parent ?? { audio: 'music', video: 'videos', image: 'pictures' }[kind as string] ?? 'documents'
    if (kind === 'text') ids.push(createNode(to, file.name, kind, await file.text(), uid(), file.size))
    else {
      const id = uid()
      await putBlob(id, file) // the blob first: a listed file must always have its contents
      ids.push(createNode(to, file.name, kind, undefined, id, file.size))
    }
  }
  return ids
}

export const pickFiles = (accept: string) =>
  new Promise<File[]>((resolve) => {
    const el = document.createElement('input')
    el.type = 'file'
    el.multiple = true
    el.accept = accept
    el.onchange = () => resolve([...(el.files ?? [])])
    el.oncancel = () => resolve([])
    el.click()
  })
