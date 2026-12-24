import { useEffect, type PointerEvent } from 'react'
import { releaseTouches, touch, type Button } from '../core/input'

/** Directions come from where the thumb is, so it can roll around the pad without lifting. */
function aim(e: PointerEvent<HTMLElement>): Button[] {
  const r = e.currentTarget.getBoundingClientRect()
  const [x, y] = [(e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5]
  if (Math.hypot(x, y) < 0.1) return []
  const out: Button[] = []
  if (Math.abs(x) > Math.abs(y) * 0.5) out.push(x > 0 ? 'right' : 'left')
  if (Math.abs(y) > Math.abs(x) * 0.5) out.push(y > 0 ? 'down' : 'up')
  return out
}
const buzz = () => navigator.vibrate?.(8)
const off = { onPointerUp: (e: PointerEvent) => touch(e.pointerId, []), onPointerCancel: (e: PointerEvent) => touch(e.pointerId, []), onLostPointerCapture: (e: PointerEvent) => touch(e.pointerId, []), onContextMenu: (e: React.MouseEvent) => e.preventDefault() }

export function DPad() {
  useEffect(() => releaseTouches, [])
  return (
    <div className="dpad" aria-hidden="true" {...off}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); touch(e.pointerId, aim(e)); buzz() }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && touch(e.pointerId, aim(e))}><i /><i /></div>
  )
}
export function PadButton({ b, label, className = '' }: { b: Button; label: string; className?: string }) {
  return <div className={`pad-btn ${className}`} aria-hidden="true" {...off} onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); touch(e.pointerId, [b]); buzz() }}>{label}</div>
}
