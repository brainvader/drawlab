import { DatabaseSync } from 'node:sqlite'
import schema from '../../src-tauri/src/migrations/0001_init.sql?raw'
import partSvg from '../../src-tauri/src/migrations/0002_part_svg.sql?raw'
import syncTables from '../../src-tauri/src/migrations/0004_sync.sql?raw'
import referencePhotos from '../../src-tauri/src/migrations/0005_reference_photos.sql?raw'
import type { Sql } from './db'

/** Test double: an in-memory SQLite with the same migrations the app runs. */
export function memoryDb(): Sql {
  const db = new DatabaseSync(':memory:')
  db.exec(schema)
  db.exec(partSvg)
  db.exec(syncTables)
  db.exec(referencePhotos)
  return {
    execute: async (query, params = []) => db.prepare(query).run(...(params as never[])),
    select: async <T,>(query: string, params: unknown[] = []) => db.prepare(query).all(...(params as never[])) as T[],
  }
}
