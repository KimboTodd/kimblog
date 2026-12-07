/**
 * The cue vocabulary: what just happened in the game, as plain data (no
 * Phaser). Owner: the Play scene (and ReplayDirector) emit cues and decide
 * only WHEN; they never pick sounds or effects. Sound owner: `sound/cueSound.ts`
 * maps cues to sounds. Graphics owner: `fx/cueFx.ts` maps cues to shake, flash,
 * pops and the meter pulse. To change how a moment sounds or looks, edit those
 * modules; to add a moment, add a cue here and emit it from the scene.
 */

/** A cell position on the board. */
export type CueCell = { x: number; y: number }

export type Cue =
  /** The staged link moved from column `from` to `to` (a tick if they differ). */
  | { type: 'move'; from: number; to: number }
  /** The dropped link starts to fall. */
  | { type: 'drop' }
  /** The dropped link hit its cell. */
  | { type: 'land' }
  /** Blocks fall after a score or row push: `groups` merged falling groups. */
  | { type: 'fall'; groups: number }
  /** Cascade beat `n` (1-based) breaks: its ladder note, the 3-chain shake. */
  | { type: 'beat'; n: number }
  /** Beat `n`'s "+points" pop over its chain `cells`. */
  | { type: 'popBeat'; n: number; points: number; cells: CueCell[] }
  /** A cascade's total lands on the score; `beat` is the next ladder step. */
  | { type: 'scoreCommit'; beat: number }
  /** The pip meter is full: the row push is due. */
  | { type: 'pushWarn' }
  /** A row was pushed up from below. */
  | { type: 'rowPush' }
  | { type: 'gameOver' }
  /** The level went up. */
  | { type: 'levelUp' }
