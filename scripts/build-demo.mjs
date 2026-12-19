import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)

function optionValue(name, argv) {
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === name) {
      const value = argv[i + 1]
      if (!value || value.startsWith('--')) throw new Error(`${name} requires a directory`)
      return value
    }
    if (argv[i].startsWith(`${name}=`)) {
      const value = argv[i].slice(name.length + 1)
      if (!value) throw new Error(`${name} requires a directory`)
      return value
    }
  }
  return ''
}

const outArg = optionValue('--out', args) || process.env.DEMO_OUT_DIR || 'demo'
const outDir = resolve(root, outArg)

async function run(args) {
  await new Promise((resolveRun, reject) => {
    const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit' })
    child.on('error', reject)
    child.on('exit', (code) => {
      if (code === 0) resolveRun()
      else reject(new Error(`node ${args.join(' ')} exited ${code}`))
    })
  })
}

await run([resolve(root, 'scripts/build-client.mjs')])

await mkdir(outDir, { recursive: true })

const result = await build({
  absWorkingDir: root,
  entryPoints: [resolve(root, 'demo-src/boot.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  outfile: resolve(outDir, 'boot.js'),
  write: false,
  jsx: 'automatic',
  logLevel: 'silent',
  define: {
    'process.env.NODE_ENV': '"production"'
  }
})

const boot = result.outputFiles && result.outputFiles[0] ? result.outputFiles[0].text : ''
if (!boot) throw new Error('esbuild returned no demo boot bundle')
const client = await readFile(resolve(root, 'lib/client.js'), 'utf8')
const app = `${boot}\n;\n${client}\n`
await writeFile(resolve(outDir, 'app.js'), app, 'utf8')

/**
 * Write static files as content only. `copyFile` also copies source metadata
 * and fails with EPERM on ACL/FUSE shares where the destination cannot carry
 * that metadata; readFile/writeFile leaves the destination mode to the
 * filesystem and does not touch permissions.
 */
async function writeStatic(source, name) {
  const destination = resolve(outDir, name)
  await writeFile(destination, await readFile(resolve(root, 'demo-src', source)))
}

await writeStatic('index.html', 'index.html')
await writeStatic('skin-host.css', 'host.css')

console.log(JSON.stringify({
  outDir: relative(root, outDir) || '.',
  bootBytes: Buffer.byteLength(boot),
  clientBytes: Buffer.byteLength(client),
  appBytes: Buffer.byteLength(app)
}))
