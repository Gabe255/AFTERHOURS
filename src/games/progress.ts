import type { GameId } from '../core/store'
import type { BlockSave } from './blockshift'
import { LEVELS } from './levels'
import { starCount, totalStars, type SkySave } from './skybound'

export function progress(id: GameId, save: unknown): string {
  if (!save) return 'Not started'
  if (id === 'skybound') { const s = save as SkySave; return `${s.done ? 'Finished' : `Island ${s.level + 1} of ${LEVELS.length}`}, ${starCount(s)} of ${totalStars} stars` }
  const b = save as BlockSave
  return `Level ${b.level + 1}, best score ${b.best}`
}
