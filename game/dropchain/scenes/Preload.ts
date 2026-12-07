import * as Phaser from 'phaser'
import { loadSounds } from '../audio'
import { DEFAULT_ASSET_BASE, REGISTRY } from '../options'

export class Preload extends Phaser.Scene {
  constructor() {
    super('Preload')
  }

  preload() {
    const base: string =
      this.registry.get(REGISTRY.assetBase) ?? DEFAULT_ASSET_BASE
    loadSounds(this, base)
  }

  create() {
    this.scene.start('Play')
  }
}
