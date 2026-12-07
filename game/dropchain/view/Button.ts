import type * as Phaser from 'phaser'
import { COLORS } from './layout'

export type Button = {
  bg: Phaser.GameObjects.Rectangle
  label: Phaser.GameObjects.Text
}

/** A bordered, tappable rectangle with a centered label. */
export const addButton = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  onPress: () => void,
  fontSize = 40,
): Button => {
  const bg = scene.add
    .rectangle(x, y, width, height, COLORS.background, 1)
    .setStrokeStyle(4, COLORS.green, 1)
    .setInteractive({ useHandCursor: true })
  const label = scene.add
    .text(x, y, text, {
      fontFamily: 'monospace',
      fontSize: `${fontSize}px`,
      fontStyle: 'bold',
      color: COLORS.greenText,
    })
    .setOrigin(0.5)
  const release = () => bg.setFillStyle(COLORS.background, 1)
  bg.on('pointerdown', () => {
    bg.setFillStyle(COLORS.green, 0.3)
    onPress()
  })
  bg.on('pointerup', release)
  bg.on('pointerout', release)
  return { bg, label }
}
