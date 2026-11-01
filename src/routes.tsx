import { useParams } from 'react-router'
import type { RouteObject } from 'react-router'

// Placeholder screens; each is replaced by its ContextMap component as the migration plan reaches it.
function ProjectsPage() {
  return <h1>プロジェクト</h1>
}
function CharaCreatorPage() {
  const { charaId } = useParams()
  return <><h1>キャラクリエイター</h1><p>{charaId}</p></>
}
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
