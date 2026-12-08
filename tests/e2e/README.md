# DropChain tests: where to look

Before adding a test, find its area below and read that spec first. If the rule
is already tested, extend that test instead of adding a second one.

## Layout

- **Unit specs** sit next to the module they test as `name.unit.spec.ts`
  (`game/dropchain/fx/effects.unit.spec.ts`, `lib/dropchain/engine.unit.spec.ts`).
  They call a function and assert its return value: no page, no server, about a
  second for all of them. Prefer these: they are the lowest level that proves a
  rule. `bun run test:unit`.
- **DropChain browser specs** live in `tests/e2e/dropchain/` with their helpers
  (`dropchainHelpers.ts`). They drive the real game at `/dropchain?e2e=1` and
  read `window.__DROPCHAIN__` (the test API). Use them only for wiring: input,
  persistence, what the scene does with an engine event. `bun run test:dropchain`.
- **Blog browser specs** (homepage, post, redirect, bundle) stay at `tests/e2e/`.
- One browser test per rule. Do not repeat a rule that a unit test proves.
- Setup goes through `playDrops` / `setUpCascade` in `dropchainHelpers.ts`;
  wait on state (`idle`, `data-scene`, counters), never on a fixed sleep.

Run everything: `bun run build && bun run test` (projects `unit`, `blog`,
`dropchain`, `dropchain-mobile`). Select by file or title:
`bun run test -- tests/e2e/dropchain/pause.spec.ts` or `-g "nextPaused"`.
`*.mobile.spec.ts` files run in the Pixel 7 project; the rest on desktop.

## Areas

Unit specs are named by module; browser specs are in `tests/e2e/dropchain/`
unless marked otherwise.

| Area | Specs | Covers |
| --- | --- | --- |
| Engine and replay | `lib/dropchain/engine.unit`, `game/dropchain/ui/replay.unit` | Rules, scoring, row pushes; replay reproduces engine state on seeds 5 and 7 |
| Game flow | `dropchain.spec.ts`, `ready-marker.spec.ts` | Keys, cascade input, game over and restart; the `data-scene` marker and `?e2e=1` gate |
| Sound and cues | `audio.spec.ts`, `dropSounds.spec.ts`, `cues.spec.ts`; unit: `sound/audioSettings.unit`, `sound/cueSound.unit`, `sound/ladder.unit` | Audio settings parsing, M key; move tick and per-drop sound counts; recorded cascade beats and steps; pentatonic ladder rates |
| Effects | `shake.spec.ts`, `flash.spec.ts`, `particles.spec.ts`, `effects.spec.ts`, `haptics.spec.ts`; unit: `fx/effects.unit`, `fx/haptics.unit` | Shake, flash, particle and haptic triggers in the game; presets, glow decision, reduced-effects parsing |
| Pips and fill meter | `pips.spec.ts`; unit: `lib/dropchain/pips.unit` | Live meter and warning; `pipMeter` cycle |
| Score build-up | `scoreBuild.spec.ts`; unit: `score.unit`, `timing.unit` | HUD count-up; running totals, cascade pacing |
| Pause | `pause.spec.ts`; unit: `pause.unit` | Blur and hidden-page freezing, overlay resume, score count-up pause; `nextPaused` |
| Settings | `settings.spec.ts` | The panel: FX and SOUND rows and their persistence, panel versus board input |
| Fullscreen | `fullscreen.spec.ts`; unit: `fullscreen.unit` | Title tap requests fullscreen once; the decision |
| Title and daily | `dailyGame.spec.ts`; unit: `lib/dropchain/daily.unit` | Title start, one attempt a day, saved result, SHARE; date seed, share text |
| Bests | `bestsGame.spec.ts`; unit: `lib/dropchain/bests.unit`, `runStats.unit` | Game-over save and reload; load, merge, save, drop stats |
| Tutorial | `tutorial.spec.ts`; unit: `tutorialSteps.unit`, `TutorialFlow.unit` | Keyboard run, one phone run (tap and swipe), SKIP, replay from HOW TO PLAY; the script |
| Mobile and touch | `dropchain.mobile.spec.ts`; unit: `input/swipe.unit` | Tap to aim, pad, swipe wiring, no horizontal scroll, touch targets 44 CSS px, rotation; `classifyGesture` |
| Palette | unit: `ui/palette.unit` | The CSS page background matches the palette |
| Storage | `storage.spec.ts` | One run with `localStorage` blocked: tutorial, daily and bests still work |
| Test API | `reset.spec.ts` | `reset()` returns a shared page to the title with defaults |
| Build | `tests/e2e/bundle.spec.ts` | Blog pages stay under the JS budget and never load Phaser |
| Site | `tests/e2e/homepage.spec.ts`, `post.spec.ts`, `redirect.spec.ts` | Blog pages and the `/dropchain-react` redirect |

## Rules that avoid duplicates

- Settings persistence lives only in `settings.spec.ts`.
- The reduced-effects gate: pure `glowEnabled`; browser tests for shake and
  flash in their own specs (each gate is inline in `fx/CueFx.ts`).
- Storage being unavailable: only `storage.spec.ts`.
