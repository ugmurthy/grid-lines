# @ugm/grid-lines

Dependency-free browser Canvas grids for reference images and blank drawing
templates. Extracted from [artapp's GridWright](https://github.com/ugmurthy/artapp)
without React, upload controls, analytics, or backend code. Includes TypeScript
declarations; ships native ES modules (no separate CommonJS build).

**MIT licensed; not published.** The owner approved the name `@ugm/grid-lines`
and [MIT License](LICENSE). That name returned npm E404 on 2026-11-24, meaning
it is not publicly registered; this is not a reservation or proof of scope access.
This orb is not logged into npm, so ownership/publish access to `@ugm` remains
unverified. `private: true` deliberately prevents publication until an explicit
release decision. See [NOTICE.md](NOTICE.md) for source provenance.

## Try locally

Requires Node 22+ for development and a modern browser with Canvas 2D, native ES
modules, and `Array.prototype.at`. Node can import the API for normalization, but
drawing requires Canvas; no Node canvas implementation is bundled.

```sh
npm ci
npm run build
npm pack                       # builds first; does not publish
# In another project:
npm install /absolute/path/to/ugm-grid-lines-0.1.0.tgz
```

Use a bundler such as Vite for bare imports:

```js
import { renderGridCanvas } from '@ugm/grid-lines'

const canvas = document.querySelector('canvas')
const info = renderGridCanvas(canvas, null, {
  blankWidth: 600,
  blankHeight: 400,
  verticalSpacing: 100,
  horizontalSpacing: 80,
  labelPlacement: 'inside',
  labelCorner: 'bottom-right',
  labelFontSize: 12,
})
console.log(info) // 636×436 output, 6 columns, 5 rows
```

For images, load them first. Intrinsic image dimensions are used, not CSS/display
dimensions. Canvas and ImageBitmap sources also work.

```js
const image = new Image()
image.crossOrigin = 'anonymous' // set before src; server must allow CORS
image.src = '/reference.png'
await image.decode()
renderGridCanvas(canvas, image, {
  showDiagonalGrid: true,
  invertColors: false,
  gridColor: '#cc3344',
  thickness: 2,
})
// Export is intentionally the caller's responsibility:
canvas.toBlob(blob => {
  if (blob) { /* save, upload, or preview this PNG */ }
}, 'image/png')
```

Without a bundler, import the relative `dist/index.js` URL. For a complete offline
example, build then serve the repository with any static HTTP server (for example
`python3 -m http.server 8080`) and open `/examples/`. It demonstrates outside
labels, an inverted image/diagonal grid, and hidden-grid alignment markers.
The example also ships inside the tarball and uses only relative imports.

## Public API

### `renderGridCanvas(canvas, image = null, options = {})`

Resizes and replaces an HTMLCanvasElement or OffscreenCanvas. Pass a **loaded**
HTMLImageElement, ImageBitmap, canvas, or `null` for a blank template. Do not use
the destination as its own source; resizing clears it. Returns:

```ts
{ outputWidth, outputHeight, contentWidth, contentHeight, columnCount, rowCount }
```

Returns `null` when the destination cannot provide a 2D context. Invalid/unloaded
image sources can throw browser Canvas errors. No DOM is accessed at import time.

### `normalizeGridSettings(options = {})`

Returns a fresh settings object merged with `DEFAULT_SETTINGS`. Numeric strings
are accepted; nonfinite numeric values fall back to defaults. Dimensions and
spacing round to integers; other numeric controls retain fractions. Numbers are
clamped as below. Invalid placement/corner values fall back to outside/top-left.
Pass actual booleans for toggles and valid CSS colors for colors; these are not
validated or coerced. Omitted options use defaults.

### Options and defaults

| Option | Default | Meaning / limits |
| --- | --- | --- |
| `blankWidth`, `blankHeight` | `1024` each | Blank content size, 16–8000px; ignored for images |
| `horizontalSpacing` | `100` | Distance between horizontal lines (row height), 1–4000px |
| `verticalSpacing` | `100` | Distance between vertical lines (column width), 1–4000px |
| `gridColor` | `'#c8c6c6'` | CSS stroke color when inversion is off |
| `invertColors` | `true` | White difference-composite strokes invert underlying pixels |
| `thickness` | `2` | 0.5–80px |
| `showGrid` | `true` | Hide lines, diagonals, and labels when false; keep markers |
| `showDiagonalGrid` | `false` | X diagonals in each cell |
| `showLabels` | `true` | Enable border/cell labels |
| `labelFontSize` | `24` | 6–30 **points**, converted at 4/3 pixels per point |
| `labelColor` | `'#000000'` | CSS label color, independent of inversion |
| `labelPlacement` | `'outside'` | `'outside'` or `'inside'` |
| `labelCorner` | `'top-left'` | Inside: top-left, top-right, bottom-left, bottom-right |

Also exports frozen `DEFAULT_SETTINGS` and limits `MIN_CANVAS_SIDE` (16),
`MAX_CANVAS_SIDE` (8000), `MAX_SPACING` (4000), `MAX_THICKNESS` (80),
`MIN_LABEL_FONT_SIZE` (6), `MAX_LABEL_FONT_SIZE` (30). TypeScript types:
`GridOptions`, `GridSettings`, `GridRenderInfo`.

### Preserved drawing rules

- Only whole cells are drawn, centered with equal unused strips. If either a
  whole row or a whole column cannot fit, neither lines nor markers are drawn.
- Boundary strokes are clipped to the grid. Alignment crosses have white outlines
  and black cores; rectangular grids get an additional square-alignment pair.
- Outside labels use zero-based columns (`0`, `1`, …) and lowercase rows (`a`,
  `b`, …, `z`, `aa`, …). Inside labels use `A1`, `A2`, … across and `B1`, … down,
  continuing through `Z`, `AA`, etc. Oversized inside labels clip to their cell.
- Outside labels reserve 56px on every side; other modes reserve 18px. Setting
  `showGrid: false` does **not** change that margin or remove alignment crosses.
- Background: cream (`#fffdf6`) border and white blank content. Font uses Avenir
  Next / Gill Sans / sans-serif; glyph pixels depend on installed fonts.
- Image dimensions are not capped by blank-size limits. Large canvases, 1px
  spacing, and per-cell diagonals/labels can be expensive; callers should constrain
  untrusted workloads. Browser canvas-size and memory limits still apply.
- Cross-origin images without CORS taint the canvas and prevent pixel reads/PNG
  export. This package does not load images, handle uploads, or trigger downloads.

## Development and verification

```sh
npm ci
npx playwright install chromium
npm run check
npm pack --dry-run
```

To reuse an installed Chrome instead of downloading Chromium, set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable before running checks.
Tests use real browser pixels, not mocked Canvas calls. They pack the library,
install the tarball into an isolated consumer, import its public name, compile
consumer TypeScript, render through its installed browser entry, and check PNG
round trips, geometry, labels/corners, markers, image inputs, clipping, and
normalization. No npm authentication is needed and no publication occurs.

## Before publishing

1. Verify ownership/publish access to the `@ugm` scope using the intended npm
   account, and recheck `@ugm/grid-lines` immediately before release.
2. MIT licensing is approved and LICENSE ships in the tarball. Retain its
   copyright and permission notice when redistributing the package.
3. Remove `private: true` only after an explicit release decision. Review version, README and tarball with
   `npm run check` and `npm pack --dry-run`. Ensure no app code or credentials ship.
4. Publication is a separate, explicit owner action. Nothing here publishes or
   creates a release automatically.
