import { useEffect, useReducer } from 'react'
import type { AppProps } from '../registry'
import { press, START } from './calc'

const KEYS = ['C', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '⌫', '=']
const TYPED: Record<string, string> = { '/': '÷', '*': '×', '-': '−', Enter: '=', Backspace: '⌫', Escape: 'C', ',': '.' }
const SAY: Record<string, string> = { C: 'Clear', '±': 'Change sign', '⌫': 'Delete digit' }

export function Calculator({ front }: AppProps) {
  const [c, send] = useReducer(press, START)
  useEffect(() => {
    if (!front) return
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || (e.target as HTMLElement).matches('input, textarea')) return
      const k = TYPED[e.key] ?? e.key
      if (KEYS.includes(k)) { e.preventDefault(); send(k) }
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [front])
  return (
    <div className="calc">
      <output aria-live="polite"><small>{c.op ? `${+c.acc!.toPrecision(12)} ${c.op}` : '\u00a0'}</small>{c.shown}</output>
      <div>{KEYS.map((k) => <button key={k} aria-label={SAY[k]} className={k === '=' ? 'eq' : /[\d.]/.test(k) ? 'num' : ''} onClick={() => send(k)}>{k}</button>)}</div>
    </div>
  )
}
