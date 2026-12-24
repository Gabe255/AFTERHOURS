import { useState } from 'react'
import { createNode, isTrashed, renameNode, trashNode } from '../../core/files'
import { store } from '../../core/store'
import type { AppProps } from '../registry'

export function Notes({ arg }: AppProps) {
  const files = store.use((s) => s.files)
  const notes = files.filter((f) => f.kind === 'text' && !isTrashed(files, f)).sort((a, b) => b.at - a.at)
  const [picked, setPicked] = useState(arg)
  // Opening a file from elsewhere switches an already open Notes window to it.
  const [seen, setSeen] = useState(arg)
  if (arg !== seen) { setSeen(arg); setPicked(arg) }
  const note = notes.find((n) => n.id === picked) ?? notes[0]
  return (
    <div className="notes">
      <aside>
        <button className="btn" onClick={() => setPicked(createNode('documents', 'New note.txt', 'text', ''))}>New note</button>
        {notes.map((n) => (
          <button key={n.id} className="note" aria-current={n === note} onClick={() => setPicked(n.id)}>
            <strong>{n.name.replace(/\.txt$/, '')}</strong><span>{n.text?.trim().slice(0, 60) || 'Empty'}</span>
          </button>
        ))}
      </aside>
      {note ? (
        <div className="editor">
          <div className="toolbar">
            <input key={note.id + note.name} aria-label="Title" defaultValue={note.name.replace(/\.txt$/, '')}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onBlur={(e) => e.target.value.trim() && renameNode(note.id, note.name.endsWith('.txt') ? `${e.target.value.trim()}.txt` : e.target.value)} />
            <button className="btn" onClick={() => trashNode(note.id)}>Delete</button>
          </div>
          <textarea key={note.id} aria-label="Note" placeholder="Start writing" value={note.text ?? ''}
            onChange={(e) => store.set((s) => { const f = s.files.find((x) => x.id === note.id)!; f.text = e.target.value; f.at = Date.now() })} />
        </div>
      ) : <p className="empty">No notes yet. Create one to start writing.</p>}
    </div>
  )
}
