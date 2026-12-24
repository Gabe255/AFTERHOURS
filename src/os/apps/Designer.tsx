import { useState } from 'react'
import { sfx } from '../../core/audio'
import { EXTRAS, notify, session, store, type State } from '../../core/store'
import { N } from '../../room/render'
import { clampPlace, FLOOR_PATTERNS, freePlace, itemById, ITEMS, overlaps, PALETTES, placeOf, sizeOf, THEMES, WALL_PATTERNS, type Item, type PaletteKey, type Place } from '../../room/scene'

const NAMES: Record<PaletteKey, string> = { wall: 'Walls', floor: 'Floor', wood: 'Furniture wood', rug: 'Rug', bed: 'Bedding', curtain: 'Curtains and chair' }
const LEDS = [['#8a5cff', 'Violet'], ['#ff6f91', 'Rose'], ['#4fa8ff', 'Blue'], ['#3fcf9a', 'Mint'], ['#ff9a4a', 'Amber']]
const DECOR = [{ id: 'posters', label: 'Posters' }, { id: 'pennant', label: 'Pennant' }]
const movable = ITEMS.filter((i) => i.w > 0 && !i.on)
const set = (f: (r: State['room']) => void) => store.set((s) => f(s.room))
const isMixed = (v: string) => v.startsWith('#')

/** Give a piece a quarter turn about its middle, nudging it over if something is in the way. */
export function turnPiece(i: Item) {
  const { room } = store.get()
  const p = placeOf(room, i)
  const [a, b] = [sizeOf(i, p.rot), sizeOf(i, p.rot + 1)]
  const to = clampPlace(i, p.x + (a.w - b.w) / 2, p.y + (a.d - b.d) / 2, (p.rot + 1) % 4)
  const free = overlaps(room, i, to) ? freePlace(room, i, to) : to
  if (!free) return notify('No room to turn that', 'Move something out of the way first.')
  sfx('soft')
  set((r) => { r.place[i.id] = free; if (i.id === 'cat') r.catSpot = 0 })
}

