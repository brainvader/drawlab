import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './routes'

const renderAt = (path: string) => render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />)

describe('画面を切り替える', () => {
  it('起動直後はプロジェクト一覧が表示される', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { name: 'プロジェクト' })).toBeTruthy()
  })

  it('キャラクリエイターは編集中のキャラクターIDを受け取る', () => {
    renderAt('/chara-creator/sachi')
    expect(screen.getByRole('heading', { name: 'キャラクリエイター' })).toBeTruthy()
    expect(screen.getByText('sachi')).toBeTruthy()
  })

  it('パーツ図鑑とシェイプエディターに遷移できる', () => {
    renderAt('/catalog')
    expect(screen.getByRole('heading', { name: 'パーツ図鑑' })).toBeTruthy()
    renderAt('/shape-editor')
    expect(screen.getByRole('heading', { name: 'シェイプエディター' })).toBeTruthy()
  })
})
