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

  it('キャラクリエイターを開くと部位の一覧とプレビューが表示される', async () => {
    renderAt('/chara-creator/sachi')
    expect(screen.getByText('キャラクリエイター')).toBeTruthy()
    expect(await screen.findByRole('navigation', { name: '部位' })).toBeTruthy()
    expect(screen.getByLabelText('キャラクターのプレビュー')).toBeTruthy()
  })

  it('パーツ図鑑とシェイプエディターに遷移できる', () => {
    renderAt('/catalog')
    expect(screen.getByRole('heading', { name: 'パーツ図鑑' })).toBeTruthy()
    renderAt('/shape-editor')
    expect(screen.getByRole('heading', { name: 'シェイプエディター' })).toBeTruthy()
  })
})
