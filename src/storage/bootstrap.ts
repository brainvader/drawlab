import catalog from '../data/parts-catalog.json'
import { openDatabase } from './db'
import { listUserParts, seedCatalog } from './catalog'
import { definePart } from '../core/part'
import { addCatalogPart } from '../store/creator'
import type { CatalogEntry } from './catalog'

/** Opens the app database (running migrations) and registers the bundled catalog on first launch, then loads the parts registered in the app. */
export async function initStorage() {
  const db = await openDatabase()
  await seedCatalog(db, catalog as CatalogEntry[])
  for (const { entry, svg } of await listUserParts(db)) {
    try { addCatalogPart(definePart(entry, svg)) } catch (e) { console.error(`Failed to load part ${entry.id}`, e) }
  }
  return db
}
