import { useEffect, useRef, type RefObject } from 'react'
import { BUTTONS, listenKeys, readPad, type Pad } from '../core/input'

/** Move focus around a screen with arrows, a controller or the on-screen pad. A presses, B goes back. */
export function usePadNav(ref: RefObject<HTMLElement | null>, on: boolean, back: () => void) {
  const goBack = useRef(back)
  goBack.current = back
  useEffect(() => {
    if (!on) return
    const stop = listenKeys()
    let prev: Pad = readPad()
    let raf = 0
    const all = () => [...(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input, select') ?? [])].filter((e) => e.offsetParent)
    if (!ref.current?.contains(document.activeElement)) all()[0]?.focus()
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const pad = readPad()
      const hit = BUTTONS.filter((b) => pad[b] && !prev[b])
      prev = pad
      for (const b of hit) {
        const cur = document.activeElement as HTMLElement
        const inside = ref.current?.contains(cur)
        if (b === 'a') { if (inside) cur.click(); continue }
        if (b === 'b' || b === 'start') { goBack.current(); continue }
        const list = all()
        if (!inside) { list[0]?.focus(); continue }
        const c = cur.getBoundingClientRect()
        const [cx, cy] = [c.left + c.width / 2, c.top + c.height / 2]
        const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b]
        let best: HTMLElement | undefined
        let score = Infinity
        for (const e of list) {
          if (e === cur) continue
          const r = e.getBoundingClientRect()
          const [ex, ey] = [r.left + r.width / 2 - cx, r.top + r.height / 2 - cy]
          const along = ex * dx + ey * dy
          if (along < 4) continue
          const v = along + Math.abs(ex * dy + ey * dx) * 2.2
          if (v < score) { score = v; best = e }
        }
        best?.focus()
        best?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); stop() }
  }, [on, ref])
}
