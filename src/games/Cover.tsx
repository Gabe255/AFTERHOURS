import { useEffect, useRef } from 'react'
import type { GameId } from '../core/store'
import { cover } from './covers'

export function Cover({ id, w = 160, h = 100 }: { id: GameId; w?: number; h?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => cover(ref.current!.getContext('2d')!, id, w, h), [id, w, h])
  return <canvas ref={ref} width={w} height={h} aria-hidden="true" />
}
