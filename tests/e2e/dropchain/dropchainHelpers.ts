import { test as base, expect, type Page } from '@playwright/test'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import { gridOf } from '../../../game/dropchain/tutorialSteps'
import {
  BOARD_TOP,
  cellCenterX,
  cellCenterY,
  GAME_WIDTH,
  HUD,
  SETTINGS_PANEL,
  START_BUTTON,
} from '../../../game/dropchain/ui/layout'
import {
  LINKS_PER_LEVEL,
  LINKS_PER_ROW_PUSH,
} from '../../../lib/dropchain/engine'
import type { Preset } from '../../../lib/dropchain/types'

/** Seed 79, always dropping in the spawn column: scores on the 1st drop. */
export const SCORING_SEED = 79
/** Seed 1: the first link is a (5), so a lone landing never scores. */
export const QUIET_SEED = 1

/**
 * Seed 123: dropping in these columns makes the last drop a 5-beat cascade
 * (about 3 s at real speed), long enough to send input while it plays.
 */
export const CASCADE_SEED = 123
export const CASCADE_PLAN = [4, 0, 3, 6, 2, 5]

/**
 * Starts a game and drops in each column of `plan` through the test API,
 * waiting for `idle` after each drop. Setup only: key and tap handling have
 * their own tests. With `untilOver`, keeps dropping in the spawn column
 * (at most 50 drops) until the game ends.
 */
export const playDrops = (
  page: Page,
  plan: number[],
  { untilOver = false } = {},
) =>
  page.evaluate(
    async ({ plan, untilOver }) => {
      const api = window.__DROPCHAIN__
      if (!api) throw new Error('no test API')
      const idle = () =>
        new Promise<void>(resolve => {
          const check = () =>
            api.idle ? resolve() : requestAnimationFrame(check)
          check()
        })
      const aim = (column: number) => {
        for (let i = 0; i < 7; i++) {
          const x = api.state()?.active?.x ?? column
          if (x === column) return
          api.act(x < column ? 'right' : 'left')
        }
      }
      api.act('start')
      await idle()
      for (const column of plan) {
        aim(column)
        api.act('drop')
        await idle()
      }
      for (let i = 0; untilOver && i < 50 && api.phase === 'playing'; i++) {
        api.act('drop')
        await idle()
      }
    },
    { plan, untilOver },
  )

/**
 * Plays a short game out through a preset board instead of a long run: a
 * lone 1 in column 0 scores (so the run has a score), a 5 fills column 3's
 * last gap, and the next drop into it is blocked: game over. `daily` makes
 * it today's daily.
 */
export const playOut = async (page: Page, daily = false) => {
  await page.evaluate(async d => {
    const api = window.__DROPCHAIN__
    if (!api) throw new Error('no test API')
    // Column 3 is full but for its top cell; the rest is empty.
    const grid = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 7 }, (_, x) =>
        x === 3 && y >= 2 ? [5, 'merged'] : [0, 'clear'],
      ),
    )
    api.stage({ grid: grid as never, queue: [1, 5, 5] }, d)
    const dropAt = async (column: number) => {
      for (let i = 0; i < 7 && api.state()?.active?.x !== column; i++) {
        api.act((api.state()?.active?.x ?? column) < column ? 'right' : 'left')
      }
      api.act('drop')
      await new Promise<void>(resolve => {
        const check = () =>
          api.idle ? resolve() : requestAnimationFrame(check)
        check()
      })
    }
    for (const column of [0, 3, 3]) await dropAt(column)
  }, daily)
  await page.waitForFunction(() => window.__DROPCHAIN__?.phase === 'over')
}

/**
 * Seeds seed 123 and plays every drop of CASCADE_PLAN but the last (fast),
 * then aims the last link and switches animations to `scale` (default real
 * speed; a test that only needs a cascade in flight can pass less). The page
 * must be open (`openGame`, or a shared page after its reset).
 */
export const setUpCascade = async (page: Page, scale = 1) => {
  await seedGame(page, CASCADE_SEED)
  await playDrops(page, CASCADE_PLAN.slice(0, -1))
  const last = CASCADE_PLAN[CASCADE_PLAN.length - 1]
  await page.evaluate(
    ({ column, scale }) => {
      const api = window.__DROPCHAIN__
      if (!api) throw new Error('no test API')
      for (let i = 0; i < 7; i++) {
        const x = api.state()?.active?.x ?? column
        if (x === column) break
        api.act(x < column ? 'right' : 'left')
      }
      api.setTimingScale(scale)
    },
    { column: last, scale },
  )
}

