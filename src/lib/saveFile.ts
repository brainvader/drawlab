import { isTauri } from '@tauri-apps/api/core'

/** Saves through the native save dialog in the app, or as a download in a plain browser. Returns false if the user cancelled. */
export async function saveFile(data: string | Blob, filename: string, filter: { name: string; extensions: string[] }): Promise<boolean> {
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const path = await save({ defaultPath: filename, filters: [filter] })
    if (!path) return false
    const { writeFile, writeTextFile } = await import('@tauri-apps/plugin-fs')
    if (typeof data === 'string') await writeTextFile(path, data)
    else await writeFile(path, new Uint8Array(await data.arrayBuffer()))
    return true
  }
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data]) : data)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
