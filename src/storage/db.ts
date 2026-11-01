/** The subset of tauri-plugin-sql's Database that storage code depends on. Placeholders are `?`. */
export interface Sql {
  execute(query: string, params?: unknown[]): Promise<unknown>
  select<T>(query: string, params?: unknown[]): Promise<T[]>
}

// Must match DB_URL in src-tauri/src/lib.rs, where the migrations are registered.
const DB_URL = 'sqlite:drawlab.db'

let connection: Promise<Sql> | null = null

export function openDatabase(): Promise<Sql> {
  connection ??= import('@tauri-apps/plugin-sql').then(async ({ default: Database }) => {
    const db = await Database.load(DB_URL)
    return {
      execute: (query, params) => db.execute(query, params),
      select: <T,>(query: string, params?: unknown[]) => db.select<T[]>(query, params),
    }
  })
  return connection
}
