import { expect, test } from '@playwright/test'
import { COLS, cellCenterX, cellCenterY } from './layout'
import { popSpot } from './popSpot'

test.describe('popSpot', () => {
  test('a row pops at its outer end, on the side nearer the chain', () => {
    const left = popSpot('row', [
      { x: 1, y: 5 },
      { x: 2, y: 5 },
    ])
    const right = popSpot('row', [
      { x: 4, y: 5 },
      { x: 5, y: 5 },
    ])
    expect(left).toMatchObject({ x: cellCenterX(0), y: cellCenterY(5) })
    expect(right).toMatchObject({ x: cellCenterX(COLS - 1), y: cellCenterY(5) })
  })

  test('a column pops above the column, clear of the board rows', () => {
    const spot = popSpot('column', [
      { x: 3, y: 6 },
      { x: 3, y: 7 },
    ])
    expect(spot.x).toBe(cellCenterX(3))
    expect(spot.y).toBeLessThan(cellCenterY(1))
  })

  test('a cell in both its row and its column gets two different spots', () => {
    // A lone 1 breaks as a row of one and a column of one.
    const cell = { x: 3, y: 7 }
    const row = popSpot('row', [cell])
    const column = popSpot('column', [cell])
    expect([row.x, row.y]).not.toEqual([column.x, column.y])
    // Neither sits on the cell that burst.
    expect([row.x, row.y]).not.toEqual([cellCenterX(3), cellCenterY(7)])
    expect([column.x, column.y]).not.toEqual([cellCenterX(3), cellCenterY(7)])
  })
})
