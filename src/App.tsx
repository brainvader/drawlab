import { createHashRouter, RouterProvider } from 'react-router'
import { routes } from './routes'
import './App.css'

// Hash routing: a reload on a deep link must not depend on how the Tauri asset protocol resolves paths.
const router = createHashRouter(routes)

export default function App() {
  return <RouterProvider router={router} />
}
