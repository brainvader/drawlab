import type { RouteObject } from 'react-router'
import { ProjectsPage } from './pages/ProjectsPage'
import { CharaCreatorPage } from './pages/CharaCreatorPage'

// Placeholder screens; each is replaced by its ContextMap component as the migration plan reaches it.
function CatalogPage() {
  return <h1>パーツ図鑑</h1>
}
function ShapeEditorPage() {
  return <h1>シェイプエディター</h1>
}

export const routes: RouteObject[] = [
  { path: '/', element: <ProjectsPage /> },
  { path: '/chara-creator/:charaId', element: <CharaCreatorPage /> },
  { path: '/catalog', element: <CatalogPage /> },
  { path: '/shape-editor', element: <ShapeEditorPage /> },
]
