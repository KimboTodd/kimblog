/**
 * Fullscreen on the first start tap, to hide the browser's address bar and
 * toolbar. Android Chrome supports it; iOS Safari does not allow fullscreen
 * for a web page, so there this does nothing. The iOS route is the home-screen
 * install (Phase 4). Never throws.
 */

/**
 * Asks the browser for fullscreen. Returns false if it could not ask. With
 * `dryRun` (the E2E test API) it only checks that it could ask: a real
 * fullscreen window cannot be resized by the test browser.
 */
export const requestFullscreen = (dryRun = false): boolean => {
  if (typeof document === 'undefined') return false
  const root = document.documentElement
  if (typeof root.requestFullscreen !== 'function') return false
  if (document.fullscreenElement) return false
  if (dryRun) return true
  try {
    const request = root.requestFullscreen({ navigationUI: 'hide' })
    // Browsers reject when the request is not from a user gesture or is denied.
    Promise.resolve(request).catch(() => undefined)
    return true
  } catch {
    return false
  }
}

/**
 * The rule: ask once per page load, and only for a start action (the tap or
 * key is the user gesture the browser requires).
 */
export const shouldRequestFullscreen = (
  alreadyRequested: boolean,
  isStart: boolean,
): boolean => isStart && !alreadyRequested
