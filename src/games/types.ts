import type { Sfx } from '../core/audio'
import type { Pad } from '../core/input'

export interface Input {
  pad: Pad
  /** Buttons pressed since the last step. */
  hit: Pad
  pointer: { x: number; y: number; down: boolean }
}
export interface Game {
  /** Advance by exactly 1/60 s. */
  step(i: Input): void
  draw(g: CanvasRenderingContext2D): void
  /** Plain data; the same save opens on every device. */
  save(): unknown
  hud(): string[]
  menu(): { label: string; run: () => void }[]
}
export type Play = (name: Sfx, pitch?: number) => void
export const GW = 320
export const GH = 180
