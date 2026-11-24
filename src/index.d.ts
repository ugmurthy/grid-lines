/** All dimensions, spacing, and thickness are pixels; labelFontSize is points. */
export interface GridSettings {
  blankWidth: number;
  blankHeight: number;
  horizontalSpacing: number;
  verticalSpacing: number;
  gridColor: string;
  invertColors: boolean;
  thickness: number;
  showGrid: boolean;
  showDiagonalGrid: boolean;
  showLabels: boolean;
  labelFontSize: number;
  labelColor: string;
  labelPlacement: 'outside' | 'inside';
  labelCorner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}

/** Numeric controls also accept numeric strings, as in HTML input values. */
export type GridOptions = {
  [K in keyof GridSettings]?: GridSettings[K] extends number ? number | string : GridSettings[K];
};

export interface GridRenderInfo {
  outputWidth: number;
  outputHeight: number;
  contentWidth: number;
  contentHeight: number;
  columnCount: number;
  rowCount: number;
}

export const DEFAULT_SETTINGS: Readonly<GridSettings>;
export const MAX_CANVAS_SIDE: 8000;
export const MIN_CANVAS_SIDE: 16;
export const MAX_SPACING: 4000;
export const MAX_THICKNESS: 80;
export const MIN_LABEL_FONT_SIZE: 6;
export const MAX_LABEL_FONT_SIZE: 30;

export function normalizeGridSettings(options?: GridOptions): GridSettings;

/**
 * Resize and replace a destination Canvas. Images must already be loaded.
 * Use null/omitted image for a blank template. Returns null without a 2D context.
 * Do not use the destination as its own image source: resizing clears it.
 */
export function renderGridCanvas(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  image?: HTMLImageElement | ImageBitmap | HTMLCanvasElement | OffscreenCanvas | null,
  options?: GridOptions,
): GridRenderInfo | null;
