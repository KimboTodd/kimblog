import * as Phaser from 'phaser'
import type { GameOptions } from '../../lib/dropchain/types'
import { DEFAULT_ASSET_BASE, REGISTRY } from './options'
import { Boot } from './scenes/Boot'
import { Play } from './scenes/Play'
import { Preload } from './scenes/Preload'
import { GAME_HEIGHT, GAME_WIDTH } from './view/layout'
import { background, css } from './view/palette'

export type { GameOptions }

export const BACKGROUND = css(background)

export function createGame(
  parent: HTMLElement,
  {
    assetBase = DEFAULT_ASSET_BASE,
    testApi = false,
    timingScale = 1,
    tutorial = true,
  }: GameOptions = {},
): Phaser.Game {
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
    callbacks: {
      preBoot: game => {
        game.registry.set(REGISTRY.assetBase, assetBase.replace(/\/$/, ''))
        game.registry.set(REGISTRY.testApi, testApi)
        game.registry.set(REGISTRY.timingScale, timingScale)
        game.registry.set(REGISTRY.tutorial, tutorial)
      },
    },
  })
}
