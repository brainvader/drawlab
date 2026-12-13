import type { RouteObject } from 'react-router'
import { ProjectsPage } from './pages/ProjectsPage'
import { CharaCreatorPage } from './pages/CharaCreatorPage'
import { ShapeEditorPage } from './pages/ShapeEditorPage'

// Placeholder screen, replaced by its ContextMap component as the migration plan reaches it.
function CatalogPage() {
  return <h1>パーツ図鑑</h1>
}

export const routes: RouteObject[] = [
  { path: '/', element: <ProjectsPage /> },
  { path: '/chara-creator/:charaId', element: <CharaCreatorPage /> },
  { path: '/catalog', element: <CatalogPage /> },
  { path: '/shape-editor', element: <ShapeEditorPage /> },
]
