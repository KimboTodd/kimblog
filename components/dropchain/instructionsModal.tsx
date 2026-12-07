import { CellState } from '../../lib/dropchain/types'
import Cell from './cell'

type Props = {
  open: boolean
  setOpen: (open: boolean) => void
  onReplayTutorial: () => void
}

/** A row (or column) of example links, drawn with the React game's cells. */
const Example = ({
  caption,
  values,
  column = false,
}: {
  caption: string
  values: number[]
  column?: boolean
}) => (
  <div className="border border-green-500 border-dashed p-3">
    <p className="pb-2 font-mono text-green-500 text-sm">{caption}</p>
    <div
      className={`m-auto grid border-4 border-green-600 border-double ${
        column ? 'w-12 grid-cols-1' : 'w-36 grid-cols-3'
      }`}
    >
      {values.map((value, i) => (
        <Cell
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed example cells
          key={i}
          cell={[value, CellState.Clear]}
          fill={value}
          stagingRow={false}
        />
      ))}
    </div>
  </div>
)

const InstructionsModal = ({ open, setOpen, onReplayTutorial }: Props) => {
  if (!open) return null
  const button =
    'inline-flex w-full justify-center border-2 border-green-500 px-3 py-2 font-mono font-semibold text-green-500 text-sm hover:border-double sm:w-auto'
  return (
    <div
      className="relative z-10"
      aria-labelledby="modal-title"
      role="dialog"
      aria-modal="true"
    >
      <div className="fixed inset-0 bg-slate-900/75" />
      <div className="fixed inset-0 z-10 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-3">
          <div className="w-full max-w-2xl border-4 border-green-500 border-double bg-slate-900 p-4 font-mono text-green-500">
            <h3 className="font-semibold text-base leading-6" id="modal-title">
              HOW TO PLAY
            </h3>
            <ul className="my-3 list-disc space-y-1 pl-5 text-sm">
              <li>Drop numbered links into the columns.</li>
              <li>
                A link breaks when its number equals the length of its chain:
                the unbroken run of links in its row or column.
              </li>
              <li>
                A break unlocks any (0) next to it. Links fall into the gaps and
                can break again for a combo.
              </li>
              <li>
                Every 7th link pushes a row of (0)s up. If the stack reaches the
                top, the game is over.
              </li>
            </ul>
            <p className="mb-3 text-sm">
              Keys: ← → move, ↓ drop, S start. Touch: tap a column to aim, tap
              it again to drop.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Example
                caption="A chain of 3: the (3) breaks; the (5) and (6) don't."
                values={[5, 3, 6]}
              />
              <Example
                caption="A column of 3: the (3) breaks and unlocks the (0) below it."
                values={[5, 3, 8]}
                column
              />
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className={button}
              >
                CLOSE
              </button>
              <button
                type="button"
                onClick={onReplayTutorial}
                className={button}
              >
                REPLAY TUTORIAL
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default InstructionsModal
