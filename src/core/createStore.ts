import { produce } from 'immer'
import { useSyncExternalStore } from 'react'

export function createStore<T extends object>(initial: T) {
  let value = initial
  const subs = new Set<() => void>()
  const replace = (next: T) => {
    if (next === value) return
    value = next
    subs.forEach((f) => f())
  }
  return {
    get: () => value,
    replace,
    set: (recipe: (draft: T) => void) => replace(produce(value, (d) => void recipe(d as T))),
    subscribe: (f: () => void) => {
      subs.add(f)
      return () => void subs.delete(f)
    },
    /** `select` must return a stable reference: pick from state, do not build. */
    use<S>(select: (s: T) => S): S {
      return useSyncExternalStore(this.subscribe, () => select(value))
    },
  }
}
