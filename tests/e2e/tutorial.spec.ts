import { devices, expect, type Page, test } from '@playwright/test'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import {
  gridOf,
  TUTORIAL,
  TUTORIAL_DONE_KEY,
  TUTORIAL_SEED,
} from '../../game/dropchain/tutorial'
import {
  CELL,
  cellCenterX,
  cellCenterY,
  GAME_WIDTH,
  GAP,
  TUTORIAL_PANEL,
} from '../../game/dropchain/view/layout'
import {
  createState,
  drop,
  type EngineEvent,
  move,
} from '../../lib/dropchain/engine'
import { cssScale, helpButtonPoint, swipe, toPage } from './dropchainHelpers'

// --- Helpers -------------------------------------------------------------

/** Opens the game with the test API and the first-run tutorial turned on. */
const openGame = async (page: Page) => {
  await page.goto('/dropchain?e2e=1&tutorial=1')
  await expect(page.locator('canvas')).toBeVisible()
  await page.waitForFunction(() => window.__DROPCHAIN__?.ready === true)
}

const tutorial = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.tutorial() ?? null)

const phase = (page: Page) => page.evaluate(() => window.__DROPCHAIN__?.phase)

const activeX = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.state()?.active?.x ?? null)

const doneFlag = (page: Page) =>
  page.evaluate(key => window.localStorage.getItem(key), TUTORIAL_DONE_KEY)

/** Marks the tutorial done before the page's scripts run (a returning player). */
const returningPlayer = (page: Page) =>
  page.addInitScript(
    key => window.localStorage.setItem(key, '1'),
    TUTORIAL_DONE_KEY,
  )

const skipPoint = (page: Page) =>
  toPage(page, TUTORIAL_PANEL.skip.x, TUTORIAL_PANEL.skip.y)

/** A board column, below the tutorial panel. */
const columnPoint = (page: Page, column: number) =>
  toPage(page, cellCenterX(column), cellCenterY(6))

/** Waits until the tutorial leaves step `index` (next step, or the end). */
const waitPastStep = (page: Page, index: number) =>
  page.waitForFunction(
    i => (window.__DROPCHAIN__?.tutorial()?.index ?? Infinity) > i,
    index,
  )

/** Moves the link to `target` one key press at a time. */
const moveWithKeys = async (page: Page, target: number) => {
  for (let x = await activeX(page); x !== null && x !== target; ) {
    const next = x < target ? x + 1 : x - 1
    await page.keyboard.press(x < target ? 'ArrowRight' : 'ArrowLeft')
    await page.waitForFunction(
      n => window.__DROPCHAIN__?.state()?.active?.x === n,
      next,
    )
    x = next
  }
}

/** Plays the current step the way its prompt asks, with the keyboard. */
const playStepWithKeys = async (page: Page) => {
  const info = await tutorial(page)
  if (!info) throw new Error('not in the tutorial')
  const step = TUTORIAL[info.index]
  await moveWithKeys(page, step.target)
  if (step.goal === 'drop') await page.keyboard.press('ArrowDown')
  await waitPastStep(page, info.index)
}

const kinds = (events: EngineEvent[]) => events.map(e => e.type)

// --- The script (pure: engine + tutorial data, no browser) -----------------

