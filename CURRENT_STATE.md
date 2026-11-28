# Current State

## Testing workflow (2026-11-28)

- Migrated to the accepted machine-wide kit (`tests/support/`, unchanged). Preview:
  **4175**, git worktree **4275**, `PREVIEW_PORT` override; global setup checks current
  build identity and logs the WebGL renderer. Hardware Chromium is the default;
  SwiftShader is compatibility-only (`CB_SWIFTSHADER=1`), never a Chromebook proxy.
- Locked scripts build inside the lock: `e2e` functional, `e2e:visual`, `e2e:perf`,
  `e2e:full` (including soak), `e2e:compat`; `test:kit` checks the reusable kit.
  `shots` now aliases `e2e:visual`, fixing its reference to missing
  `playwright.shots.config.ts`. All 15 specs remain functional because none is solely
  evidence capture or FPS measurement; visual/perf/soak tiers are currently empty.
- Existing viewport, timeouts (including long playthrough overrides), retries and
  failure captures are retained. Both no-emit TypeScript scripts enable
  `--allowImportingTsExtensions` for the unchanged kit's explicit `.ts` imports.
  See `AGENTS.md` for the test map. One worker; `PW_WORKERS=2` is not eligible
  without a recorded benchmark.
- Functional run 2026-11-28 on the GTX 1080: 96/103 in 20.8 min (1 worker, avg machine CPU 35%). Of the 7 failures, 4 were already failing before (see Known Issues) and 3 fail only on the GPU (see Known Issues).
  Renderer and run records will be captured in `.tmp/renderer.txt` and
  `.tmp/test-runs.jsonl`. Earlier SwiftShader results below remain historical;
  they do not measure Chromebook performance or establish current GPU acceptance.
- Migration checks: `npm run typecheck` passes; `npm run test:kit` passes 7/7.
  No browser smoke, full suite, benchmark or visual evidence run was performed.

## Status
**2026-11-28 (2): Escape stealth redesign of sections 1–3.** Detectives now turn like people
(90°/s patrol, stop-and-turn at corners, look-ahead heading, smooth look-arounds, ±70°
search sweep, 270°/s pursuit; constants in `escape/detective.ts`); full detection takes
1.0–1.5 s; distractions run notice → turn → walk → face → inspect → return. All three rooms
were rebuilt around safe pockets, patrol-side hides and distraction windows: Reception
3 hides, Reading Room 4, Bookshelf Maze 5 (26 × 11.5 m, three detectives, challenges A/B/C);
*in/on/under/by* all appear, every *by* hide is a recess. Proof is `escape/strategies.test.ts`
(routes in `tests/fixtures/escape-plans.json`, shared with the e2e walkthrough):
wait-and-sprint escapes S1 ≤20% (14%), S2 ≤5% (2%), S3 0%; beginner routes and second
routes 20/20 seeds with no pursuit; hides and haunts shown load-bearing. Tall props fade
when they hide a detective or its cone (`framing.ts`), with a depth pre-pass so faded
shelves don't smear (`Room.tsx`). Decisions: the four newest 2026-11-28 entries in
`DESIGN_DECISIONS.md`; layouts in `docs/escape-mode.md` §7. Visuals reviewed by Claude in
`.tmp/escape/<size>/` (`node scripts/escape.mjs`, all three sizes; now also on-shelf and
by-hide shots). Typecheck, build, unit tests pass; browser tests: Escape + title +
Hide & Seek 41/41; after the final render-only fade fix: all 930 unit tests, build, and
`escape.spec.ts` 8/8 again.