/**
 * Stages a game from `preset` (its `grid` as 8 strings of 7 characters, see
 * `gridOf`) and aims the active link at `column`. Setup for a spec that only
 * checks the next move or two: no scripted drops. The page must be open.
 */
export const stageAt = (
  page: Page,
  { rows, ...preset }: Omit<Preset, 'grid'> & { rows?: string[] },
  column?: number,
) =>
  page.evaluate(
    ({ preset, grid, column }) => {
      const api = window.__DROPCHAIN__
      if (!api) throw new Error('no test API')
      api.stage(grid ? { ...preset, grid } : preset)
      for (let i = 0; column !== undefined && i < 7; i++) {
        const x = api.state()?.active?.x ?? column
        if (x === column) return
        api.act(x < column ? 'right' : 'left')
      }
    },
    { preset, grid: rows && gridOf(rows), column },
  )

/** Drops the active link and waits until its replay finished. */
export const dropAndSettle = (page: Page) =>
  settle(page, async () => {
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
  })

/**
 * The next drop makes the 7th link: it pushes a row. Quiet links (a lone 5
 * never scores), so nothing else happens.
 */
export const ROW_PUSH_STAGE = {
  linksDropped: LINKS_PER_ROW_PUSH - 2,
  queue: [5, 5],
}

/** The next drop is a lone 1 that scores as the level's last link: a level-up. */
export const LEVEL_UP_STAGE = {
  linksDropped: LINKS_PER_LEVEL - 1,
  queue: [1, 5],
}

/** Dropping the first link (a 1) in column 4 breaks three times: a 3-chain. */
export const CHAIN_STAGE = {
  rows: [
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '...1...',
    '1..2132',
  ],
  queue: [1, 5, 5],
}
export const CHAIN_COLUMN = 4

/** Reads one of the test API's counters. */
export const counter = (page: Page, name: 'actions' | 'rejected') =>
  page.evaluate(n => window.__DROPCHAIN__?.[n] ?? 0, name)

export const isIdle = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.idle)

/**
 * Opens the game with the test API and seeds the first game. A seeded start
 * is practice; pass `null` to leave the title's daily start unseeded.
 */
export const openGame = async (
  page: Page,
  seed: number | null = QUIET_SEED,
) => {
  await page.goto('/dropchain?e2e=1')
  await expect(page.locator('canvas')).toBeVisible()
  await page.waitForFunction(() => window.__DROPCHAIN__?.ready === true)
  await seedGame(page, seed)
}

/**
 * Seeds the next game on a page that is already open (a shared page, after
 * its reset). A seeded start is practice; `null` leaves it unseeded.
 */
export const seedGame = async (
  page: Page,
  seed: number | null = QUIET_SEED,
) => {
  if (seed !== null)
    await page.evaluate(s => window.__DROPCHAIN__?.seed(s), seed)
}

export const getState = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.state() ?? null)

export const getPhase = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.phase)

export const getMismatches = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.mismatches)

/**
 * Runs `input` (a key press or tap), waits until the game accepted it, then
 * until its replay finished. Phaser handles keys on the next frame, so
 * waiting for `idle` alone could pass before the input is even seen.
 */
export const settle = async (page: Page, input: () => Promise<void>) => {
  const before = await page.evaluate(() => window.__DROPCHAIN__?.actions ?? 0)
  await input()
  await page.waitForFunction(
    n => (window.__DROPCHAIN__?.actions ?? 0) > n && window.__DROPCHAIN__.idle,
    before,
  )
}

/** The layout on screen (set by the test API; changes with the viewport). */
export const getLayout = (page: Page) =>
  page.evaluate(() => {
    const api = window.__DROPCHAIN__
    if (!api) throw new Error('no test API')
    return { orientation: api.orientation, world: api.world }
  })

/**
 * Logical game coordinates → page coordinates on the canvas. The canvas
 * shows the world's `scrollY` row at its top (landscape crops the top band).
 */
export const toPage = async (page: Page, x: number, y: number) => {
  const box = await page.locator('canvas').boundingBox()
  if (!box) throw new Error('canvas has no box')
  const { world } = await getLayout(page)
  return {
    x: box.x + (x * box.width) / world.width,
    y: box.y + ((y - world.scrollY) * box.height) / world.height,
  }
}

/** Center of a board column (in the middle of the board). */
export const columnPoint = (page: Page, column: number) =>
  toPage(page, cellCenterX(column), cellCenterY(4))

/** The overlay's START/RESTART button (see ui/Hud.ts). */
export const startButtonPoint = (page: Page) =>
  toPage(page, START_BUTTON.x, START_BUTTON.y)

