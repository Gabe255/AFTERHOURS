import { useState } from 'react'
import { store } from '../../core/store'
import { N } from '../../room/render'
import { clampPlace, ITEMS, overlaps, PALETTES, placeOf, type Item, type PaletteKey } from '../../room/scene'

const NAMES: Record<PaletteKey, string> = { wall: 'Walls', floor: 'Floor', wood: 'Furniture wood', rug: 'Rug', bed: 'Bedding', curtain: 'Curtains and chair' }
const LEDS = [['#8a5cff', 'Violet'], ['#ff6f91', 'Rose'], ['#4fa8ff', 'Blue'], ['#3fcf9a', 'Mint'], ['#ff9a4a', 'Amber']]
// The desk carries its lamp and tower along when it moves.
const CARRIES: Record<string, string[]> = { desk: ['desklamp', 'tower'] }
const EXTRAS = [{ id: 'posters', label: 'Posters' }, { id: 'pennant', label: 'Pennant' }]
const movable = ITEMS.filter((i) => i.w > 0 && i.id !== 'desklamp' && i.id !== 'tower')

export function RoomDesigner() {
  const room = store.use((s) => s.room)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)

  const move = (i: Item, x: number, y: number) => {
    const to = clampPlace(i, x, y)
    if (overlaps(room, i, to)) return
    store.set((s) => {
      const from = placeOf(s.room, i)
      for (const id of CARRIES[i.id] ?? []) {
        const c = ITEMS.find((n) => n.id === id)!
        const p = placeOf(s.room, c)
        s.room.place[id] = { x: p.x + to.x - from.x, y: p.y + to.y - from.y }
      }
      s.room.place[i.id] = to
    })
  }
  const toggleItem = (id: string) => store.set((s) => {
    const h = s.room.hidden
    if (h.includes(id)) h.splice(h.indexOf(id), 1)
    else h.push(id)
  })

  return (
    <div className="designer">
      <section>
        <h3>Colors</h3>
        {(Object.keys(PALETTES) as PaletteKey[]).map((k) => (
          <fieldset key={k} className="swatches">
            <legend>{NAMES[k]}</legend>
            {Object.entries(PALETTES[k]).map(([name, color]) => (
              <button key={name} aria-label={name} title={name} aria-pressed={room[k] === name} style={{ background: color }}
                onClick={() => store.set((s) => void (s.room[k] = name))} />
            ))}
          </fieldset>
        ))}
        <fieldset className="swatches">
          <legend>LED strip</legend>
          {LEDS.map(([c, name]) => (
            <button key={c} aria-label={name} title={name} aria-pressed={room.ledOn && room.led === c} style={{ background: c }}
              onClick={() => store.set((s) => { s.room.led = c; s.room.ledOn = true })} />
          ))}
          <button className="text" aria-pressed={!room.ledOn} onClick={() => store.set((s) => void (s.room.ledOn = false))}>Off</button>
        </fieldset>
      </section>
      <section>
        <h3>Floor plan</h3>
        <p className="muted">Drag to move, or select a piece and use the arrow keys. Pieces against a wall slide along it.</p>
        <div className="plan">
          <svg viewBox={`-2 -2 ${N + 4} ${N + 4}`} role="group" aria-label="Floor plan">
            <rect x="-2" y="-2" width={N + 4} height={N + 4} className="plan-wall" />
            <rect width={N} height={N} className="plan-floor" />
            {movable.filter((i) => !room.hidden.includes(i.id)).map((i) => {
              const home = placeOf(room, i)
              const p = drag?.id === i.id ? clampPlace(i, drag.x, drag.y) : home
              const bad = drag?.id === i.id && overlaps(room, i, p)
              return (
                <g key={i.id} transform={`translate(${p.x} ${p.y})`} tabIndex={0} role="button" aria-label={`Move ${i.label}`}
                  className={`plan-item ${i.flat ? 'flat' : ''} ${bad ? 'bad' : ''}`}
                  onKeyDown={(e) => {
                    const d = { ArrowUp: [0, -4], ArrowDown: [0, 4], ArrowLeft: [-4, 0], ArrowRight: [4, 0] }[e.key]
                    if (!d) return
                    e.preventDefault()
                    move(i, home.x + d[0], home.y + d[1])
                  }}
                  onPointerDown={(e) => {
                    const g = e.currentTarget
                    const k = N / g.ownerSVGElement!.getBoundingClientRect().width
                    const [sx, sy] = [e.clientX, e.clientY]
                    g.setPointerCapture(e.pointerId)
                    const at = (m: PointerEvent) => ({ id: i.id, x: home.x + (m.clientX - sx) * k, y: home.y + (m.clientY - sy) * k })
                    g.onpointermove = (m) => setDrag(at(m))
                    g.onpointerup = (m) => { g.onpointermove = g.onpointerup = null; setDrag(null); const a = at(m); move(i, a.x, a.y) }
                    g.onpointercancel = () => { g.onpointermove = g.onpointerup = null; setDrag(null) }
                  }}>
                  <rect width={i.w} height={i.d} />
                  <text x={i.w / 2} y={i.d / 2 + 2}>{i.label.split(' ').at(i.id === 'nightstand' ? 0 : -1)}</text>
                </g>
              )
            })}
          </svg>
        </div>
        <button className="btn" onClick={() => store.set((s) => { s.room.place = {}; s.room.hidden = [] })}>Reset layout</button>
      </section>
      <section>
        <h3>In the room</h3>
        <div className="checks">
          {[...ITEMS.filter((i) => i.optional), ...EXTRAS].map((i) => (
            <label key={i.id}><input type="checkbox" checked={!room.hidden.includes(i.id)} onChange={() => toggleItem(i.id)} /> {i.label}</label>
          ))}
        </div>
      </section>
    </div>
  )
}
