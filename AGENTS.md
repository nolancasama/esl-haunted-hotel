# Agent Instructions

Keep implementation changes scoped to the requested work. Read relevant existing code and design documents before changing user-facing behavior. Preserve unrelated behavior. Do not commit or push unless explicitly instructed.

## Testing

Read `C:/Users/nolan/.claude/testing/TESTING_WORKFLOW.md` before writing or running browser tests. The reusable kit is copied unchanged into `tests/support/` and needs no machine-local workflow files to run.

The preview port is **4175**, or **4275** in a git worktree (`.git` is a file); `PREVIEW_PORT` overrides it. Global setup compares the served HTML with the current `dist/index.html` before probing WebGL; a mismatch fails with `WRONG_SERVER`. `BASE_URL` selects an external server and skips the local build identity comparison.

All browser runs use the npm scripts below, which acquire the machine-wide lock before building. Never bypass the lock, run alongside another browser suite, or stop another agent's run. Hardware Chromium is the default; report `[WebGL UNMASKED_RENDERER]`, workers, elapsed time and result. SwiftShader is only for compatibility or an unavailable GPU, via `CB_SWIFTSHADER=1`. The viewport remains 1366 x 768 at device scale factor 1. Existing long timeouts, CI retry and failure trace/screenshot settings are retained.

| Tier / check | Command | Scope |
| --- | --- | --- |
| 1 Functional | `npm run e2e` | `tests/e2e/` |
| 2 Visual | `npm run e2e:visual` (alias: `npm run shots`) | `tests/visual/` |
| 3 Performance | `npm run e2e:perf` | `tests/perf/` |
| 4 Full regression | `npm run e2e:full` | Functional, visual, perf and `tests/soak/` |
| Compatibility | `npm run e2e:compat` | Functional with SwiftShader |
| Reusable kit | `npm run test:kit` | Node lock and server identity self-tests |
| Types | `npm run typecheck` | TypeScript checks |
| Unit | `npm test` | Vitest unit tests |

For a localized functional change, use e.g. `npm run e2e -- tests/e2e/title.spec.ts`. Empty visual/perf/soak tiers are allowed. Run visual tests for rendering, layout, art, camera or UI appearance changes, and performance tests for changes to frame cost. Full regression is for releases, major cross-system changes or an explicit request.

### Test map

| Spec (under `tests/e2e/`) | Coverage | Source areas |
| --- | --- | --- |
| `beacon.spec.ts` | Automatic doorway/stairs entry, cancellation and locked beacons | `src/game/`, `src/input/`, `src/world/` |
| `chapter2.spec.ts` | Eight-ghost completion, upstairs/stairs, Shadow blackout and bathroom steam | `src/game/`, `src/world/`, `src/scene/` |
| `entry.spec.ts` | Entry camera look, input holds, speech fallback and cleanup | `src/game/`, `src/input/`, `src/audio/`, `src/logic/lookAround.ts` |
| `escape.spec.ts` | Unlock/direct entry, save progress, hiding, pursuit, diversion, capture and sections | `src/game/escape/`, `src/scene/escape/`, `src/ui/Escape*.tsx` |
| `exit.spec.ts` | Guided exit movement and one-time results transition | `src/game/`, `src/input/`, `src/ui/` |
| `firstperson.spec.ts` | Hiding camera, relocation views, settings and heartbeat lifecycle | `src/game/hideSeek/`, `src/scene/`, `src/audio/heartbeat.ts`, `src/ui/` |
| `hard.spec.ts` | Hard Story unlock/progression, clues, notebook, medals and responsive layout | `src/game/`, `src/logic/hard.ts`, `src/ui/` |
| `hideseek.spec.ts` | Questions, decisions, relocation budget/timeouts, abilities, rooms, responsive actors/HUD and menus | `src/game/hideSeek/`, `src/game/world/`, `src/scene/`, `src/ui/` |
| `hud.spec.ts` | HUD visibility/content across phases and stealth-eye cleanup | `src/game/hideSeek/`, `src/ui/` |
| `practice.spec.ts` | Practice completion, empty searches, escapes and microphone/tile fallbacks | `src/game/`, `src/ui/`, `src/audio/` |
| `story.spec.ts` | Intro movement/camera, room order, captures, ending/replay and locked doors | `src/game/`, `src/scene/`, `src/world/` |
| `tapmove.spec.ts` | Mouse/touch destinations, pathfinding, furniture/doors/stairs and input arbitration | `src/game/`, `src/input/`, `src/world/`, `src/scene/` |
| `title.spec.ts` | Stage cards, responsive layout, unlocks, direct links and persisted settings | `src/ui/`, `src/game/` |
| `vocab.spec.ts` | Japanese noun hints, miss/relocation resets, settings and hiding labels | `src/world/nounJa.ts`, `src/game/`, `src/ui/` |
| `wing.spec.ts` | Guest Wing unlock, manual doors, Room 206 key and mystery completion | `src/world/wing.ts`, `src/game/`, `src/ui/` |
| `../support/kit.selftest.mjs` | Lock serialization, stale recovery, waiting cap, nesting, unavailable directory and server identity | `tests/support/test-lock.mjs`, `tests/support/server-identity.ts` |

All current specs remain functional: screenshots accompany layout, state or gameplay assertions. No screenshot-only or FPS-only spec exists to move. Triangle and draw-call checks stay functional. Visual/perf/soak directories may remain absent until they have specs.

While making changes, run only the mapped specs and their direct consumers, including for shared/core systems. Run **all of Tier 1** (or any wider tier) only when the user asks for it. When a change touches shared/core systems (game loop/controller, input and movement, save/progress, speech/audio, scene or level loading, renderer setup, shared UI shell, world/navigation, shared character systems, build configuration or browser test setup), say once that a full run would be worthwhile and leave the choice to the user. The migration's controller owns its final functional acceptance run.

One worker is the default. **`PW_WORKERS=2` is not eligible here**: no qualifying benchmark is recorded. Do not use it until `DESIGN_DECISIONS.md` records identical results, at least 25% faster duration and at most 50% extra CPU work; never use more than two workers.

The kit's read-only semantic state is its `holder` JSON record and `tickets/*.json` queue under `AGENT_TEST_LOCK_DIR` (default: `<LOCALAPPDATA or homedir>/agent-test-lock`); modification times are heartbeats. Its harness establishes a running holder and queued ticket before checking outcomes; an unreached precondition is `HARNESS_PRECONDITION_FAILED`. Run records are appended to `.tmp/test-runs.jsonl`. Lock-directory write failure logs `TEST_LOCK_UNAVAILABLE` and runs unlocked per the kit fallback.

Existing gameplay harness surfaces include `window.__hh.state()`, `window.__hh.hs()`, `window.__hh.hsCamera()` and the detached `window.__escape()` state with `?e2e=1`. No gameplay state machine is changed by the testing migration.

Wait on semantic state rather than readiness sleeps when editing tests; mark waits for timed mechanics. FPS on this PC is a desktop GTX 1080 benchmark, never a Chromebook estimate. Chromebook performance is not measured. Never update snapshots or replace evidence to make a test pass. Stop after required checks pass and leave no preview server or browser running.
