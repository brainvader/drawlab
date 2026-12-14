import { isTauri } from '@tauri-apps/api/core'

/** Asks before something that cannot be undone: a native dialog in the app, window.confirm in a plain browser. */
export async function confirmDanger(text: string, title: string): Promise<boolean> {
  if (!isTauri()) return window.confirm(text)
  const { ask } = await import('@tauri-apps/plugin-dialog')
  return ask(text, { title, kind: 'warning' })
}
