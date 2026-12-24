import { useEffect, useState } from 'react'
import { getBlob } from '../../core/db'
import { childrenOf, createNode, destroyNodes, importFiles, isTrashed, pathOf, pickFiles, renameNode, restoreNode, ROOT_NAMES, trashNode } from '../../core/files'
import { notify, store, type FileNode } from '../../core/store'
import { ContextMenu } from '../Horizon'
import { Glyph, Icon } from '../icons'
import type { AppProps } from '../registry'
import { openFile } from './open'

const sizeText = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n > 1e3 ? `${Math.round(n / 1e3)} KB` : `${n} bytes`)

function Preview({ file, back }: { file: FileNode; back: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (file.kind === 'text') return
    let u: string | undefined
    let live = true
    getBlob(file.id).then((b) => { if (!live) return; if (b) setUrl((u = URL.createObjectURL(b))); else setGone(true) }, () => live && setGone(true))
    return () => { live = false; if (u) URL.revokeObjectURL(u) }
  }, [file])
  return (
    <div className="preview">
      <div className="toolbar"><button aria-label="Back" onClick={back}><Glyph name="back" /></button><strong>{file.name}</strong>{url && <a className="btn" href={url} download={file.name}>Download</a>}</div>
      {file.kind === 'image' && url && <img src={url} alt={file.name} />}
      {file.kind === 'text' && <pre>{file.text}</pre>}
      {file.kind === 'other' && <p className="empty">No app here can open this file. You can download it, {sizeText(file.size)}.</p>}
      {gone && <p className="empty">The contents of this file are missing from browser storage. Import it again.</p>}
    </div>
  )
}

export function Files({ arg, front }: AppProps) {
  const files = store.use((s) => s.files)
  const [trail, setTrail] = useState([arg ?? 'desktop'])
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; items: { label: string; run: () => void }[] } | null>(null)
  const here = trail[at]
  const node = files.find((f) => f.id === here)
  const known = here in ROOT_NAMES || (node && !isTrashed(files, node))
  const cwd = known ? here : 'desktop'

  const go = (id: string) => { setTrail([...trail.slice(0, at + 1), id]); setAt(at + 1); setPicked(null) }
  const open = (f: FileNode) => (f.kind === 'folder' || f.kind === 'image' || f.kind === 'other' ? go(f.id) : openFile(f))
  const add = (kind: 'folder' | 'text') => { const id = createNode(cwd, kind === 'folder' ? 'New folder' : 'New note.txt', kind, kind === 'text' ? '' : undefined); setPicked(id); setRenaming(id) }
  const bring = (list: Iterable<File>) => importFiles(list, cwd).catch(() => notify("Couldn't import that", 'Browser storage may be full. Delete something and try again.'))

  if (known && node && node.kind !== 'folder') return <Preview key={node.id} file={node} back={() => (at ? setAt(at - 1) : go(node.parent))} />

  const list = childrenOf(files, cwd)
  const sel = list.find((f) => f.id === picked)
  const path = pathOf(files, cwd)
  return (
    <div className="files" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void bring(e.dataTransfer.files) }}
      onKeyDown={(e) => {
        if (!front || !sel || renaming) return
        if (e.key === 'Delete') trashNode(sel.id)
        if (e.key === 'F2') setRenaming(sel.id)
      }}>
      <div className="toolbar">
        <button aria-label="Back" disabled={!at} onClick={() => setAt(at - 1)}><Glyph name="back" /></button>
        <button aria-label="Forward" disabled={at === trail.length - 1} onClick={() => setAt(at + 1)}><Glyph name="fwd" /></button>
        <button aria-label="Up one folder" disabled={path.length < 2} onClick={() => go(path.at(-2)!.id)}><Glyph name="up" /></button>
        <nav className="crumbs" aria-label="Path">{path.map((p) => <button key={p.id} onClick={() => go(p.id)}>{p.name}</button>)}</nav>
        <button className="btn" onClick={() => add('folder')}>New folder</button>
        <button className="btn" onClick={() => add('text')}>New note</button>
        <button className="btn" onClick={async () => bring(await pickFiles('*/*'))}>Import</button>
      </div>
      <nav className="side" aria-label="Places">{Object.entries(ROOT_NAMES).map(([id, n]) => <button key={id} aria-current={cwd === id} onClick={() => go(id)}>{n}</button>)}</nav>
      <div className="file-grid" onClick={(e) => e.target === e.currentTarget && setPicked(null)}>
        {!list.length && <p className="empty">This folder is empty. Drop files here, or use Import.</p>}
        {list.map((f) => renaming === f.id ? (
          <form key={f.id} className="file" onSubmit={(e) => { e.preventDefault(); (e.currentTarget.elements[0] as HTMLInputElement).blur() }}>
            <Icon name={f.kind} size={48} />
            <input defaultValue={f.name} aria-label="File name" autoFocus onFocus={(e) => e.target.setSelectionRange(0, f.name.includes('.') ? f.name.lastIndexOf('.') : f.name.length)}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.currentTarget.value = f.name; e.currentTarget.blur() } }}
              onBlur={(e) => { renameNode(f.id, e.target.value); setRenaming(null) }} />
          </form>
        ) : (
          <button key={f.id} className="file" aria-pressed={picked === f.id} onClick={(e) => { if (e.detail === 0 || matchMedia('(pointer: coarse)').matches) open(f); else setPicked(f.id) }} onDoubleClick={() => open(f)}
            onContextMenu={(e) => {
              e.preventDefault()
              setPicked(f.id)
              setMenu({ x: e.clientX, y: e.clientY, items: [{ label: 'Open', run: () => open(f) }, { label: 'Rename', run: () => setRenaming(f.id) }, { label: 'Delete', run: () => trashNode(f.id) }] })
            }}>
            <Icon name={f.kind} size={48} /><span>{f.name}</span>
          </button>
        ))}
      </div>
      <footer className="status">
        {sel ? <><span>{sel.name}{sel.kind === 'folder' ? '' : `, ${sizeText(sel.size || (sel.text?.length ?? 0))}`}</span><button className="btn" onClick={() => open(sel)}>Open</button><button className="btn" onClick={() => setRenaming(sel.id)}>Rename</button><button className="btn" onClick={() => trashNode(sel.id)}>Delete</button></>
          : <span>{list.length === 1 ? '1 item' : `${list.length} items`}</span>}
      </footer>
      <ContextMenu menu={menu} close={() => setMenu(null)} />
    </div>
  )
}

export function Bin() {
  const files = store.use((s) => s.files)
  const [sure, setSure] = useState(false)
  const gone = files.filter((f) => f.trashed)
  return (
    <div className="bin">
      <div className="toolbar">
        <span>{gone.length === 1 ? '1 item' : `${gone.length} items`}</span>
        {sure ? <><span>Delete everything for good?</span><button className="btn danger" onClick={() => { destroyNodes(gone.map((f) => f.id)); setSure(false) }}>Delete for good</button><button className="btn" onClick={() => setSure(false)}>Keep</button></>
          : <button className="btn" disabled={!gone.length} onClick={() => setSure(true)}>Empty bin</button>}
      </div>
      {!gone.length && <p className="empty">The bin is empty. Files you delete wait here until you empty it.</p>}
      <ul className="rows">{gone.map((f) => <li key={f.id}><Icon name={f.kind} /><span>{f.name}</span><button className="btn" onClick={() => restoreNode(f.id)}>Restore</button></li>)}</ul>
    </div>
  )
}
