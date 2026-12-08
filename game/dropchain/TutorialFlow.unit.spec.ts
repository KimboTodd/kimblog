import { expect, test } from '@playwright/test'
import { TutorialFlow } from './TutorialFlow'

test.describe('TutorialFlow.allowsDrop', () => {
  const flow = () =>
    new TutorialFlow(
      { show: () => {}, hide: () => {}, setPrompt: () => {} } as never,
      { loadPreset: () => {}, finished: () => {} },
    )

  test('allows any drop outside the tutorial', () => {
    expect(flow().allowsDrop(0)).toBe(true)
  })

  test('on a move step it allows no drop', () => {
    const f = flow()
    f.start()
    expect(f.step?.goal).toBe('move')
    expect(f.allowsDrop(f.step?.target)).toBe(false)
  })

  test('on a drop step it allows only the marked column', () => {
    const f = flow()
    f.start()
    f.next()
    const target = f.step?.target
    expect(f.step?.goal).toBe('drop')
    expect(f.allowsDrop(target)).toBe(true)
    expect(f.allowsDrop((target ?? 0) + 1)).toBe(false)
    expect(f.allowsDrop(undefined)).toBe(false)
  })
})
