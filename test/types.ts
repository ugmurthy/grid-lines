import {
  DEFAULT_SETTINGS, renderGridCanvas, normalizeGridSettings,
  type GridOptions, type GridRenderInfo, type GridSettings,
} from '@ugm/grid-lines';

const options: GridOptions = { verticalSpacing: '80', labelPlacement: 'inside', labelCorner: 'bottom-right' };
const normalized: GridSettings = normalizeGridSettings(options);
const canvas = document.createElement('canvas');
const info: GridRenderInfo | null = renderGridCanvas(canvas, null, normalized);
renderGridCanvas(new OffscreenCanvas(100, 100), canvas, DEFAULT_SETTINGS);
renderGridCanvas(canvas, new Image());
declare const bitmap: ImageBitmap;
renderGridCanvas(canvas, bitmap);
// @ts-expect-error Invalid corners should fail at compile time.
renderGridCanvas(canvas, null, { labelCorner: 'middle' });
// @ts-expect-error Application upload records are not image sources.
renderGridCanvas(canvas, { element: new Image() });
void info;
