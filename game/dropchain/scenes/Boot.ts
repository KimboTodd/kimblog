import * as Phaser from 'phaser'
import { generateCellTextures } from '../ui/cellTextures'
import { generatePowerTextures } from '../ui/powerTextures'

const FONT_WAIT_MS = 3000

// Resolves once VT323 is usable so Phaser measures text with the right face.
// Never rejects: on failure or timeout the text falls back to monospace.
function fontReady(): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts) {
    return Promise.resolve()
  }
  const load = document.fonts.load('16px VT323').catch(() => undefined)
  const timeout = new Promise(resolve => setTimeout(resolve, FONT_WAIT_MS))
  return Promise.race([load, timeout])
}

export class Boot extends Phaser.Scene {
  constructor() {
    super('Boot')
  }

  create() {
    generateCellTextures(this)
    generatePowerTextures(this)
    fontReady().then(() => {
      if (this.scene.isActive('Boot')) this.scene.start('Preload')
    })
  }
}
