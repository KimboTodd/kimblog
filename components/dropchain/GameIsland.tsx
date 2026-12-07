import { useEffect, useRef } from 'react'
import { createGame } from '../../game/dropchain/main'

// Imports Phaser. Load only via next/dynamic with { ssr: false }.
export default function GameIsland() {
  const parentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!parentRef.current) return
    const game = createGame(parentRef.current)
    // StrictMode runs mount → cleanup → mount; destroying here keeps one game.
    return () => game.destroy(true)
  }, [])

  return <div ref={parentRef} className="h-full w-full" />
}