test.describe('tutorial script', () => {
  test('a preset starts from its board, plays its queue, then the seed', () => {
    const grid = gridOf([
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '56.....',
    ])
    let state = createState(9, { grid, queue: [3, 6], linksDropped: 4 })
    expect(state.grid).toEqual(grid)
    expect(state.active?.value).toBe(3)
    expect(state.linksDropped).toBe(5)

    state = drop(state).state
    expect(state.active?.value).toBe(6)
    // Once the queue is used up, links come from the seed as in a new game.
    state = drop(state).state
    expect(state.active?.value).toBe(createState(9).active?.value)
  })

  test('each step teaches its lesson when played as prompted', () => {
    const outcome: Record<string, string[]> = {}
    let state = createState(TUTORIAL_SEED)
    for (const step of TUTORIAL) {
      if (step.preset) state = createState(TUTORIAL_SEED, step.preset)
      while (state.active && state.active.x !== step.target) {
        state = move(state, step.target - state.active.x).state
      }
      if (step.goal === 'move') continue
      const result = drop(state)
      outcome[step.id] = kinds(result.events).filter(k => k !== 'dropStep')
      state = result.state
      if (step.id === 'unlock') {
        const scored = result.events.find(e => e.type === 'scored')
        expect(scored?.type === 'scored' && scored.unlocked).toHaveLength(1)
      }
    }
    expect(outcome).toEqual({
      drop: ['landed', 'spawned'],
      chain: ['landed', 'scored', 'spawned'],
      unlock: ['landed', 'scored', 'spawned'],
      combo: ['landed', 'scored', 'gravity', 'scored', 'spawned'],
      push: ['landed', 'spawned', 'rowPushed'],
    })
  })
})

// --- In the game (desktop, keyboard and mouse) ------------------------------

test.describe('DropChain tutorial', () => {
  test('the first Start runs the tutorial; finishing it sets the flag', async ({
    page,
  }) => {
    await openGame(page)
    expect(await doneFlag(page)).toBeNull()
    await page.keyboard.press('s')
    await page.waitForFunction(() => window.__DROPCHAIN__?.tutorial() !== null)
    expect(await tutorial(page)).toMatchObject({
      id: 'move',
      index: 0,
      total: TUTORIAL.length,
      prompt: expect.stringContaining('←'),
    })

    for (let i = 0; i < TUTORIAL.length && (await tutorial(page)); i++) {
      await playStepWithKeys(page)
    }
    expect(await tutorial(page)).toBeNull()
    expect(await phase(page)).toBe('title')
    expect(await doneFlag(page)).toBe('1')
    expect(await page.evaluate(() => window.__DROPCHAIN__?.mismatches)).toBe(0)

    // PLAY (S) now starts a real game.
    await page.keyboard.press('s')
    await page.waitForFunction(() => window.__DROPCHAIN__?.state()?.score === 0)
    expect(await tutorial(page)).toBeNull()
    expect(await phase(page)).toBe('playing')
  })

  test('a drop away from the marked column is rejected', async ({ page }) => {
    await openGame(page)
    await page.keyboard.press('s')
    await page.waitForFunction(() => window.__DROPCHAIN__?.tutorial() !== null)
    await page.keyboard.press('ArrowDown')
    await page.waitForFunction(() => window.__DROPCHAIN__?.rejected === 1)
    expect(await tutorial(page)).toMatchObject({ id: 'move' })
    expect(
      await page.evaluate(() => window.__DROPCHAIN__?.state()?.linksDropped),
    ).toBe(1)
  })

  test('a returning player goes straight to the game', async ({ page }) => {
    await returningPlayer(page)
    await openGame(page)
    await page.keyboard.press('s')
    await page.waitForFunction(() => window.__DROPCHAIN__?.phase === 'playing')
    expect(await tutorial(page)).toBeNull()
  })

  test('SKIP starts a game and sets the flag', async ({ page }) => {
    await openGame(page)
    await page.keyboard.press('s')
    await page.waitForFunction(() => window.__DROPCHAIN__?.tutorial() !== null)
    const skip = await skipPoint(page)
    await page.mouse.click(skip.x, skip.y)
    await page.waitForFunction(() => window.__DROPCHAIN__?.tutorial() === null)
    expect(await phase(page)).toBe('playing')
    expect(
      await page.evaluate(() => window.__DROPCHAIN__?.state()?.linksDropped),
    ).toBe(1)
    expect(await doneFlag(page)).toBe('1')
  })

  test('Replay tutorial in How to play runs it again', async ({ page }) => {
    await returningPlayer(page)
    await openGame(page)
    await page.keyboard.press('s')
    await page.waitForFunction(() => window.__DROPCHAIN__?.phase === 'playing')

    const help = await helpButtonPoint(page)
    await page.mouse.click(help.x, help.y)
    const heading = page.getByRole('heading', { name: 'HOW TO PLAY' })
    await expect(heading).toBeVisible()
    await page.getByRole('button', { name: 'REPLAY TUTORIAL' }).click()
    await expect(heading).toBeHidden()
    await page.waitForFunction(
      () => window.__DROPCHAIN__?.tutorial()?.index === 0,
    )
    // Keys work again once the dialog is gone.
    await playStepWithKeys(page)
    expect(await tutorial(page)).toMatchObject({ id: 'drop' })
  })

  test('without storage the tutorial still runs and SKIP still works', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const fail = () => {
        throw new DOMException('blocked', 'SecurityError')
      }
      Object.defineProperty(window, 'localStorage', { get: fail })
    })
    const errors: Error[] = []
    page.on('pageerror', e => errors.push(e))
    await openGame(page)
    await page.keyboard.press('s')
    await page.waitForFunction(() => window.__DROPCHAIN__?.tutorial() !== null)
    const skip = await skipPoint(page)
    await page.mouse.click(skip.x, skip.y)
    await page.waitForFunction(() => window.__DROPCHAIN__?.phase === 'playing')
    expect(await tutorial(page)).toBeNull()
    expect(errors).toEqual([])
  })
})

