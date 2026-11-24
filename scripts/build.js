import { copyFile, mkdir, rm } from 'node:fs/promises'

await rm(new URL('../dist/', import.meta.url), { recursive: true, force: true })
await mkdir(new URL('../dist/', import.meta.url))
for (const file of ['index.js', 'index.d.ts']) {
  await copyFile(new URL(`../src/${file}`, import.meta.url), new URL(`../dist/${file}`, import.meta.url))
}
console.error('Built dist/index.js and dist/index.d.ts')
