import catalog from '../data/parts-catalog.json'
import { openDatabase } from './db'
import { seedCatalog } from './catalog'
import type { CatalogEntry } from './catalog'

/** Opens the app database (running migrations) and registers the bundled catalog on first launch. */
export async function initStorage() {
  const db = await openDatabase()
  await seedCatalog(db, catalog as CatalogEntry[])
  return db
}
