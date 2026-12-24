export interface Calc { shown: string; acc: number | null; op: string | null; fresh: boolean }
export const START: Calc = { shown: '0', acc: null, op: null, fresh: true }
export const OPS: Record<string, (a: number, b: number) => number> = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b }
/** Trim binary rounding noise: 0.1 + 0.2 reads 0.3. */
const show = (n: number) => (Number.isFinite(n) ? String(+n.toPrecision(12)) : "Can't divide by zero")

export function press(c: Calc, k: string): Calc {
  if (k === 'C') return START
  const broken = Number.isNaN(Number(c.shown))
  if (broken && !/^\d$/.test(k)) return START
  if (/^\d$/.test(k)) {
    const start = c.fresh || broken
    if (!start && c.shown.replace(/\D/g, '').length >= 12) return c
    return { ...c, shown: start || c.shown === '0' ? k : c.shown + k, fresh: false }
  }
  if (k === '.') return c.fresh ? { ...c, shown: '0.', fresh: false } : c.shown.includes('.') ? c : { ...c, shown: `${c.shown}.` }
  if (k === '⌫') return c.fresh ? c : { ...c, shown: c.shown.length > 1 && c.shown !== `-${c.shown.at(-1)}` ? c.shown.slice(0, -1) : '0' }
  if (k === '±') return { ...c, shown: show(-Number(c.shown)) }
  if (k === '%') return { ...c, shown: show(Number(c.shown) / 100), fresh: true }
  const n = Number(c.shown)
  const pending = c.op && c.acc !== null
  if (k === '=') return pending ? { shown: show(OPS[c.op!](c.acc!, n)), acc: null, op: null, fresh: true } : { ...c, fresh: true }
  if (pending && !c.fresh) {
    const v = OPS[c.op!](c.acc!, n)
    return Number.isFinite(v) ? { shown: show(v), acc: v, op: k, fresh: true } : { ...START, shown: show(v) }
  }
  return { shown: c.shown, acc: n, op: k, fresh: true }
}
