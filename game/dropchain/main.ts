import * as Phaser from 'phaser'
import { Boot } from './scenes/Boot'
import { Play } from './scenes/Play'
import { Preload } from './scenes/Preload'

export const GAME_WIDTH = 720
export const GAME_HEIGHT = 1280
export const BACKGROUND = '#0f172a' // slate-900

export function createGame(parent: HTMLElement): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.WEBGL,
    parent,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: BACKGROUND,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    input: { activePointers: 1 },
    scene: [Boot, Preload, Play],
  })
}
