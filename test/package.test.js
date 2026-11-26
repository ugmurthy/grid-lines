import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { test } from 'node:test'
import { chromium } from 'playwright'

const exec = promisify(execFile)
const root = resolve(import.meta.dirname, '..')

test('packed package works in an independent JS/TS and browser consumer', { timeout: 120000 }, async (t) => {
  await mkdir(resolve(root, '.amp/in/orb-backup'), { recursive: true })
  const consumer = await mkdtemp(resolve(root, '.amp/in/orb-backup/consumer-'))
  t.after(() => rm(consumer, { recursive: true, force: true }))
  const manifest = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
  // A publish dry run must still create and install the test's temporary tarball.
  const { stdout } = await exec('npm', ['pack', '--dry-run=false', '--json', '--pack-destination', consumer], { cwd: root })
  const [pack] = JSON.parse(stdout)
  assert.equal(pack.name, '@ugm/grid-lines')
  assert.equal(pack.version, manifest.version)
  assert.equal(pack.filename, `ugm-grid-lines-${manifest.version}.tgz`)
  const files = pack.files.map(file => file.path).sort()
  assert.deepEqual(files, ['LICENSE', 'NOTICE.md', 'README.md', 'dist/index.d.ts', 'dist/index.js', 'examples/index.html', 'package.json'])
  await writeFile(resolve(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
  await exec('npm', ['install', '--dry-run=false', '--ignore-scripts', '--no-audit', '--no-fund', resolve(consumer, pack.filename)], { cwd: consumer })
  const installed = resolve(consumer, 'node_modules/@ugm/grid-lines')
  const metadata = JSON.parse(await readFile(resolve(installed, 'package.json'), 'utf8'))
  assert.equal(metadata.name, '@ugm/grid-lines')
  assert.equal(metadata.version, manifest.version)
  assert.equal(metadata.license, 'MIT')
  assert.equal(await readFile(resolve(installed, 'LICENSE'), 'utf8'), await readFile(resolve(root, 'LICENSE'), 'utf8'))
  const js = await exec(process.execPath, ['--input-type=module', '-e',
    "import { normalizeGridSettings } from '@ugm/grid-lines'; process.stdout.write(String(normalizeGridSettings({verticalSpacing: '83.6'}).verticalSpacing))"], { cwd: consumer })
  assert.equal(js.stdout.trim(), '84')
  await copyFile(resolve(root, 'test/types.ts'), resolve(consumer, 'types.ts'))
  await exec(process.execPath, [resolve(root, 'node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
    '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--target', 'ES2022', 'types.ts'], { cwd: consumer })

  const server = createServer(async (request, response) => {
    const path = resolve(consumer, `.${new URL(request.url, 'http://localhost').pathname}`)
    if (!path.startsWith(consumer + sep)) { response.writeHead(403).end(); return }
    try {
      const data = await readFile(path)
      response.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript' : 'text/html')
      response.end(data)
    } catch { response.writeHead(404).end() }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`http://127.0.0.1:${server.address().port}/node_modules/@ugm/grid-lines/examples/index.html`)
  await page.waitForSelector('html[data-ready="true"]')
  await page.evaluate(async () => { window.grid = await import('../dist/index.js') })

  await t.test('shipped example loads all three drawing modes', async () => {
    assert.equal(await page.title(), '@ugm/grid-lines · Canvas examples')
    assert.deepEqual(await page.locator('output').allTextContents(), [
      '3 columns × 3 rows · 469 × 379px', '3 columns × 3 rows · 393 × 303px', '3 columns × 3 rows · 393 × 303px',
    ])
    assert.deepEqual(errors, [])
  })

  await t.test('whole cells, clipping, inverted/solid strokes, diagonals, and markers', async () => {
    // Bounds are independently calculated fixtures, not derived from renderer output.
    const scenarios = [
      { width: 357, height: 267, x: 100, y: 80, bounds: [28.5, 13.5, 328.5, 253.5], counts: [3, 3], extra: [[268.5, 13.5], [268.5, 253.5]] },
      { width: 267, height: 357, x: 80, y: 100, bounds: [13.5, 28.5, 253.5, 328.5], counts: [3, 3], extra: [[13.5, 268.5], [253.5, 268.5]], image: true, invert: true, diagonal: true },
      { width: 300, height: 240, x: 100, y: 80, bounds: [0, 0, 300, 240], counts: [3, 3], extra: [[240, 0], [240, 240]], diagonal: true },
      { width: 103, height: 83, x: 100, y: 80, bounds: [1.5, 1.5, 101.5, 81.5], counts: [1, 1], extra: [[81.5, 1.5], [81.5, 81.5]] },
      { width: 99, height: 267, x: 100, y: 80, counts: [0, 0] },
      { width: 357, height: 79, x: 100, y: 80, counts: [0, 0] },
    ]
    for (const scenario of scenarios) {
      const result = await page.evaluate(s => {
        const canvas = document.createElement('canvas')
        const source = document.createElement('canvas')
        source.width = s.width; source.height = s.height
        const sourceCtx = source.getContext('2d')
        sourceCtx.fillStyle = '#2163a5'; sourceCtx.fillRect(0, 0, s.width, s.height)
        const options = { blankWidth: s.width, blankHeight: s.height, verticalSpacing: s.x, horizontalSpacing: s.y,
          showLabels: false, thickness: 10, invertColors: Boolean(s.invert), showDiagonalGrid: Boolean(s.diagonal), gridColor: '#000000' }
        const info = window.grid.renderGridCanvas(canvas, s.image ? source : null, options)
        const ctx = canvas.getContext('2d')
        const pixel = (x, y) => Array.from(ctx.getImageData(Math.floor(x + 18), Math.floor(y + 18), 1, 1).data)
        const corners = s.bounds ? [[s.bounds[0], s.bounds[1]], [s.bounds[2], s.bounds[1]],
          [s.bounds[0], s.bounds[3]], [s.bounds[2], s.bounds[3]], ...(s.extra ?? [])] : []
        const markers = () => corners.flatMap(([x, y]) => [[-13, 0], [13, 0], [0, -13], [0, 13]].map(([dx, dy]) => pixel(x + dx, y + dy)))
        const visibleMarkers = markers()
        // Sample inside clipped boundary strokes, not their antialiased outside edge.
        const sampleX = s.bounds ? Math.min(s.bounds[0] + s.x, s.bounds[2] - 2) : 30
        const sampleY = s.bounds ? Math.min(s.bounds[1] + s.y, s.bounds[3] - 2) : 30
        const strokes = s.bounds ? [pixel(sampleX, s.bounds[1] + s.y / 3),
          pixel(s.bounds[0] + s.x / 3, sampleY),
          ...(s.diagonal ? [pixel(s.bounds[0] + s.x / 2, s.bounds[1] + s.y / 2)] : [])] : []
        const background = s.image ? [33, 99, 165, 255] : [255, 255, 255, 255]
        let changedInGutters = 0
        for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) {
          if (s.bounds && x + 1 > s.bounds[0] && y + 1 > s.bounds[1] && x < s.bounds[2] && y < s.bounds[3]) continue
          if (corners.some(([cx, cy]) => Math.abs(x + 0.5 - cx) <= 18 && Math.abs(y + 0.5 - cy) <= 18)) continue
          if (pixel(x, y).some((v, i) => v !== background[i])) changedInGutters++
        }
        const visible = canvas.toDataURL()
        window.grid.renderGridCanvas(canvas, s.image ? source : null, { ...options, showGrid: false })
        const hiddenMarkers = markers()
        const hiddenInterior = s.bounds ? pixel(sampleX, s.bounds[1] + s.y / 3) : pixel(30, 30)
        window.grid.renderGridCanvas(canvas, s.image ? source : null, options)
        return { info, strokes, visibleMarkers, hiddenMarkers, hiddenInterior, background, changedInGutters, restored: canvas.toDataURL() === visible }
      }, scenario)
      assert.deepEqual([result.info.columnCount, result.info.rowCount], scenario.counts)
      assert.deepEqual([result.info.outputWidth, result.info.outputHeight], [scenario.width + 36, scenario.height + 36])
      assert.equal(result.changedInGutters, 0)
      for (const pixel of result.strokes) assert.deepEqual(pixel, scenario.invert ? [222, 156, 90, 255] : [0, 0, 0, 255])
      for (const pixel of result.visibleMarkers) assert.deepEqual(pixel, [0, 0, 0, 255])
      assert.deepEqual(result.hiddenMarkers, result.visibleMarkers)
      assert.deepEqual(result.hiddenInterior, result.background)
      assert.equal(result.restored, true)
    }
  })

  await t.test('native image size, canvas/bitmap/offscreen sources, and lossless PNG export', async () => {
    const result = await page.evaluate(async () => {
      const source = document.createElement('canvas')
      source.width = 357; source.height = 267
      const ctx = source.getContext('2d')
      ctx.fillStyle = '#2163a5'; ctx.fillRect(0, 0, 357, 267)
      const image = new Image(); image.src = source.toDataURL(); await image.decode()
      image.width = 12; image.height = 9
      const canvas = document.createElement('canvas')
      const defaults = window.grid.renderGridCanvas(canvas)
      const info = window.grid.renderGridCanvas(canvas, image, { verticalSpacing: 80 })
      const expected = canvas.toDataURL()
      const pixel = Array.from(canvas.getContext('2d').getImageData(100, 100, 1, 1).data)
      const bitmap = await createImageBitmap(source)
      const equalSources = [source, bitmap].map(input => {
        window.grid.renderGridCanvas(canvas, input, { verticalSpacing: 80 })
        return canvas.toDataURL() === expected
      })
      bitmap.close()
      const offscreen = new OffscreenCanvas(357, 267)
      offscreen.getContext('2d').drawImage(source, 0, 0)
      const destination = new OffscreenCanvas(1, 1)
      const offscreenInfo = window.grid.renderGridCanvas(destination, offscreen, { verticalSpacing: 80 })
      const png = await new Promise(resolve => canvas.toBlob(resolve))
      const decoded = await createImageBitmap(png)
      const exported = document.createElement('canvas'); exported.width = decoded.width; exported.height = decoded.height
      exported.getContext('2d').drawImage(decoded, 0, 0); decoded.close()
      return { defaults, info, pixel, equalSources, offscreenInfo, pngMatches: exported.toDataURL() === expected }
    })
    assert.deepEqual(result.defaults, { outputWidth: 1136, outputHeight: 1136, contentWidth: 1024, contentHeight: 1024, columnCount: 10, rowCount: 10 })
    assert.deepEqual(result.info, { outputWidth: 469, outputHeight: 379, contentWidth: 357, contentHeight: 267, columnCount: 4, rowCount: 2 })
    assert.deepEqual(result.pixel, [33, 99, 165, 255])
    assert.deepEqual(result.equalSources, [true, true])
    assert.deepEqual(result.offscreenInfo, result.info)
    assert.equal(result.pngMatches, true)
  })

  await t.test('outside labels keep border numbering and hidden-grid margins', async () => {
    const result = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      const options = { blankWidth: 357, blankHeight: 267, horizontalSpacing: 80, labelFontSize: 12, labelColor: '#d02070' }
      const info = window.grid.renderGridCanvas(canvas, null, options)
      const reference = document.createElement('canvas'); reference.width = 469; reference.height = 379
      const ctx = reference.getContext('2d')
      ctx.fillStyle = '#fffdf6'; ctx.fillRect(0, 0, 469, 379)
      ctx.font = '700 16px "Avenir Next", "Gill Sans", sans-serif'; ctx.fillStyle = '#d02070'
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      for (const [index, x] of [84.5, 184.5, 284.5, 384.5].entries()) {
        ctx.fillText(String(index), x, 28); ctx.fillText(String(index), x, 351)
      }
      for (const [index, y] of [69.5, 149.5, 229.5, 309.5].entries()) {
        ctx.fillText(['a', 'b', 'c', 'd'][index], 28, y)
        ctx.fillText(['a', 'b', 'c', 'd'][index], 441, y)
      }
      const colored = () => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      const actual = colored(), expected = ctx.getImageData(0, 0, 469, 379).data
      const isLabel = (data, i) => data[i] === 208 && data[i + 1] === 32 && data[i + 2] === 112
      let mismatch = 0, count = 0
      for (let i = 0; i < actual.length; i += 4) {
        if (isLabel(actual, i)) count++
        if (isLabel(actual, i) !== isLabel(expected, i)) mismatch++
      }
      const hiddenInfo = window.grid.renderGridCanvas(canvas, null, { ...options, showGrid: false })
      const hidden = colored()
      let hiddenLabels = 0
      for (let i = 0; i < hidden.length; i += 4) if (isLabel(hidden, i)) hiddenLabels++
      const withoutLabels = window.grid.renderGridCanvas(canvas, null, { ...options, showLabels: false })
      return { info, hiddenInfo, withoutLabels, mismatch, count, hiddenLabels }
    })
    assert.ok(result.count > 100)
    assert.equal(result.mismatch, 0)
    assert.equal(result.hiddenLabels, 0)
    assert.deepEqual(result.hiddenInfo, result.info)
    assert.deepEqual([result.withoutLabels.outputWidth, result.withoutLabels.outputHeight], [393, 303])
  })

  await t.test('inside IDs, all four corners, row rollover, and cell clipping', async () => {
    const results = await page.evaluate(() => {
      const results = []
      for (const corner of ['top-left', 'top-right', 'bottom-left', 'bottom-right']) {
        const canvas = document.createElement('canvas')
        const info = window.grid.renderGridCanvas(canvas, null, { blankWidth: 357, blankHeight: 267, horizontalSpacing: 80,
          labelPlacement: 'inside', labelCorner: corner, labelFontSize: 12, labelColor: '#d02070' })
        const reference = document.createElement('canvas'); reference.width = canvas.width; reference.height = canvas.height
        const ctx = reference.getContext('2d')
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, reference.width, reference.height)
        ctx.font = '700 16px "Avenir Next", "Gill Sans", sans-serif'; ctx.fillStyle = '#d02070'
        ctx.textAlign = corner.endsWith('right') ? 'right' : 'left'
        ctx.textBaseline = corner.startsWith('bottom') ? 'bottom' : 'top'
        const x = corner.endsWith('right') ? 139.5 : 53.5
        const y = corner.startsWith('bottom') ? 104.5 : 38.5
        ;[['A1', 'A2', 'A3'], ['B1', 'B2', 'B3'], ['C1', 'C2', 'C3']].forEach((row, r) =>
          row.forEach((label, c) => ctx.fillText(label, x + c * 100, y + r * 80)))
        const actual = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
        const expected = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        let colored = 0, mismatch = 0
        const isLabel = (data, i) => data[i] === 208 && data[i + 1] === 32 && data[i + 2] === 112
        for (let i = 0; i < actual.length; i += 4) {
          if (isLabel(actual, i)) colored++
          if (isLabel(actual, i) !== isLabel(expected, i)) mismatch++
        }
        results.push({ corner, colored, mismatch, info })
      }
      // Check AA2 independently against reference text in the 27th row, second cell.
      const canvas = document.createElement('canvas')
      window.grid.renderGridCanvas(canvas, null, { blankWidth: 200, blankHeight: 2160, horizontalSpacing: 80,
        labelPlacement: 'inside', labelFontSize: 12, labelColor: '#d02070' })
      const reference = document.createElement('canvas'); reference.width = 100; reference.height = 80
      const ctx = reference.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 100, 80)
      ctx.font = '700 16px "Avenir Next", "Gill Sans", sans-serif'; ctx.textBaseline = 'top'; ctx.fillStyle = '#d02070'; ctx.fillText('AA2', 7, 7)
      const actual = canvas.getContext('2d').getImageData(118, 2098, 100, 80).data
      const expected = ctx.getImageData(0, 0, 100, 80).data
      let rolloverMismatch = 0
      for (let i = 0; i < actual.length; i += 4) {
        const isLabel = data => data[i] === 208 && data[i + 1] === 32 && data[i + 2] === 112
        if (isLabel(actual) !== isLabel(expected)) rolloverMismatch++
      }
      // Large glyphs may be cut off, but must never leak outside a cell.
      window.grid.renderGridCanvas(canvas, null, { blankWidth: 99, blankHeight: 99, verticalSpacing: 10,
        horizontalSpacing: 10, labelPlacement: 'inside', labelFontSize: 30, labelColor: '#d02070' })
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      let leaked = 0, clippedLabelPixels = 0
      for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4
        if (pixels[i] === 208 && pixels[i + 1] === 32 && pixels[i + 2] === 112) {
          clippedLabelPixels++
          if (x < 22 || x > 112 || y < 22 || y > 112) leaked++
        }
      }
      return { corners: results, rolloverMismatch, leaked, clippedLabelPixels }
    })
    for (const result of results.corners) {
      assert.ok(result.colored > 200, result.corner)
      assert.equal(result.mismatch, 0, result.corner)
      assert.deepEqual([result.info.outputWidth, result.info.outputHeight], [393, 303])
    }
    assert.equal(results.rolloverMismatch, 0)
    assert.ok(results.clippedLabelPixels > 0)
    assert.equal(results.leaked, 0)
  })
})
