import { expect, test } from '@playwright/test'
import { requestFullscreen, shouldRequestFullscreen } from './fullscreen'

test.describe('shouldRequestFullscreen', () => {
  test('asks on the first start', () => {
    expect(shouldRequestFullscreen(false, true)).toBe(true)
  })

  test('does not ask again once asked', () => {
    expect(shouldRequestFullscreen(true, true)).toBe(false)
  })

  test('does not ask for anything but a start', () => {
    expect(shouldRequestFullscreen(false, false)).toBe(false)
  })
})

test.describe('requestFullscreen', () => {
  const stubDocument = (value: unknown) => {
    Object.defineProperty(globalThis, 'document', {
      value,
      configurable: true,
      writable: true,
    })
  }
  test.afterEach(() => {
    Reflect.deleteProperty(globalThis, 'document')
  })

  test('says no, without throwing, when there is no document', () => {
    expect(requestFullscreen()).toBe(false)
  })

  test('says no when the page cannot request fullscreen', () => {
    stubDocument({ documentElement: {} })
    expect(requestFullscreen()).toBe(false)
  })

  test('says no when the request throws', () => {
    stubDocument({
      documentElement: {
        requestFullscreen: () => {
          throw new Error('denied')
        },
      },
    })
    expect(requestFullscreen()).toBe(false)
  })

  test('says yes when asked, and ignores a rejected request', () => {
    const asked: unknown[] = []
    stubDocument({
      documentElement: {
        requestFullscreen: (options: unknown) => {
          asked.push(options)
          return Promise.reject(new Error('not a gesture'))
        },
      },
    })
    expect(requestFullscreen()).toBe(true)
    expect(asked).toHaveLength(1)
  })

  test('a dry run says yes without asking', () => {
    const asked: unknown[] = []
    stubDocument({
      documentElement: { requestFullscreen: () => asked.push(1) },
    })
    expect(requestFullscreen(true)).toBe(true)
    expect(asked).toEqual([])
  })
})
