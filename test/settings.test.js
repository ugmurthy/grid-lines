import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS, normalizeGridSettings, renderGridCanvas } from '@ugm/grid-lines'

test('defaults are frozen and normalization does not mutate caller options', () => {
  assert.equal(Object.isFrozen(DEFAULT_SETTINGS), true)
  assert.deepEqual(normalizeGridSettings(), DEFAULT_SETTINGS)
  const options = Object.freeze({ verticalSpacing: '83.6', thickness: 2.25 })
  const result = normalizeGridSettings(options)
  assert.equal(result.verticalSpacing, 84)
  assert.equal(result.horizontalSpacing, 100)
  assert.equal(result.thickness, 2.25)
  assert.equal(options.verticalSpacing, '83.6')
})

test('numeric limits, nonfinite fallback, and invalid label selections', () => {
  const low = normalizeGridSettings({ blankWidth: -1, blankHeight: 0, horizontalSpacing: 0,
    verticalSpacing: -3, thickness: -2, labelFontSize: 0, labelPlacement: 'invalid', labelCorner: 'invalid' })
  assert.deepEqual([low.blankWidth, low.blankHeight, low.horizontalSpacing, low.verticalSpacing,
    low.thickness, low.labelFontSize, low.labelPlacement, low.labelCorner], [16, 16, 1, 1, 0.5, 6, 'outside', 'top-left'])
  const high = normalizeGridSettings({ blankWidth: 9000, blankHeight: 8001, horizontalSpacing: 5000,
    verticalSpacing: 4001, thickness: 81, labelFontSize: 31 })
  assert.deepEqual([high.blankWidth, high.blankHeight, high.horizontalSpacing, high.verticalSpacing,
    high.thickness, high.labelFontSize], [8000, 8000, 4000, 4000, 80, 30])
  for (const value of [NaN, Infinity, -Infinity, 'not-a-number']) {
    assert.equal(normalizeGridSettings({ blankWidth: value }).blankWidth, 1024)
    assert.equal(normalizeGridSettings({ labelFontSize: value }).labelFontSize, 24)
  }
})

test('unavailable 2D context returns null', () => {
  assert.equal(renderGridCanvas({ getContext: () => null }), null)
})
