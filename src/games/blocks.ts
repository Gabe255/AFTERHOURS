// Rules of Blockshift, free of drawing and timing.
export const S = 7
export type Board = number[] // S*S colors, row by row

export const colorsFor = (level: number) => Math.min(6, 4 + Math.floor(level / 3))
export const goalFor = (level: number) => 24 + level * 6
export const movesFor = (level: number) => 18 + Math.min(8, level)

/** Slide a whole row or column by n cells; what leaves one side comes back on the other. */
export function shift(b: Board, axis: 'row' | 'col', line: number, n: number): Board {
  const out = [...b]
  for (let i = 0; i < S; i++) {
    const to = (((i + n) % S) + S) % S
    if (axis === 'row') out[line * S + to] = b[line * S + i]
    else out[to * S + line] = b[i * S + line]
  }
  return out
}

/** Cells in any straight run of three or more. */
export function matches(b: Board): Set<number> {
  const hit = new Set<number>()
  const scan = (at: (i: number) => number) => {
    for (let i = 0, run = 1; i < S; i++, run++) {
      if (i + 1 < S && b[at(i)] >= 0 && b[at(i)] === b[at(i + 1)]) continue
      if (run >= 3) for (let k = 0; k < run; k++) hit.add(at(i - k))
      run = 0
    }
  }
  for (let l = 0; l < S; l++) { scan((i) => l * S + i); scan((i) => i * S + l) }
  return hit
}

/** Let blocks above a gap fall, and drop new ones in. `fell` is how many cells each block travelled. */
export function collapse(b: Board, gone: Set<number>, colors: number, rand = Math.random): { board: Board; fell: number[] } {
  const board = Array<number>(S * S)
  const fell = Array<number>(S * S).fill(0)
  for (let x = 0; x < S; x++) {
    let to = S - 1
    for (let y = S - 1; y >= 0; y--) if (!gone.has(y * S + x)) { board[to * S + x] = b[y * S + x]; fell[to * S + x] = to - y; to-- }
    const fresh = to + 1
    for (; to >= 0; to--) { board[to * S + x] = Math.floor(rand() * colors); fell[to * S + x] = fresh }
  }
  return { board, fell }
}

/** A full board with nothing lined up yet. */
export function deal(colors: number, rand = Math.random): Board {
  const b: Board = []
  for (let i = 0; i < S * S; i++) {
    const [x, y] = [i % S, Math.floor(i / S)]
    let c: number
    do c = Math.floor(rand() * colors)
    while ((x > 1 && b[i - 1] === c && b[i - 2] === c) || (y > 1 && b[i - S] === c && b[i - 2 * S] === c))
    b.push(c)
  }
  return b
}
export const points = (cells: number, chain: number) => cells * 10 * chain + Math.max(0, cells - 3) * 15
