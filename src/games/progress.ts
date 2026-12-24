import type { GameId } from '../core/store'
import type { BlockSave } from './blockshift'
import { WALLS, type BricksSave } from './bricks'
import type { CometSave } from './comet'
import { BAKES } from './bakery'
import { tartCount, TARTS, type BiscuitSave } from './biscuit'
import type { NoodleSave } from './noodle'
import { LEVELS } from './levels'
import { starCount, totalStars, type SkySave } from './skybound'

export function progress(id: GameId, save: unknown): string {
  if (!save) return 'Not started'
  if (id === 'skybound') { const s = save as SkySave; return `${s.done ? 'Finished' : `Island ${s.level + 1} of ${LEVELS.length}`}, ${starCount(s)} of ${totalStars} stars` }
  if (id === 'biscuit') { const s = save as BiscuitSave; return `${s.done ? 'Finished' : `Street ${s.level + 1} of ${BAKES.length}`}, ${tartCount(s)} of ${TARTS} tarts` }
  if (id === 'noodle') return `Best score ${(save as NoodleSave).best}`
  if (id === 'bricks') { const s = save as BricksSave; return `Wall ${s.level + 1} of ${WALLS.length}, best score ${s.best}` }
  if (id === 'comet') return `Best score ${(save as CometSave).best}`
  const b = save as BlockSave
  return `Level ${b.level + 1}, best score ${b.best}`
}
