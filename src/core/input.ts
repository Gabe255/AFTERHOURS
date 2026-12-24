// One pad for every device: keyboard, physical controllers and on-screen buttons all feed it.
export const BUTTONS = ['up', 'down', 'left', 'right', 'a', 'b', 'start'] as const
export type Button = (typeof BUTTONS)[number]
export type Pad = Record<Button, boolean>

const KEYS: Record<string, Button> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  Space: 'a', KeyZ: 'a', KeyX: 'b', KeyK: 'a', KeyL: 'b', ShiftLeft: 'b', ShiftRight: 'b', Escape: 'start', KeyP: 'start',
}
const held = new Set<Button>()
// A tap can start and end between two frames; keep it until someone has read it.
const tapped = new Set<Button>()
const touched = new Map<number, Button[]>()

const typing = (t: EventTarget | null) => t instanceof HTMLElement && t.matches('input, textarea, select, [contenteditable]')

export function listenKeys() {
  const down = (e: KeyboardEvent) => {
    const b = KEYS[e.code]
    if (!b || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
    held.add(b)
    if (!e.repeat) tapped.add(b)
    e.preventDefault()
  }
  const up = (e: KeyboardEvent) => { if (e.key === 'Meta') held.clear(); if (KEYS[e.code]) held.delete(KEYS[e.code]) } // a Mac never reports keys let go while Command is down
  const clear = () => { held.clear(); tapped.clear() }
  addEventListener('keydown', down)
  addEventListener('keyup', up)
  addEventListener('blur', clear)
  return () => {
    removeEventListener('keydown', down)
    removeEventListener('keyup', up)
    removeEventListener('blur', clear)
    clear()
  }
}

export function touch(pointer: number, buttons: Button[]) {
  if (buttons.length) { touched.set(pointer, buttons); buttons.forEach((b) => tapped.add(b)) } else touched.delete(pointer)
}
export const releaseTouches = () => touched.clear()

export function readPad(): Pad {
  const p = Object.fromEntries(BUTTONS.map((b) => [b, held.has(b) || tapped.has(b)])) as Pad
  tapped.clear()
  touched.forEach((bs) => bs.forEach((b) => (p[b] = true)))
  for (const g of navigator.getGamepads?.() ?? []) {
    if (!g) continue
    const on = (i: number) => !!g.buttons[i]?.pressed
    p.up ||= on(12) || g.axes[1] < -0.5
    p.down ||= on(13) || g.axes[1] > 0.5
    p.left ||= on(14) || g.axes[0] < -0.4
    p.right ||= on(15) || g.axes[0] > 0.4
    p.a ||= on(0)
    p.b ||= on(1) || on(2)
    p.start ||= on(9)
  }
  return p
}