export function RoomDesigner() {
  const room = store.use((s) => s.room)
  const picked = session.use((s) => s.picked)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const chosen = picked && !room.hidden.includes(picked) ? itemById(picked) : undefined
  const pick = (id: string | null) => session.set((s) => void (s.picked = id))

  const moveTo = (i: Item, to: Place) => {
    if (overlaps(room, i, to)) return false
    set((r) => { r.place[i.id] = to; if (i.id === 'cat') r.catSpot = 0 })
    return true
  }
  const toggleItem = (id: string) => {
    if (!room.hidden.includes(id)) { if (picked === id) pick(null); return set((r) => void (r.hidden = r.hidden.filter((h) => h !== id).concat(id))) }
    const i = itemById(id)
    const want = i && placeOf(room, i)
    const to = i && want && overlaps(room, i, want) ? freePlace(room, i, want) : want
    if (i && !to) return notify('The room is full', 'Put something away first.')
    sfx('soft')
    set((r) => { r.hidden = r.hidden.filter((h) => h !== id); if (i && to && i.w && !i.on) r.place[id] = to })
    if (i?.w && !i.on) pick(id)
  }

  return (
    <div className="designer">
      <section>
        <h3>Themes</h3>
        <div className="themes">
          {Object.entries(THEMES).map(([id, t]) => (
            <button key={id} onClick={() => { sfx('chime'); set((r) => void Object.assign(r, t.room)) }}>
              <i>{(['wall', 'floor', 'rug', 'bed', 'curtain'] as const).map((k) => {
                const v = t.room[k]!
                return <b key={k} style={{ background: isMixed(v) ? v : (PALETTES[k] as Record<string, string>)[v] }} />
              })}</i>{t.name}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3>Move things</h3>
        <p className="muted">Drag furniture in the room or on this plan. Tap a piece to turn it or put it away. With keys, the arrows move it and R turns it.</p>
        {chosen && (
          <div className="chosen"><strong>{chosen.label}</strong>
            {!chosen.hung && <button className="btn" onClick={() => turnPiece(chosen)}>Turn</button>}
            {chosen.optional && <button className="btn" onClick={() => toggleItem(chosen.id)}>Put away</button>}
          </div>
        )}
        <div className="plan">
          <svg viewBox={`-2 -2 ${N + 4} ${N + 4}`} role="group" aria-label="Floor plan">
            <rect x="-2" y="-2" width={N + 4} height={N + 4} className="plan-wall" />
            <rect width={N} height={N} className="plan-floor" />
            {movable.filter((i) => !room.hidden.includes(i.id)).map((i) => {
              const home = placeOf(room, i)
              const p = drag?.id === i.id ? clampPlace(i, drag.x, drag.y, home.rot) : home
              const bad = drag?.id === i.id && overlaps(room, i, p)
              const { w, d } = sizeOf(i, home.rot)
              return (
                <g key={i.id} transform={`translate(${p.x} ${p.y})`} tabIndex={0} role="button" aria-label={`Move ${i.label}`} aria-pressed={picked === i.id}
                  className={`plan-item ${i.flat ? 'flat' : ''} ${bad ? 'bad' : ''} ${picked === i.id ? 'picked' : ''}`}
                  onFocus={() => pick(i.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'r' && !i.hung) { e.stopPropagation(); return turnPiece(i) }
                    const step = { ArrowUp: [0, -4], ArrowDown: [0, 4], ArrowLeft: [-4, 0], ArrowRight: [4, 0] }[e.key]
                    if (!step) return
                    e.preventDefault()
                    moveTo(i, clampPlace(i, home.x + step[0], home.y + step[1], home.rot))
                  }}
                  onPointerDown={(e) => {
                    const g = e.currentTarget
                    const k = N / g.ownerSVGElement!.getBoundingClientRect().width
                    const [sx, sy] = [e.clientX, e.clientY]
                    pick(i.id)
                    g.setPointerCapture(e.pointerId)
                    const at = (m: PointerEvent) => ({ id: i.id, x: home.x + (m.clientX - sx) * k, y: home.y + (m.clientY - sy) * k })
                    g.onpointermove = (m) => setDrag(at(m))
                    g.onpointerup = (m) => {
                      g.onpointermove = g.onpointerup = null
                      setDrag(null)
                      const a = at(m)
                      if (Math.hypot(a.x - home.x, a.y - home.y) > 1) moveTo(i, clampPlace(i, a.x, a.y, home.rot))
                    }
                    g.onpointercancel = () => { g.onpointermove = g.onpointerup = null; setDrag(null) }
                  }}>
                  <rect width={w} height={d} />
                  <text x={w / 2} y={d / 2 + 2}>{i.label.split(' ').at(i.id === 'nightstand' ? 0 : -1)}</text>
                </g>
              )
            })}
          </svg>
        </div>
        <button className="btn" onClick={() => { pick(null); set((r) => { r.place = {}; r.hidden = [...EXTRAS]; r.catSpot = 0 }) }}>Reset layout</button>
      </section>
      <section>
        <h3>Furniture</h3>
        <div className="catalog">
          {[...ITEMS.filter((i) => i.optional), ...DECOR].map((i) => (
            <button key={i.id} aria-pressed={!room.hidden.includes(i.id)} onClick={() => toggleItem(i.id)}>{i.label}<small>{room.hidden.includes(i.id) ? 'Add' : 'In the room'}</small></button>
          ))}
        </div>
      </section>
      <section>
        <h3>Colors</h3>
        <label className="pattern">Wallpaper <select value={room.wallPattern} onChange={(e) => set((r) => void (r.wallPattern = e.target.value))}>{Object.entries(WALL_PATTERNS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="pattern">Flooring <select value={room.floorPattern} onChange={(e) => set((r) => void (r.floorPattern = e.target.value))}>{Object.entries(FLOOR_PATTERNS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {(Object.keys(PALETTES) as PaletteKey[]).map((k) => (
          <fieldset key={k} className="swatches">
            <legend>{NAMES[k]}</legend>
            {Object.entries(PALETTES[k]).map(([name, color]) => (
              <button key={name} aria-label={name} title={name} aria-pressed={room[k] === name} style={{ background: color }} onClick={() => set((r) => void (r[k] = name))} />
            ))}
            <label className={`mix ${isMixed(room[k]) ? 'on' : ''}`}>Mix<input type="color" aria-label={`${NAMES[k]}, your own color`}
              value={isMixed(room[k]) ? room[k] : (PALETTES[k] as Record<string, string>)[room[k]] ?? '#888888'} onChange={(e) => set((r) => void (r[k] = e.target.value))} /></label>
          </fieldset>
        ))}
        <fieldset className="swatches">
          <legend>LED strip</legend>
          {LEDS.map(([c, name]) => (
            <button key={c} aria-label={name} title={name} aria-pressed={room.ledOn && room.led === c} style={{ background: c }} onClick={() => set((r) => { r.led = c; r.ledOn = true })} />
          ))}
          <label className={`mix ${room.ledOn && !LEDS.some(([c]) => c === room.led) ? 'on' : ''}`}>Mix<input type="color" aria-label="LED strip, your own color" value={room.led} onChange={(e) => set((r) => { r.led = e.target.value; r.ledOn = true })} /></label>
          <button className="text" aria-pressed={!room.ledOn} onClick={() => set((r) => void (r.ledOn = false))}>Off</button>
        </fieldset>
      </section>
      <section>
        <h3>Weather and sound</h3>
        <div className="checks">
          <label><input type="checkbox" checked={room.liveWeather} onChange={(e) => set((r) => void (r.liveWeather = e.target.checked))} /> Rain when it rains where I am</label>
        </div>
        <p className="muted">Asks for your location and sends it, rounded to about 10 km, to the weather service Open-Meteo.</p>
        <label className="pattern">Rain volume <input type="range" min="0" max="1" step="0.05" value={room.ambience.rain} onChange={(e) => set((r) => void (r.ambience.rain = +e.target.value))} /></label>
        <label className="pattern">Fire crackle <input type="range" min="0" max="1" step="0.05" value={room.ambience.fire ?? 0.5} onChange={(e) => set((r) => void (r.ambience.fire = +e.target.value))} /></label>
      </section>
    </div>
  )
}
