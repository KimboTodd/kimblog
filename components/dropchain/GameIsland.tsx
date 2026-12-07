import { useEffect, useRef, useState } from 'react'
import { EVENTS, EventBus } from '../../game/dropchain/EventBus'
import { createGame } from '../../game/dropchain/main'
import InstructionsModal from './instructionsModal'

// Imports Phaser. Load only via next/dynamic with { ssr: false }.
export default function GameIsland() {
  const parentRef = useRef<HTMLDivElement>(null)
  const [instructionsOpen, setInstructionsOpen] = useState(false)

  useEffect(() => {
    if (!parentRef.current) return
    const params = new URLSearchParams(window.location.search)
    // ?e2e=1 enables window.__DROPCHAIN__ (tests run against the prod build).
    const testApi = params.get('e2e') === '1'
    // E2E runs animations 4× faster; tests can change it via the test API.
    // E2E skips the first-run tutorial unless ?tutorial=1 asks for it.
    const game = createGame(parentRef.current, {
      testApi,
      timingScale: testApi ? 0.25 : 1,
      tutorial: !testApi || params.get('tutorial') === '1',
    })
    const open = () => setInstructionsOpen(true)
    EventBus.on(EVENTS.showInstructions, open)
    // StrictMode runs mount → cleanup → mount; destroying here keeps one game.
    return () => {
      EventBus.off(EVENTS.showInstructions, open)
      game.destroy(true)
    }
  }, [])

  const setOpen = (open: boolean) => {
    setInstructionsOpen(open)
    if (!open) EventBus.emit(EVENTS.instructionsClosed)
  }

  const replayTutorial = () => {
    setOpen(false)
    EventBus.emit(EVENTS.replayTutorial)
  }

  return (
    <>
      <div ref={parentRef} className="h-full w-full" />
      <InstructionsModal
        open={instructionsOpen}
        setOpen={setOpen}
        onReplayTutorial={replayTutorial}
      />
    </>
  )
}
