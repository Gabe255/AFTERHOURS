import type { Button } from '../core/input'
import { BLOCKS, block } from './covers'
import { collapse, colorsFor, deal, goalFor, matches, movesFor, points, S, shift, type Board } from './blocks'
import { GH, GW, type Game, type Input, type Play } from './types'

export interface BlockSave { board: Board; score: number; best: number; level: number; cleared: number; moves: number; startScore: number }
const C = 22
const X0 = (GW - S * C) / 2
const Y0 = (GH - S * C) / 2 + 4

const valid = (s: unknown): s is BlockSave => {
  const v = s as BlockSave
  return !!v && Array.isArray(v.board) && v.board.length === S * S && v.board.every((c) => Number.isInteger(c) && c >= 0 && c < BLOCKS.length)
    && [v.score, v.best, v.level, v.cleared, v.moves, v.startScore].every(Number.isFinite)
}
const fresh = (level = 0, score = 0, best = 0): BlockSave => ({ board: deal(colorsFor(level)), score, best, level, cleared: 0, moves: movesFor(level), startScore: score })

export function blockshift(saved: unknown, play: Play): Game {
  let s: BlockSave = valid(saved) ? structuredClone(saved) : fresh()
  let cur = { x: 3, y: 3 }
  let showCursor = false
  let drag: { x: number; y: number; px: number; py: number; axis: 'row' | 'col' | null } | null = null
  // The line being slid right now, in pixels.
  let slide: { axis: 'row' | 'col'; line: number; off: number; to: number } | null = null
  let clearing: { cells: Set<number>; t: number } | null = null
  let fall: { d: number[]; t: number } | null = null
  let chain = 0
  let banner: { text: string; t: number; next?: () => void } | null = null
  let t = 0
  const bits: { x: number; y: number; vx: number; vy: number; life: number; c: number }[] = []
  const pops: { x: number; y: number; text: number; life: number }[] = []
  const held: Partial<Record<Button, number>> = {}

  const settle = () => {
    const cells = matches(s.board)
    if (cells.size) {
      chain++
      const gain = points(cells.size, chain)
      s.score += gain
      s.best = Math.max(s.best, s.score)
      s.cleared += cells.size
      clearing = { cells, t: 0 }
      play('clear', 1 + (chain - 1) * 0.14)
      const first = [...cells][Math.floor(cells.size / 2)]
      pops.push({ x: X0 + (first % S) * C + C / 2, y: Y0 + Math.floor(first / S) * C, text: gain, life: 50 })
      return
    }
    chain = 0
    if (s.cleared >= goalFor(s.level)) {
      play('win')
      const bonus = s.moves * 25
      s.score += bonus
      s.best = Math.max(s.best, s.score)
      banner = { text: bonus ? `Level ${s.level + 1} clear, +${bonus}` : `Level ${s.level + 1} clear`, t: 110, next: () => { s = fresh(s.level + 1, s.score, s.best) } }
    } else if (s.moves <= 0) {
      banner = { text: 'Out of moves, try again', t: 120, next: retry }
    }
  }
  const retry = () => { s = fresh(s.level, s.startScore, s.best); banner = null; clearing = fall = slide = drag = null }
  const commit = (axis: 'row' | 'col', line: number, n: number, off: number) => {
    slide = { axis, line, off, to: n * C }
    if (n % S) { s.moves--; play('shift', 1 + line * 0.05) }
  }

  return {
    step({ pad, hit, pointer }: Input) {
      t++
      for (const b of bits) { b.x += b.vx; b.y += b.vy; b.vy += 0.12; b.life-- }
      for (const p of pops) { p.y -= 0.35; p.life-- }
      for (const list of [bits, pops]) for (let k = list.length - 1; k >= 0; k--) if (list[k].life <= 0) list.splice(k, 1)
      if (banner) { if (--banner.t <= 0) { const n = banner.next; banner = null; n?.() } return }
      if (clearing) {
        if (++clearing.t < 16) return
        for (const i of clearing.cells) for (let k = 0; k < 5; k++) bits.push({ x: X0 + (i % S) * C + C / 2, y: Y0 + Math.floor(i / S) * C + C / 2, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2.4, life: 26, c: s.board[i] })
        const r = collapse(s.board, clearing.cells, colorsFor(s.level))
        s.board = r.board
        clearing = null
        fall = { d: r.fell, t: 0 }
        return
      }
      if (fall) { if (++fall.t >= 22) { fall = null; settle() } return }
      if (slide && !drag) {
        const gap = slide.to - slide.off
        slide.off += Math.sign(gap) * Math.min(Math.abs(gap), 1 + Math.abs(gap) * 0.3)
        if (slide.off !== slide.to) return
        const n = Math.round(slide.to / C)
        if (n % S) { s.board = shift(s.board, slide.axis, slide.line, n); slide = null; settle() }
        slide = null
        return
      }

      // Drag a row or column directly
      const [cx, cy] = [Math.floor((pointer.x - X0) / C), Math.floor((pointer.y - Y0) / C)]
      if (pointer.down && !drag && cx >= 0 && cy >= 0 && cx < S && cy < S) { drag = { x: cx, y: cy, px: pointer.x, py: pointer.y, axis: null }; showCursor = false }
      if (drag) {
        const [dx, dy] = [pointer.x - drag.px, pointer.y - drag.py]
        if (!drag.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 4) drag.axis = Math.abs(dx) > Math.abs(dy) ? 'row' : 'col'
        const off = Math.max(-(S - 1) * C, Math.min((S - 1) * C, drag.axis === 'row' ? dx : dy))
        if (drag.axis) slide = { axis: drag.axis, line: drag.axis === 'row' ? drag.y : drag.x, off, to: off }
        if (!pointer.down) {
          const d = drag
          drag = null
          if (d.axis) commit(d.axis, d.axis === 'row' ? d.y : d.x, Math.round(off / C), off)
        }
        return
      }

      // Buttons: move the cursor, hold A (or B) to slide the line instead
      for (const [b, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]] as const) {
        held[b] = pad[b] ? (held[b] ?? 0) + 1 : 0
        if (!hit[b] && !(held[b]! > 18 && held[b]! % 6 === 0)) continue
        showCursor = true
        if (pad.a || pad.b) { commit(dx ? 'row' : 'col', dx ? cur.y : cur.x, dx + dy, 0); return }
        cur = { x: (cur.x + dx + S) % S, y: (cur.y + dy + S) % S }
      }
      if (hit.a || hit.b) showCursor = true
    },

    draw(g) {
      g.fillStyle = '#241f4a'
      g.fillRect(0, 0, GW, GH)
      // Quiet field of large squares behind the board
      for (let y = 0; y < 6; y++) for (let x = 0; x < 11; x++) {
        g.fillStyle = Math.sin(x * 1.7 + y * 2.3 + t * 0.008) > 0.35 ? '#2b2556' : '#272150'
        g.fillRect(x * 32 - 16, y * 32 - 6, 31, 31)
      }
      g.fillStyle = '#15122e'
      g.fillRect(X0 - 4, Y0 - 4, S * C + 8, S * C + 8)
      g.save()
      g.beginPath()
      g.rect(X0, Y0, S * C, S * C)
      g.clip()
      s.board.forEach((c, i) => {
        const [cx, cy] = [i % S, Math.floor(i / S)]
        let [x, y] = [cx * C, cy * C]
        if (fall && fall.d[i]) {
          const k = fall.t / 22
          // Ease in, then a small bounce at the bottom
          y -= Math.max(0, 1 - k * k * 1.7) * fall.d[i] * C + (k > 0.77 ? Math.sin(((k - 0.77) / 0.23) * Math.PI) * 2 : 0)
        }
        const mine = slide && slide.line === (slide.axis === 'row' ? cy : cx)
        if (mine) {
          const wrap = (v: number) => ((((v + slide!.off + C / 2) % (S * C)) + S * C) % (S * C)) - C / 2
          if (slide!.axis === 'row') x = wrap(x)
          else y = wrap(y)
        }
        const put = (px: number, py: number) => block(g, X0 + Math.round(px), Y0 + Math.round(py), C, c)
        if (clearing?.cells.has(i)) {
          const k = clearing.t / 16
          if (k < 0.45) { put(x, y); g.fillStyle = `rgba(255,248,232,${k * 1.8})`; g.fillRect(X0 + x + 1, Y0 + y + 1, C - 2, C - 2) } else {
            const r = Math.round((1 - (k - 0.45) / 0.55) * C * 0.45)
            g.fillStyle = BLOCKS[c]
            g.fillRect(X0 + x + C / 2 - r, Y0 + y + C / 2 - r, r * 2, r * 2)
          }
          return
        }
        put(x, y)
        // The half that wrapped off one side shows on the other
        if (mine && slide!.axis === 'row' && x < 0) put(x + S * C, y)
        if (mine && slide!.axis === 'col' && y < 0) put(x, y + S * C)
      })
      g.restore()
      if (showCursor) {
        const [x, y] = [X0 + cur.x * C, Y0 + cur.y * C]
        g.fillStyle = t % 40 < 26 ? '#fff6e0' : '#f2b56b'
        for (const [a, b, w, h] of [[-1, -1, 8, 2], [-1, -1, 2, 8], [C - 7, -1, 8, 2], [C - 1, -1, 2, 8], [-1, C - 1, 8, 2], [-1, C - 7, 2, 8], [C - 7, C - 1, 8, 2], [C - 1, C - 7, 2, 8]]) g.fillRect(x + a, y + b, w, h)
      }
      // Progress towards the level, as a column filling up beside the board
      const full = Math.min(1, s.cleared / goalFor(s.level))
      const h = S * C
      g.fillStyle = '#15122e'
      g.fillRect(X0 + h + 14, Y0 - 4, 12, h + 8)
      g.fillStyle = '#f2b56b'
      g.fillRect(X0 + h + 16, Y0 - 2 + Math.round((h + 4) * (1 - full)), 8, Math.round((h + 4) * full))
      for (const b of bits) { g.fillStyle = BLOCKS[b.c]; g.fillRect(Math.round(b.x), Math.round(b.y), 3, 3) }
      for (const p of pops) digits(g, `+${p.text}`, Math.round(p.x), Math.round(p.y))
    },
    save: () => structuredClone(s),
    hud: () => banner ? [banner.text] : [`Level ${s.level + 1}`, `Score ${s.score}`, `${Math.max(0, goalFor(s.level) - s.cleared)} blocks to go`, `${s.moves} moves left`],
    menu: () => [
      { label: 'Restart level', run: retry },
      { label: 'New game', run: () => { s = fresh(0, 0, s.best); retry() } },
    ],
  }
}

const FONT: Record<string, string> = { '+': '000010111010000', 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001010010', 8: '111101111101111', 9: '111101111001111' }
/** Tiny 3x5 numerals, drawn at double size. */
function digits(g: CanvasRenderingContext2D, text: string, cx: number, y: number) {
  const x0 = cx - text.length * 4
  for (const [pass, ox, oy] of [['#15122e', 1, 1], ['#fff6e0', 0, 0]] as const) {
    g.fillStyle = pass
    ;[...text].forEach((ch, n) => [...FONT[ch]].forEach((b, i) => { if (b === '1') g.fillRect(x0 + n * 8 + (i % 3) * 2 + ox, y + Math.floor(i / 3) * 2 + oy, 2, 2) }))
  }
}
