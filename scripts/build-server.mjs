// Builds the Rust server for Workers; called by wrangler.
// worker-build must match the worker crate, so it is kept in server/.tools.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const server = join(import.meta.dirname, '..', 'server')
const tools = join(server, '.tools')
const bin = join(tools, 'bin', process.platform === 'win32' ? 'worker-build.exe' : 'worker-build')

if (!existsSync(bin)) {
  execFileSync('cargo', ['install', 'worker-build@^0.9', '--root', tools], { stdio: 'inherit' })
}
execFileSync(bin, ['--release'], { cwd: server, stdio: 'inherit' })
