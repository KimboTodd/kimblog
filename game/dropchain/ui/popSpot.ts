/**
 * Where a chain's "+points" pop starts, pure (no Phaser). A row's pop sits at
 * the row's outer end (the end column nearer the chain), a column's pop above
 * the column (in the gap under the staging row). A cell scoring in both its row and
 * its column is two chains, so it gets two pops: they come from different sides and never share a spot.
 */

import type { Chain, Position } from '../../../lib/dropchain/types'
import {
  COLS,
  cellCenterX,
  cellCenterY,
  cellTop,
  GAP,
  STAGING_GAP,
} from './layout'

/** Where a pop starts and how far it drifts (up, away from the board). */
export type PopSpot = { x: number; y: number; rise: number }

/** A column's pop sits in the gap between the staging row and row 1. */
const ABOVE_COLUMN = (STAGING_GAP + GAP) / 2

export const popSpot = (axis: Chain['axis'], cells: Position[]): PopSpot => {
  if (axis === 'column') {
    return {
      x: cellCenterX(cells[0].x),
      y: cellTop(1) - ABOVE_COLUMN,
      rise: 8,
    }
  }
  const middle = cells.reduce((n, c) => n + c.x, 0) / cells.length
  const end = middle < (COLS - 1) / 2 ? 0 : COLS - 1
  return { x: cellCenterX(end), y: cellCenterY(cells[0].y), rise: 50 }
}
