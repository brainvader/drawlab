import type { RouteObject } from 'react-router'
import { ProjectsPage } from './pages/ProjectsPage'
import { CharaCreatorPage } from './pages/CharaCreatorPage'
import { CatalogPage } from './pages/CatalogPage'
import { ShapeEditorPage } from './pages/ShapeEditorPage'
import { MobileHomePage } from './pages/mobile/MobileHomePage'
import { MobileCreatorPage } from './pages/mobile/MobileCreatorPage'


export const routes: RouteObject[] = [
  { path: '/', element: <ProjectsPage /> },
  { path: '/chara-creator/:charaId', element: <CharaCreatorPage /> },
  { path: '/catalog', element: <CatalogPage /> },
  { path: '/shape-editor', element: <ShapeEditorPage /> },
  { path: '/m', element: <MobileHomePage /> },
  { path: '/m/:charaId', element: <MobileCreatorPage /> },
]