// --- On a phone (touch) ------------------------------------------------------

// The `mobile` project only runs *.mobile.spec.ts, so this group emulates the
// Pixel 7 itself (everything but the browser type, which can't change here).
const { defaultBrowserType: _browser, ...pixel7 } = devices['Pixel 7']

test.describe('DropChain tutorial on a phone', () => {
  test.use({ ...pixel7, hasTouch: true })

  test('prompts say tap, and taps on the marked column play the steps', async ({
    page,
  }) => {
    await openGame(page)
    const start = await toPage(page, GAME_WIDTH / 2, cellCenterY(5))
    await page.touchscreen.tap(start.x, start.y)
    await page.waitForFunction(() => window.__DROPCHAIN__?.tutorial() !== null)
    const first = await tutorial(page)
    expect(first?.prompt).toMatch(/^Tap/)

    // SKIP stays a comfortable touch target (≥ 44 CSS px).
    const scale = await cssScale(page)
    expect(TUTORIAL_PANEL.skip.height * scale).toBeGreaterThanOrEqual(44)

    const target = await columnPoint(page, TUTORIAL[0].target)
    await page.touchscreen.tap(target.x, target.y)
    await waitPastStep(page, 0)
    expect(await tutorial(page)).toMatchObject({
      id: 'drop',
      prompt: expect.stringMatching(/^Tap/),
    })
    await page.touchscreen.tap(target.x, target.y)
    await waitPastStep(page, 1)
    expect(await tutorial(page)).toMatchObject({ id: 'chain' })
  })

  test('swipes play the steps too', async ({ page }) => {
    await openGame(page)
    const start = await toPage(page, GAME_WIDTH / 2, cellCenterY(5))
    await page.touchscreen.tap(start.x, start.y)
    await page.waitForFunction(() => window.__DROPCHAIN__?.tutorial() !== null)
    const first = await tutorial(page)
    expect(first?.prompt).toMatch(/swipe/i)

    const pitch = (CELL + GAP) * (await cssScale(page))
    const from = await columnPoint(page, 3)
    // The (3) starts over column 3; the marked column is 1.
    await swipe(page, from, -2 * pitch, 0)
    await waitPastStep(page, 0)
    expect(await tutorial(page)).toMatchObject({ id: 'drop' })
    await swipe(page, from, 0, 2 * pitch)
    await waitPastStep(page, 1)
    expect(await tutorial(page)).toMatchObject({ id: 'chain' })
  })
})
