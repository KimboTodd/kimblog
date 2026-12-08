/**
 * The palette is the single source of truth for colour. The CSS page
 * background cannot import it, so this pins the two together.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import {
  background,
  css,
  gridGreen,
  NES,
} from '../../game/dropchain/view/palette'

const stylesheet = readFileSync('pages/dropchain/styles.module.css', 'utf8')

/** The `property` value declared in the first rule that matches `selector`. */
const declared = (selector: string, property: string): string | undefined => {
  const rule = new RegExp(`${selector}\\s*{([^}]*)}`).exec(stylesheet)?.[1]
  return new RegExp(`${property}:\\s*([^;]+);`).exec(rule ?? '')?.[1].trim()
}

test.describe('palette', () => {
  test('the page background is the palette background', () => {
    expect(declared('\\.container', 'background')).toBe(css(background))
  })

  test('the loading text is the grid green', () => {
    expect(declared('\\.loading', 'color')).toBe(css(gridGreen))
  })

  test('entries 0x20-0x3F are not supplied', () => {
    expect(NES).toHaveLength(64)
    expect(NES.slice(32).every(entry => entry === null)).toBe(true)
  })
})
