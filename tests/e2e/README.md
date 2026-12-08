# DropChain tests: where to look

Before adding a test, find its area below and read that spec first. If the rule
is already tested, extend that test instead of adding a second one.

## Pure versus browser

- **Pure** tests call a function and assert its return value. No page, no
  server, a few milliseconds. Prefer these: they are the lowest level that
  proves a rule. Most spec files start with a `(pure)` describe block.
- **Browser** tests drive the real game at `/dropchain?e2e=1` and read
  `window.__DROPCHAIN__` (the test API). Use them only for wiring: input,
  persistence, what the scene does with an engine event.
- One browser test per rule. Do not repeat a rule that a pure test proves.
- Setup goes through `playDrops` / `setUpCascade` in `dropchainHelpers.ts`;
  wait on state (`idle`, `data-scene`, counters), never on a fixed sleep.

Run all of it: `bun run build && bun run test`. Playwright runs pure tests
inside the same runner, so there is no separate command; select by file or
title: `bun run test -- tests/e2e/engine.spec.ts` or `-g "nextPaused"`.
`*.mobile.spec.ts` files run in the Pixel 7 project; the rest on desktop.

## Areas

| Area | Specs | Covers |
| --- | --- | --- |
| Engine and replay | `engine.spec.ts`, `replay.spec.ts` | Rules, scoring, row pushes (pure); the scene's replay reproduces engine state on seeds 5 and 7 |
| Game flow | `dropchain.spec.ts`, `ready-marker.spec.ts` | Keys, cascade input, game over and restart; the `data-scene` marker and `?e2e=1` gate |
| Sound and cues | `audio.spec.ts`, `dropSounds.spec.ts`, `cues.spec.ts`, `ladder.spec.ts` | Audio settings parsing, M key; move tick and per-drop sound counts; recorded cascade beats and steps; pentatonic ladder rates (pure) |
| Effects | `shake.spec.ts`, `flash.spec.ts`, `glow.spec.ts`, `effects.spec.ts` | Shake and flash presets and triggers, one effects-wired shake test; glow decision (pure); reduced-effects default |
| Pips and fill meter | `pips.spec.ts` | `pipMeter` cycle (pure); live meter and warning |
| Score build-up | `scoreBuild.spec.ts`, `cascadeTiming.spec.ts` | Running totals (pure) and HUD count-up; cascade pacing (pure) |
| Pause | `pause.spec.ts` | `nextPaused` (pure); blur and hidden-page freezing, overlay resume, score count-up pause |
| Settings | `settings.spec.ts` | The panel: FX and SOUND rows and their persistence, panel versus board input |
| Title and daily | `daily.spec.ts`, `dailyGame.spec.ts` | Date seed, share text (pure); title start, one attempt a day, saved result, SHARE |
| Bests | `bests.spec.ts`, `bestsGame.spec.ts` | Load, merge, save (pure); game-over save and reload |
| Tutorial | `tutorial.spec.ts` | Script (pure); keyboard run, one phone run (tap and swipe), SKIP, replay from HOW TO PLAY |
| Mobile and touch | `dropchain.mobile.spec.ts` | Tap to aim, pad, swipe wiring, no horizontal scroll, touch targets 44 CSS px, rotation |
| Swipe rules | `swipe.spec.ts` | `classifyGesture` (pure); the touch wiring is in the mobile spec |
| Storage | `storage.spec.ts` | One run with `localStorage` blocked: tutorial, daily and bests still work |
| Build | `bundle.spec.ts` | Blog pages stay under the JS budget and never load Phaser |
| Site | `homepage.spec.ts`, `post.spec.ts`, `redirect.spec.ts` | Blog pages and the `/dropchain-react` redirect |

## Rules that avoid duplicates

- Settings persistence lives only in `settings.spec.ts`.
- The reduced-effects gate: pure `glowEnabled`; browser tests for shake and
  flash in their own specs (each gate is inline in `fx/cueFx.ts`).
- Storage being unavailable: only `storage.spec.ts`.