/**
 * The title box: its whole frame is the start target. Tap near the top, clear
 * of the settings gear, in both orientations.
 */
export const titleBoxPoint = (page: Page) =>
  toPage(page, GAME_WIDTH / 2, BOARD_TOP + 150)

/** The HUD's gear button, wherever the current layout puts it. */
export const hudPoint = async (page: Page, name: 'settings') => {
  const { orientation } = await getLayout(page)
  const { x, y } = HUD[orientation][name]
  return toPage(page, x, y)
}

/** A row of the settings panel (open it first with `openSettings`). */
export const settingsRowPoint = (
  page: Page,
  row: keyof typeof SETTINGS_PANEL.rows,
) => {
  const { x, y } = SETTINGS_PANEL.rows[row]
  return toPage(page, x, y)
}

/** Clicks (or taps) a page point. */
const press = async (
  page: Page,
  { x, y }: { x: number; y: number },
  via: 'mouse' | 'touch',
) => {
  if (via === 'touch') await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}

/** Opens the settings panel with its gear and waits until it shows. */
export const openSettings = async (
  page: Page,
  via: 'mouse' | 'touch' = 'mouse',
) => {
  await press(page, await hudPoint(page, 'settings'), via)
  await page.waitForFunction(() => window.__DROPCHAIN__?.settingsOpen === true)
}

/** Closes the settings panel by tapping the gear's spot (the backdrop). */
export const closeSettings = async (
  page: Page,
  via: 'mouse' | 'touch' = 'mouse',
) => {
  await press(page, await hudPoint(page, 'settings'), via)
  await page.waitForFunction(() => window.__DROPCHAIN__?.settingsOpen === false)
}

/** Clicks a row of the open settings panel. */
export const clickSettingsRow = async (
  page: Page,
  row: keyof typeof SETTINGS_PANEL.rows,
  via: 'mouse' | 'touch' = 'mouse',
) => press(page, await settingsRowPoint(page, row), via)

/** CSS pixels per logical game pixel (after FIT scaling). */
export const cssScale = async (page: Page) => {
  const box = await page.locator('canvas').boundingBox()
  if (!box) throw new Error('canvas has no box')
  const { world } = await getLayout(page)
  return box.width / world.width
}

/** Waits until the layout switches to `orientation` (after a resize). */
export const waitForOrientation = (page: Page, orientation: string) =>
  page.waitForFunction(
    o => window.__DROPCHAIN__?.orientation === o,
    orientation,
  )

/**
 * A finger swipe of `dx`, `dy` CSS px from page point `from`, sent as real
 * touch events (CDP) so it counts as a flick.
 */
export const swipe = async (
  page: Page,
  from: { x: number; y: number },
  dx: number,
  dy: number,
) => {
  const cdp = await page.context().newCDPSession(page)
  const touch = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    x: number,
    y: number,
  ) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    })
  // Sent back to back (CDP keeps their order) so the flick is well under
  // the swipe time limit even on a busy machine.
  await Promise.all([
    touch('touchStart', from.x, from.y),
    touch('touchMove', from.x + dx / 2, from.y + dy / 2),
    touch('touchMove', from.x + dx, from.y + dy),
    touch('touchEnd', from.x + dx, from.y + dy),
  ])
  await cdp.detach()
}

let sharedPage: Page | null = null

/**
 * `test` whose `page` is the one shared by the enclosing `shareGame` group
 * (instead of a fresh page per test), so a spec's tests read as usual.
 */
export const sharedTest = base.extend({
  page: async ({}, use) => {
    if (!sharedPage) throw new Error('call shareGame() inside the describe')
    await use(sharedPage)
  },
})

/**
 * Call inside a `test.describe`: opens one game page for the whole group
 * (`prepare` runs on it first, e.g. to save settings before load), resets it
 * before each test and closes it after. Tests start on the title with the
 * default timing and zero counts; they seed with `seedGame`. Use it only for
 * groups that do not depend on saved state: localStorage carries from test to
 * test on a shared page.
 */
export const shareGame = (prepare?: (page: Page) => Promise<void>) => {
  // One worker runs the group in order, so the page is shared.
  base.describe.configure({ mode: 'default' })
  base.beforeAll(async ({ browser }) => {
    sharedPage = await browser.newPage()
    await prepare?.(sharedPage)
    await openGame(sharedPage, null)
  })
  base.beforeEach(async () => {
    await sharedPage?.evaluate(() => window.__DROPCHAIN__?.reset())
  })
  base.afterAll(async () => {
    await sharedPage?.close()
    sharedPage = null
  })
}
