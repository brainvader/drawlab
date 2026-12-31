import initSqlJs from 'sql.js'
import type { Database } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import init from '../../src-tauri/src/migrations/0001_init.sql?raw'
import partSvg from '../../src-tauri/src/migrations/0002_part_svg.sql?raw'
import sachi from '../../src-tauri/src/migrations/0003_sachi.sql?raw'
import syncTables from '../../src-tauri/src/migrations/0004_sync.sql?raw'
import referencePhotos from '../../src-tauri/src/migrations/0005_reference_photos.sql?raw'
import type { Sql } from './db'

/**
 * The app database in a browser: SQLite compiled to WebAssembly, running the same migrations as the desktop app. The
 * whole file is kept in IndexedDB and written back shortly after each change.
 */
const migrations = [init, partSvg, sachi, syncTables, referencePhotos]
const store = { db: 'drawlab', table: 'files', key: 'drawlab.db' }

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(store.db, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(store.table)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
async function readFile(): Promise<Uint8Array | null> {
  const db = await idb()
  return new Promise((resolve, reject) => {
    const req = db.transaction(store.table).objectStore(store.table).get(store.key)
    req.onsuccess = () => resolve(req.result instanceof Uint8Array ? req.result : null)
    req.onerror = () => reject(req.error)
  })
}
async function writeFile(bytes: Uint8Array): Promise<void> {
  const db = await idb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store.table, 'readwrite')
    tx.objectStore(store.table).put(bytes, store.key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

/** Runs the migrations the file has not seen yet; how many it has seen is kept in user_version. */
function migrate(db: Database) {
  const done = Number(db.exec('PRAGMA user_version')[0]?.values[0][0] ?? 0)
  for (let i = done; i < migrations.length; i++) { db.exec(migrations[i]); db.exec(`PRAGMA user_version = ${i + 1}`) }
  return done < migrations.length
}

export async function openBrowserDatabase(): Promise<Sql> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const db = new SQL.Database((await readFile()) ?? undefined)
  let timer: ReturnType<typeof setTimeout> | undefined
  const save = () => { clearTimeout(timer); timer = setTimeout(() => void writeFile(db.export()), 300) }
  // Leaving the page must not lose the last change.
  addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); void writeFile(db.export()) } })
  if (migrate(db)) save()
  return {
    execute: async (query, params = []) => { db.run(query, params as never); save() },
    select: async <T,>(query: string, params: unknown[] = []) => {
      const stmt = db.prepare(query, params as never), rows: T[] = []
      while (stmt.step()) rows.push(stmt.getAsObject() as T)
      stmt.free()
      return rows
    },
  }
}
