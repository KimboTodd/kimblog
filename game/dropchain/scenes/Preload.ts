import * as Phaser from 'phaser'

// Asset loading (audio) lands in task 1e.
export class Preload extends Phaser.Scene {
  constructor() {
    super('Preload')
  }

  create() {
    this.scene.start('Play')
  }
}
