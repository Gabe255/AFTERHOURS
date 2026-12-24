// Two object stores: `kv` holds the app state as one record, `blobs` holds imported media.
let opening: Promise<IDBDatabase> | undefined

const open = () =>
  (opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('afterhours', 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv')
      r.result.createObjectStore('blobs')
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  }))

async function run<T>(store: 'kv' | 'blobs', mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const r = op(tx.objectStore(store))
    // Resolve on commit, not on request success: a full disk fails at commit.
    tx.oncomplete = () => resolve(r.result)
    tx.onerror = tx.onabort = () => reject(tx.error ?? r.error)
  })
}

export const loadState = () => run<unknown>('kv', 'readonly', (s) => s.get('state'))
export const saveState = (v: unknown) => run('kv', 'readwrite', (s) => s.put(v, 'state'))
export const getBlob = (id: string) => run<Blob | undefined>('blobs', 'readonly', (s) => s.get(id))
export const putBlob = (id: string, b: Blob) => run('blobs', 'readwrite', (s) => s.put(b, id))
export const deleteBlob = (id: string) => run('blobs', 'readwrite', (s) => s.delete(id))
export async function wipe() {
  await run('kv', 'readwrite', (s) => s.clear())
  await run('blobs', 'readwrite', (s) => s.clear())
}