**2026-11-28: New mode — Escape ("Escape from the Library"), sections 1–3.** A stealth mode:
the student's ghost (Sneaky) crosses Reception → Reading Room → Bookshelf Maze past
patrolling detectives, hiding with English ("Where are you?" → "I'm in the box"), haunting
objects (bell, radio, falling books) and reaching each glowing exit. Spec:
`docs/escape-mode.md` (sections 4–9 documented, not built); decisions: the three 2026-11-28
entries in `DESIGN_DECISIONS.md`. Fourth title card "Escape" (Hide & Seek's unlock) →
Start / Continue (Section N) from `hh.escape.v1`; link `?mode=escape[&section=1-3][&seed=]`.
Code: pure simulation `src/game/escape/` (Codex, phase A); seam `src/game/escape/session.ts`
and the whole 3D view `src/scene/escape/` (Claude); UI `src/ui/Escape{Entry,Hud,English}.tsx`,
`src/audio/escapePresentation.ts`, touch in `TouchControls.tsx` (Codex, phase B2, reviewed and
corrected by Claude: per-frame React re-renders removed — the session clock is non-reactive,
meter/noise events no longer bump `revision`, the HUD uses selectors and timers, touch sends
only on change; the section header steps aside while the English panel is open).
Results: typecheck and build pass; `npm test` 1007/1007 (one `spots.test.ts` timeout seen once
under load, passed alone and on rerun); e2e `escape.spec.ts` 8/8 (incl. a full uncaught run of
all three sections through the real tile UI), `title.spec.ts` (now four cards) and
`hideseek.spec.ts` 41/41 together. The e2e was shown to fail on two planted bugs (Japanese noun
before any miss; Try again restarting section 1), restored. The solvability bot was shown to
fail 20/20 on planted instant detection. Visuals: `node scripts/escape.mjs [--gpu]` →
`.tmp/escape/<size>/` (1366x768, 1024x600, 844x390 touch), reviewed by Claude.

**2026-11-24 (2): The clue's noun in Japanese after one miss; preposition labels.** After the
first empty search for a clue, "bed = ベッド" appears under the English clue (noun only) and
Boo says the clue again; it lasts until the ghost is found or the clue changes. Table in
`world/nounJa.ts` (every searchable noun, checked by `nounJa.test.ts`); shown by `ClueCard` in
`Hud.tsx`; off with the Settings Japanese switch. Close-up markers now read "in" / "on" /
"under" / "by" at each hiding place (`prepLabelTexture` in `textures.ts`, `Markers.tsx`, layout
in `scene/markerLayout.ts`: fixed on-screen size, kept apart and clear of the HUD; drawn
positions in `markerScreen`, hooks `labels()` and `screenOf`). Tests: `markerLayout.test.ts`,
`nounJa.test.ts`, `tests/e2e/vocab.spec.ts` (6: one miss shows it and replays the clue, a
first-try find never does, reset on relocation and on Mischief's next round, Japanese off,
Hard Story, labels per hiding place selectable by pointer and keys), shown to fail on a
planted bug (translation keyed to all misses, never reset). Visuals: `node scripts/markers.mjs
[--gpu]` → `.tmp/markers/<size>/` (all 39 story close-ups on both floors at 1366x768 and
1024x600: no label overlapping another, off screen or under the HUD, after one correction —
tall shelves' "on" under the clue card), reviewed by Claude. `clickMarker` in the e2e helpers
now waits for the marker to stop moving (likely the old chapter2 flake). Typecheck, build and 836
unit tests pass. Full e2e (SwiftShader, 46 min): 88 passed, 7 failed — the six pre-existing
failures under Known Issues, plus beacon "held W keeps the automatic doorway walk", a race
between the test's two reads and the room-entry hold clearing the path (from the previous
change); the test now reads the path in one check — fixed but not rerun (the user asked for no
further test runs this session). `chapter2` "the full adventure" passed.

**2026-11-24: Room entry holds the controls for Boo's clue; the bedroom gets a look-around.**
Walking into a ghost's room (Normal Story, Replay) now holds the player (phase `busy`, a
short step inside the door) until Boo has asked "Where is the ghost?" and given the clue;
inputs are dropped, not queued, and keys held through it count only after release. The
first room (bedroom, first encounter, once per playthrough) adds a look-around: the camera
comes down into the player's eyes, turns left → right on the spot, rises back, then the
clue. Hard Story and Practice are unchanged (their clues were already held). Code:
`startEncounter`/`holdControls`/`releaseControls`/`lookAroundTheRoom`/`stepInside` in
`director.ts`, `logic/lookAround.ts`, `rt.camera.look`, `CameraShot.hideNear`,
`ignoreHeldKeys` in `input/keyboard.ts`, joystick unmount reset. Tests: `lookAround.test.ts`
(turn on the spot, easing, no sky above the walls, door leaf out of view) and
`tests/e2e/entry.spec.ts` (5: look-around + dropped input + held keys; next room without
look-around; no speech synthesis; speech that never ends; leaving to the title mid-look),
shown to fail on two planted bugs (held keys not ignored, hold not freezing). Visuals:
`node scripts/entry.mjs [--gpu]` → `.tmp/entry/<size>/` (1366x768, 1024x600, 844x390 touch),
reviewed by Claude after two corrections (door leaf filling the left of the turn, the
player's head in the dive). Typecheck, build and 830 unit tests pass. Full e2e on NolanPC
(SwiftShader, 48 min): 74 passed, 15 failed. Seven were old assertions of "walk on into the
room" (beacon x4: the bedroom's first entry now stands 1.7 m in; tapmove far-furniture,
dining-floor and settings taps made during a room's first-entry hold); those tests now wait
out the hold or accept the new depth, and pass (7/7). Beacon "backwards input cancels" and
chapter2 "the full adventure" pass alone. The other six are the pre-existing failures listed
under Known Issues (beacon stairs, story "facing Boo", tapmove stairs/floor/camera-drag taps,
wing "finishing Chapter 2").

**2026-11-09: Hard Story ("the ghost could be in any room").** A third stage card, locked
until the full Normal Story (all eight ghosts, fixed hiding places) is finished on this
device (new key `hh.hardstory.v1`; old saves stay locked because no older flag proves a
full finish). Same story, ghosts and order, but every room of the chapter is open, nothing
glows at the ghost's room (only the stairs, when the chapter is upstairs), and Boo's clue
("It's by the window.") fits 2+ rooms. After 2 empty searches Boo rules out a room, after 4
names it, earlier if only one room is left. Ghosts never move while hidden; Mischief and
Shadow re-hide anywhere in the chapter after each answer. A notebook (top right) tracks the
four rooms; misses show a crossed-out ghost; each capture earns a gold/silver/bronze medal
(0–1 / 2–3 / 4+ empty searches), with a "Ghost Hunter Report" on the results. Pure logic in
`logic/hard.ts` (plan generator, clue ladder, notebook, medals); `Encounter.searchRooms` and
`HuntState.hardClue` in `hunt.ts`; `GameState.hard` (mode stays `story`). Typecheck, build
and 826 unit tests pass (20 new in `hard.test.ts`); new `tests/e2e/hard.spec.ts` 7/7. Both
test files were checked against planted bugs. Full e2e run: 77 passed, 7 failed — exactly the
seven pre-existing failures listed under Known Issues; Hard specs and `title.spec` (updated
for three cards) all pass. Claude reviewed screenshots at 1024x600 and 1366x768 (stage list, miss caption,
notebook, medal pop, results) in `.tmp/hard/`.

**2026-11-07: The detective crouches with real knees.** In Hide & Seek the detective's legs
are now jointed (thigh, shin, foot; new `torso`/`neck`/`knee*`/`foot*` joints in
`HumanFigure`) and solved by two-bone IK in `scene/crouchPose.ts`: feet planted, hips down
and back, knees forward and slightly open, torso leaning at the hip, head tilted, lantern
reaching. The pose depends on the hiding place (under: deep crouch; low box/rug: squat;
table: stand and look down; high shelf: look up; by: object height). It lowers in 0.45 s,
holds, and rises in 0.55 s. Search timing and AI are unchanged; the story player looks as
before. Typecheck, build and 806 unit tests pass. Claude reviewed side/rear/front-quarter
renders at the dining table (under/on), basket (in), window and piano (by)
(`.tmp/crouch/`). Full e2e: 70 passed, 7 failed, all story/player movement specs
(beacon x2, story "facing Boo", tapmove x3, wing "finishing Chapter 2"); three of them were
rerun on the unmodified `main` build on this Mac and fail the same way (see Known Issues).

**2026-10-30: The Guest Wing moved to the back; the front restored.** At the user's request the
wing is now east of the landing: straight ahead from the top of the stairs an open archway
(`u-e-lan`, no door) leads into a 4 m windowed hallway (`wingpassage`), and the GUEST ROOMS
double doors at its far end (x = 12, 5.6 m from the top step) open on the corridor (x 12–27)
and the six rooms. It stands on a closed stone base over the back garden (`wingBase` in
`Outside.tsx`: plinth, string course, blind arches); two back-garden trees moved clear. The
front is exactly as before the wing: the landing's west window, the open porch and path,
the original trees and rain (`Outside.tsx`/`Rain.tsx` reverted, plus the east rain mask).
**Bug fixed:** the deployed 2026-10-29 build hid the hotel's front (west) walls and front door,
because the wing's renderer culling matched wall ids starting "w-" and the ground-floor west
walls are "w-bed", "w-lob", "w-lib". The wing's walls are now "gw-..." and
`world/wing.test.ts` checks that only the wing's own walls carry that prefix.

**2026-10-29: The Forgotten Guest Wing.** A real upstairs extension with a corridor and six
5 x 5 m guest rooms three a side (201/203/205 north, 202/204/206 south). Each room has its
own identity (Tidy, Traveler's,
Family, Garden, Old-Fashioned, Forgotten) and 11–12 hiding spots covering in/on/under/by.
In the story the wing opens once Chapter 2 is finished; its doors open by hand (tap, E or
walking into them), and the optional mystery "Who stayed in Room 206?" (register, note,
suitcase, photo, painting, the 206 key, then a short scene with Pip's photograph) can be
solved every playthrough. In Hide & Seek, **Guest Wing** is one challenge area with a picker
for Rooms 201–206; the collection is now 72 (8 ghosts x 9 areas) and old records are kept.
`chapter2.spec.ts` "the full adventure…" is a pre-existing flake (see Known Issues): it
failed 1 of 3 repeats on this branch and 3 of 3 on the previous `main` build. Claude
reviewed `.tmp/wing/` (story rooms, corridor, register, mystery, exterior, front, pickers at
1024x600 and 844x390) and `.tmp/wing/hideseek/` (all six rooms: overview, close-up question,
first-person hiding).

**2026-10-28: Hide & Seek HUD redesign.** The full-height left rail is gone. In its place:
a narrow top-centre bar (ghost, five search pips, Moves n/2, a where-am-I pin), a gear in
the top right (Settings now holds **Main Menu** during a match, `hs-main-menu`), short
notices under the bar (room name, hiding place, "No moves left", status lines), a
bottom-right ability card (`hs-ability`, also key E), and detective subtitles in the lower
centre. A left dock (`hs-dock`) appears only while English or a spot list is open, and the
room camera frames beside it (and below the 10-second destination card); first-person and
third-person shots are no longer shifted sideways. The numeric suspicion meter is replaced
by a contextual stealth eye (`hs-awareness`, `data-state` hidden/suspicious/spotted):
`hideSeek/awareness.ts` derives it from the detective's suspicion plus the new
`MatchState.seenAt` (time the perception boundary last had the ghost in sight; never in
`DetectiveView`), so proximity alone never shows Spotted. The heartbeat still tracks
distance only. Numeric suspicion and `awareness` stay in the `hs()` snapshot. New
`tests/e2e/hud.spec.ts`; `awareness.test.ts`.

**2026-10-27: First-person hiding, heartbeat and the clock door are done.** Hide & Seek now
hides in the ghost's own view (per-spot viewpoints in all 8 rooms), decides strategy in
the overhead view, follows relocations in third person, and ends with a held first-person
moment and a short shot of the ghost. A procedural heartbeat speeds up as the detective
nears; detective footsteps are panned by distance. Settings → Hide & Seek toggles both
features. The grandfather clock door now meets the cornice. Typecheck, build, 499 unit
tests and every e2e spec pass (`firstperson.spec.ts` 4/4 + 13 Hide & Seek + 55 others,
run in two batches). Claude reviewed rendered views of every hiding place
(`node scripts/firstperson.mjs`, `.tmp/firstperson/sheet-*.png`), a staged Bedroom flow
(`--part=flow`), and 1024x600 and 844x390. Not yet heard: the heartbeat and footsteps on
real speakers (headless runs have no audible output).

**2026-10-25: Hide & Seek (Ghost Mode) is done.** The stage list is now All Levels /
Hide & Seek, and Hide & Seek unlocks with Chapter 1. Eight ghosts x eight rooms
lead into a 3D match against the human detective, with English questions, abilities
and results. Typecheck, build and 477 unit tests pass. The full e2e suite passed
59/61. The two failures (beacon backwards-cancel, story "locked door") both passed
when rerun alone. Claude reviewed `node scripts/hideseek.mjs` screenshots at all three
sizes (`.tmp/hideseek/`) after one visual correction pass (vision cone clipped to
walls, decoy label, Melody notes, results buttons, Beginner tiles).

**Chapter 2 (upstairs) is done and tested.** The full game has 8 ghosts on two floors.
That baseline passed unit tests, typecheck, build and the then-existing e2e specs
(including `tests/e2e/chapter2.spec.ts`). Its visuals were checked at 1366x768 and 844x390 touch
(`.tmp/upstairs`, `.tmp/ending`). The repository is public and every push to `main`
deploys to GitHub Pages (https://nolancasama.github.io/esl-haunted-hotel/).
**2026-10-16:** All 34 e2e specs pass (tap-to-move, beacon entry included). The intro's startled hop and turn are now actually visible. Before, the
player was faded out by the "standing in the camera's way" rule during the whole reaction.
Camera shots can now set `keepPlayer`. The reaction is bigger (crouch, 0.3 m hop,
squash/stretch, arms up, 0.75 s turn). **Outdoor rain** (`scene/Rain.tsx`): 2,600 instanced
shader streaks plus 160 splash rings in 2 draw calls, lamp-lit, slanted by gusting wind,
hidden above the drawn walls when indoors, fading out over the sunrise. Checked in
screenshots on GPU and SwiftShader: `node scripts/intro.mjs` (`.tmp/intro`) and
`node scripts/rain.mjs` (`.tmp/rain`), both against a dev server on 5199.

**2026-10-19:** Storybook-hotel UI redesign (title, HUD, answer panel, dialogue, settings,
results) and the door-gap fix. Checked in `node scripts/ui.mjs` screenshots at all three
sizes (`.tmp/ui/`, no clipping/overlap reported) and `node scripts/doors.mjs` (`.tmp/doors`).

## What Exists
- **Guest Wing (2026-10-29):** plan in `rooms.ts` (`WING`, `GUEST_ROOMS`, `guestBounds()`,
  `GUEST_INFO`, `PASSAGE_RECT`, `WING_RECT`, `inWingFootprint()`, generated `wingWalls()`
  ("gw-" ids) and guest doors, `OPENABLE_DOORS`); room ids `wingpassage` (the hallway from the
  landing), `guesthall`, `g201`–`g206` (floor 1, x 8–27). Furniture in `furniture.ts` is laid out once per room
  in a "north" frame and mirrored for the south rooms (`guestRoom()`); new kinds `smallbed`,
  `walllamp`, `frame` (pictures, photos, note, key board; flat), `register`, `coatrack`,
  `opencase`, `pot`; the rocking chair gained an "on" seat; suitcases and trunks are `box`
  variants (same cavity, so "in" fits the same way). Guest-room furniture is a Hide & Seek
  hiding place only (`interactive` is false in the story), so nothing in the wing disturbs
  the hunt. Story logic in `game/guestWing.ts` (`doorAccess`, `WING_NOTES`) and the
  director (`openByHand`, `tryDoor`, `openWayInto`, `readWingNote`, `wingFinale`,
  `wingAmbience`: corridor clock tick, floor creaks, camera turns down the corridor);
  `rt.wing` holds the per-playthrough key/clues; `hh.guestwing.v1` (set when Chapter 2 is
  finished; older saves with a finished story but no `hh.finish.v2` mark also open it) and
  `hh.guestwing.mystery.v1` (reward). Clue card `ui/WingNote.tsx`. Doors: brass number
  plaques on the corridor side, the glazed wing doors with their sign, padlocks only on
  doors that are really locked. Room 206's lamp flickers softly; the corridor's light follows
  the player; the camera turns to look east down the hallway and corridor. Exterior: the
  closed stone base in `Outside.tsx` (`wingBase`), rain masks in `Rain.tsx`.
- **Rendering budget (2026-10-29):** wall pieces are merged per wall line (one mesh, three
  material groups; `lineView()` in `Hotel.tsx`), which cut draw calls in the original areas
  (landing east 170→106, bathroom 135→84, playroom 132→87). The wing is drawn only from
  the east half of the upstairs or inside it, and wing furniture only within 11 m along the
  corridor; busiest view (corridor) ~270 calls, a guest room ~180.
- **Hide & Seek in the wing:** `PLAY_ROOMS` / `CHALLENGE_AREAS` in `records.ts` (Guest Wing =
  one area, `rooms: GUEST_ROOMS`; informational per-room wins in `hh.hideseek.guestrooms.v1`,
  outside the total). Selection: `hs-area-guestwing` → `hs-guest-select` (Back returns to the
  room list). The overview camera's nearest distance scales with the room; in Hide & Seek
  any wall between the camera and the room's middle is cut away. Navigation blockers are
  limited to colliders near the room. Balance holds over 14 rooms (sensible 47–80%).
- **Wing tests:** `tests/e2e/wing.spec.ts` (locked before Chapter 2; doors open by hand;
  every room entered by keyboard; 206 needs the key; register, key and the mystery scene),
  Guest Wing selection + per-room close-up/first-person checks in `hideseek.spec.ts`, records
  (72, one record for six rooms, an old 64-entry book intact), spot/geometry/reachability
  tests over all 14 rooms. Hooks: `wing()`, `unlockWing()`.
- **UI design system (2026-10-19):** tokens and shared classes at the top of `src/styles.css`
  (`.panel`, `.btn-primary`/`.btn-secondary` aliased to `primary`/`secondary`, `.icon-btn`,
  `.ghost-medallion`, word tiles, switches, sliders). System serif display font only.
  Title: HAUNTED HOTEL "in Matsubara", Start, Settings. Start opens the stage list
  (`data-testid=stages`): All Levels / Hide & Seek, tap to play, Random toggle once
  unlocked, Back. Hide & Seek unlocks after Chapter 1 (`hh.ch2.v1` or
  `hh.hideseek.v1`). Chapter and Practice teacher links remain available. A link
  naming the stage (`?mode=story|practice|replay`, `?chapter=1|2`) skips the list; every
  e2e spec and dev script boots with one. `title.spec.ts` covers the list. Counter medallions flash once on capture. Settings grouped Speech /
  Sound / Language / Camera (two columns on short screens). Reduced-motion supported.
- **Doors (2026-10-19):** leaves fill the opening up to the frame head (3 mm clearance);
  heights come from the wall opening via `doorFit()` (`rooms.ts`), checked by `doors.test.ts`.
- **First-person hiding (2026-10-27):** `hideSeek/views.ts` (pure: `hidingView(spot)`,
  `cameraMode(...)`), `scene/HideSeekCamera.tsx` (timed blends, look input, writes
  `hsPresentation.cameraSettling` so decision countdowns wait for the camera; `hsCam`
  is read by furniture, ghost and hooks), `audio/heartbeat.ts` + `audio.setHeartbeat`
  (one scheduler on its own ducked bus), heartbeat driver in `HideSeekScene.tsx`. Lids
  and the clock door open for the detective in Hide & Seek; a peeking lid is lifted a
  crack. Results wait `RESULTS_DELAY_MS` (2.6 s) for the closing shot. Settings
  `firstPerson`, `heartbeat` (default on); a ⚙ button in the Hide & Seek HUD.
  Hooks: `hsCamera()`, `hsPreview(spotId|null)` (any spot's view, for visual checks).
- **Hide & Seek (2026-10-25):** ghost selection (all eight), room selection (all eight),
  a live 3D detective match, and friendly Escaped!/Found! results. Direct links
  `?mode=hideseek&ghost=&room=&seed=` skip the named selections. The accepted pure
  simulation in `src/game/hideSeek/` owns all strategy and English rules; the session
  store drives it from the render clock and translates events into speech, subtitles,
  sounds and visual cues. Story input and its director are suspended during the mode.
  Fixed room cameras, spot markers and an accessible spot list accompany Stay / Move /
  Ability controls. English help uses Beginner / Standard / Advanced, with microphone
  recognition and tile fallback; an open English panel freezes simulation time.
- **Ending exit (2026-10-16):** after the last ghost the player walks out on a one-way track
  from just inside the front door (`logic/exitTrack.ts`); every input walks forward, nothing
  else moves them; results come once on the porch.
- **Beacon entry (2026-10-16):** walking onto the current open gold ring (keys, joystick,
  or a tap walk that ends there) walks ~1 m into the room; the stairs ring walks up the
  ramp. Only input clearly pointing back cancels it (sideways does not). Fires once, re-arms
  after stepping off. A tap walk only passing over a ring is not taken over. `beacon.spec.ts`.
- **Real windows (2026-10-16):** holes in the outer walls with faint glass; rain falls all
  round the hotel and is lit by the windows; garden on every side. `windows.test.ts`,
  `node scripts/windows.mjs` (`.tmp/windows`).
- **Model polish (2026-10-16):** clock crowns, books, under-furniture shadows above rugs,
  teddy, gramophone, chests/trunks. `models/polish.test.ts`, `node scripts/polish.mjs`.
- **Controls:** tap/click floor destinations to follow smoothed collision-safe
  paths through open doors and the gated stair ramp. Furniture taps approach and
  search automatically. A cyan floor ring marks the destination. WASD/arrows and
  the virtual joystick interrupt travel; camera drags never start travel.
- **Chapter 1 (ground floor):** lobby hub, bedroom (Sleepy), dining (Hungry), storage
  (Sneaky), library (Mischief, 4 rounds). Intro, story, sunrise ending, replay.
- **Two stacked floors.** `FLOOR_Y = {0: 0, 1: 2.8}`. Rooms, walls, doors and objects carry
  a floor, and `roomAt(x, z, floor)`. Colliders are tagged per floor or `"all"`. The stairs are a
  walkable ramp (`STAIRS` in `rooms.ts`) at x 3.6→6.4. They rise east from the lobby to the
  landing, and the floor flips halfway up (`floorState`/`moveBody` in `collision.ts`). An iron
  gate (door id `"stairs"`) blocks them until Chapter 2. Only the floor you are on is drawn,
  plus the stairs, the lobby floor seen through the stairwell, and a one-draw-call
  `GroundShell` for the outer walls.
- **Chapter 2 rooms:** landing; playroom (Bouncy, moving toys); bathroom (Bubbles, steam,
  fan switch, drifting silhouette); music room (Melody, instruments play); attic (Shadow,
  4 rounds). Shadow's escapes after its first three answers come with a blackout and rattles.
  The fourth answer is the capture, with no blackout.
- **Progression:** `storyPlan(scope)` with scope `all|ch1|ch2`; `chapterBreakAfter`. After the
  4th capture in the full adventure, the Chapter 2 cutscene plays (`director.chapterTwo`,
  skippable) and opens the gate. HUD and lobby board show 4 ghosts, then 8. After the 8th,
  the lantern blazes and the sunrise ending plays. Chapter 1 on its own still ends after 4.
- **Unlocks:** Chapter 2 on its own opens once Chapter 1 is done (`hh.ch2.v1`); "Random
  hiding places" once replay is unlocked; last stage and toggle in `hh.menu.v1`.
  Results: up to 8 ghost cards, Time, Main Menu.
- **Short screens:** the round pips sit under the ghost count (grid in the
  `max-height: 520px` block), so they stay clear of the clue card.
- **Test hooks** (`src/game/e2e.ts`): `teleport(x,z,floor,yaw?)`, `goTo`, `jump(index, round)`,
  `setYaw`, `steam`, `wobble`, `fanSwitchTest`, `look(pos, target, keepPlayer?)` (fixed camera shot),
  `timeScale(s)` (slow motion for filming). State includes floor, chapter, scope, steam,
  fanOn, blackout, player yaw/startle/opacity, path length/index/destination and
  camera yaw. Tap tests use `project(x,y,z)`, `objectInfo(id)` and
  `startTrace`/`stopTrace` for real canvas pixels and frame-by-frame movement.
- **Hide & Seek hooks** (`window.__hh`, `?e2e=1`): `hs()` provides a read-only cloned
  match snapshot, including phase, config, detective pose/target, ghost transit,
  English panel, counters, effects, stats and public spot/reachable/target lists.
  `hsCommand(name, ...args)` drives the core commands (plus session `start` and
  `pickSpot`); `hsTimeScale(s)` scales only the match clock, with zero for visual
  staging. Existing `project(x,y,z)` projects scene markers and actor measurements.
- **Escape testing:** `tests/e2e/escape.spec.ts` covers entry/unlock, keyboard movement,
  English tiles/Japanese, pursuit refusal, haunting, capture/restart, progression and clear.
  Existing semantic surface: `?e2e=1` exposes detached `window.__escape()` run/card/message,
  `escCommand(name, ...args)` and `escTimeScale(n)`; pause is visible through its dialog.
  `scripts/escape.mjs [baseUrl] [WxH] [--touch] [--gpu]` targets a dev server on 5199,
  writing `.tmp/escape/<size>/` screenshots and `report.json` frame/draw-call measurements.
  Default captures include 1366x768, 1024x600 and 844x390 touch. The script records element
  boxes but does not check them against each other (an overlap must be seen in the images).
  Unit: `src/game/escape/*.test.ts` (170, incl. `solvability.test.ts`: scripted routes escape
  every section on 20 seeds, S3 by two routes; a naive Reading Room sprint is always spotted).
  Draw calls per section: 62 / 88 / 129 (budget 150).
- **Scripts:** `scripts/upstairs.mjs --part=rooms|stairs|tricks|cutscene`,
  `scripts/ending.mjs [url] [WxH] [--touch]`, `scripts/intro.mjs [url] [--speed=] [--gpu]`,
  `scripts/rain.mjs [url] [--gpu]`, `scripts/ui.mjs [url] [WxH] [--touch]` (all three sizes by
  default), `scripts/doors.mjs [url] [--out=dir]` (all need a dev server on 5199).
- **Hide & Seek visual script:** `scripts/hideseek.mjs [url] [WxH] [--touch]`
  captures ghost/room selection, three room matches, all English help levels, eight
  ability effects and both results at 1366x768, 1024x600 and 844x390 touch. Output:
  `.tmp/hideseek/<size>/`, including `measurements.json` for panel/actor overlaps,
  clipping, overflow, semantic state and renderer workload. Running this script and
  final aesthetic acceptance are controller-owned; implementation does not mark it accepted.
- **Marker visual script:** `node scripts/markers.mjs [url] [WxH] [--gpu] [--room=]` (server on
  5199): every story hiding place's close-up with its preposition labels plus the clue with its
  Japanese noun; `report.json` flags labels overlapping, off screen or under the HUD (exit 1).
- **Room-entry visual script:** `node scripts/entry.mjs [url] [WxH] [--touch] [--gpu]` (dev or
  preview server on 5199): the bedroom's look-around stage by stage and the dining room's
  held clue at 1366x768, 1024x600 and 844x390 touch. Output `.tmp/entry/<size>/`.
- **First-person visual script:** `node scripts/firstperson.mjs [--part=views|flow] [--room=] [--gpu]`
  (dev server on 5199): every spot's first-person view as per-room contact sheets, or a
  staged Bedroom match. Output `.tmp/firstperson/`.
- **E2E:** `firstperson.spec.ts` (camera modes through hide/Move/relocate/arrive, look
  limits by keys and drag, First-person off, heartbeat lifecycle; shown to fail when
  relocation stays overhead), `story.spec.ts`, `practice.spec.ts`, `chapter2.spec.ts`, `tapmove.spec.ts`, `beacon.spec.ts`, `exit.spec.ts`.
  `hideseek.spec.ts` covers selection, tile/speech English, frozen/walking detective,
  seeded stay win/loss, relocation budget, Hungry/Shadow abilities, results navigation
  and all eight room starts. `title.spec.ts` covers Hide & Seek unlock/deep links.
  Tap movement covers floor/furniture taps, retargeting, obstacles, doors, both
  floors/stairs, drag rejection, keyboard interruption and existing UI/markers.
  The drag test was shown to fail with tap drag-rejection disabled (0.31 m of
  unintended movement); the injected change was restored exactly.
  The intro-skip check holds its speech stub for 2 s so assertion polling cannot
  miss the first accelerated subtitle; production intro timing is unchanged.
  In chapter2, tests B–E
  were shown to fail on injected bugs (Chapter 2 starting downstairs, floor never flipping,
  no blackout on escape, fan doing nothing). The intro movement test in `story.spec.ts`
  was shown to fail on the old teleport, on the old instant half-turn, and (2026-10-16) on
  the old entrance shot that faded the player out during the reaction.

## Known Issues
- **GPU-only e2e failures (2026-11-29, mostly fixed, uncommitted):** `firstperson.spec.ts:48`
  and `wing.spec.ts:69` were outdated tests (the answer close-up and the automatic hallway
  camera); both tests were updated and now pass on the GPU. `tapmove.spec.ts:191`'s 0.44 m stair
  hop was a real frame-rate bug: height now follows the ramp directly (`Player.tsx`, see
  DESIGN_DECISIONS 2026-11-29), and the climb up now passes its continuity check on the GPU. The
  test then times out on its next step, a touch tap from upstairs to walk back down; this part
  was never reached on the GPU before, and is probably the same upstairs-tap problem as
  tapmove:213/227. On SwiftShader it now times out with or without the fix (machine CPU ~92%
  during those runs), so it is not caused by the fix. Next: diagnose upstairs taps.
- Unit test `src/game/escape/strategies.test.ts` "balances strategies across seeds 1–20" (from
  4a57977) takes ~125 s on NolanPC and times out at its 120 s limit; it passes on GitHub's Linux
  runner. Raise its timeout or shorten the simulation.
- On the GPU, beacon "backwards input cancels" and "stairs beacon" now pass; story:96 passed
  alone on the GPU. Still failing on both renderers: tapmove:213, tapmove:227, wing:164 (was :155).
- Escape: the bundle is ~1.62 MB, above Vite's 1.5 MB warning (a warning only; code-split
  later if load time matters). Bookshelf Maze is ~95k triangles, mostly individual book
  spines; frame times here are software-rendered (70–170 ms) and say nothing about a real
  Chromebook — check there first, and merge/simplify shelf books if it is slow.
- Escape has not been played by a person yet: patrol timing, detection speed and how often
  students choose to hide were tuned by the bot and Claude's scripted runs only.
- Never round-trip source files through Windows PowerShell 5.1 `Get-Content`/`Set-Content`:
  it read UTF-8 Japanese as ANSI and corrupted Reception's title once (fixed).
- 2026-11-07, on Nolans-MacBook: 7 e2e specs fail on this change and on `main` alike
  (beacon "backwards input cancels" and "stairs beacon", story "returning from the
  missing-ghosts wall", tapmove "stairs taps", "floor taps", "camera drags", wing
  "finishing Chapter 2"). Baseline confirmed for beacon:153, story:96 and tapmove:200.
  Not investigated; may be environment (SwiftShader speed on this machine) or a regression
  in the recent Guest Wing / camera commits.
- `chapter2.spec.ts` "the full adventure catches all eight ghosts" is flaky under repeated
  SwiftShader load (2026-10-30): a search-marker click sometimes never reaches the answer
  phase (bathroom basket, attic table seen). The previous `main` build failed it 3/3 with
  `--repeat-each=3`, this branch 1/3; it passes alone. Probably the 1.3 s close-up settle in
  `openCloseUp` is too short at ~3 fps. Not fixed here.
- Guest Wing: software rendering (SwiftShader) shows the mystery scene's camera mid-blend in
  screenshots because frames are slow; on real hardware it settles in under a second. Not
  yet heard on speakers: the corridor clock tick and floor creaks. Old saves that finished
  only Chapter 1 before this update find the wing open too (they cannot be told apart).
- At 844x390 the Hide & Seek room list scrolls to reach the Guest Wing card.
- `beacon.spec.ts` "backwards input cancels…" failed once in a full e2e run (2026-10-19:
  the player ended 0.2 m deeper than the ~1 m entry allows, W held under SwiftShader
  load) and passed the other three times, alone and in a full run. A timing flake in
  the walk-distance check; not investigated.
- `story.spec.ts` "a locked door says so" timed out waiting for the toast late in the
  19-minute full run (2026-10-25) and passed alone. Probably SwiftShader load; watch it.
- Hide & Seek has no in-browser e2e for Shadow's Vanish move. The core unit tests cover it.
  The detective has one tuned difficulty (no selector, by design).
- Software-rendered (SwiftShader) runs are only 2–7 fps, so the full-adventure e2e test
  takes a few minutes (timeout 420 s). Draw calls: ~100–200 per floor.
- `fanSwitchTest` forces the steam to its target in one frame instead of waiting for the
  fade. It checks the switch's effect, not the easing animation.
- The `ending.mjs` results shot after `jump` shows only 1 correct answer. That is expected,
  because `jump` skips the earlier answers.

## Next Steps
000000. Escape playtest with students on a real Chromebook (the redesign is proven by bots,
   not yet by children): do they hide because it helps, do they read the turning cones and
   anticipate patrols, are the waits short enough, do they find the remote books, is the
   Maze (three detectives, shelf fading) readable and fast enough. Tuning: patrol loops and
   `detection(range, fillTime)` in `src/game/escape/sections/library/*.ts`, turn rates in
   `escape/detective.ts`; rerun `npm test -- src/game/escape` after any change (the
   strategy thresholds must hold).
- Escape sections 4–9 (Research Library, Restricted Archives) per `docs/escape-mode.md`;
  the data model already has room for light zones and moving hides.
00000. With students: do the preposition labels in close-ups turn the search into word matching
   (picking the label that matches the clue's word without thinking about the place)? If so,
   consider labels only after the first miss. And is the Japanese noun read, and does it help?
0000. On a real Chromebook with real speech: watch the bedroom look-around (does "Where is
   the ghost?" fit the turn, is the motion comfortable at its frame rate) and whether children
   accept being held during the clue in every room. Tuning: `BLEND`/`TURN` in
   `lookAroundTheRoom`, `LOOK_SPREAD`/`LOOK_PITCH` in `logic/lookAround.ts`.
000. Play Hard Story with students on a real Chromebook: are the room clues understood, is
   two/four misses the right pace for hints, do the medals feel fair for Mischief/Shadow
   (averaged over four finds), and is the notebook used. Tuning: `nextHardHint` and
   `medalFor` in `logic/hard.ts`.
00. On a real Chromebook: walk the Guest Wing (frame rate in the corridor, the camera in the
   narrow corridor and rooms, door taps by touch) and solve the 206 mystery with a student.
0. On a real Chromebook: listen to the heartbeat and footsteps (loudness against the
   detective's speech, 62/124 Hz thump on small speakers) and check first-person frame rate
   and drag-to-look by touch. Tuning is in `audio/heartbeat.ts` and `thump()` in `audio.ts`.
1. Play Hide & Seek with students on a real Chromebook: pacing of detective walks and the
   decision window, whether children understand the detective's announcements, and
   balance per ghost (seeded balance: stay ~19% win, sensible play 44–75%).
2. Play the story on a real Chromebook / phone: stairs feel, attic blackout, bathroom steam,
   touch sizes, results scrolling at 390 px.

## Codex / Delegated Work
Escape stealth redesign (2026-11-28 (2)) was written by Codex (routed) in four orders:
detective turning; layouts + strategy bots (timed out PARTIAL, finished by a correction
order); hide variety + e2e harness fixes; Maze readability + screenshot script. Claude
reviewed each, ran the e2e and screenshots (Codex's sandbox cannot bind the preview
server), fixed the e2e JSON import attribute and the faded-shelf smear itself, and
accepted the result. Nothing pending.
Hard Story (2026-11-09) was written by Claude directly at the user's request ("do yourself",
"no router"); nothing delegated, nothing pending.
First-person hiding/heartbeat/clock door (2026-10-27) was written by Claude directly at the
user's request ("do yourself"); nothing delegated, nothing pending.
Hide & Seek (2026-10-25) was written by Codex (routed) in four orders: simulation core,
stage list/unlock, playable integration, visual corrections. Claude froze the rules
(DESIGN_DECISIONS), reviewed each and accepted them. Nothing is pending.
The 2026-10-19 UI redesign was written by Codex (routed) until it hit its usage limit;
Claude reviewed the partial work, finished it (results layout, button contrast, tap-through
subtitles/hints, Prettier formatting) and accepted it. Nothing is pending.
`tests/e2e/chapter2.spec.ts` and the `fanSwitchTest` hook were written by Codex (routed),
reviewed and accepted by Claude. Codex's run timed out after the spec was green. Every
mutation it injected was checked as reverted.
