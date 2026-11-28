# Escape mode — specification (frozen 2026-11-28)

The teacher's plan ("Escape from the Library"), reviewed by Claude. Changes are marked
**(changed)** or **(added)**. This file is the contract both implementation phases build
against; the dated summary and rejected alternatives are in `DESIGN_DECISIONS.md`.

Normal Story, Hard Story and Hide & Seek are not changed in gameplay. Shared modules may be
*extended* (a new export, an optional parameter) but their existing behaviour and tests must
stay identical.

## 1. Mode entry

- **(added)** Title stage list gets a third card: **Escape** / だっしゅつ — "Sneak past the
  detectives!". Unlocked by the same rule as Hide & Seek (either `hh.ch2.v1` or
  `hh.hideseek.v1`). Link `?mode=escape[&section=1|2|3][&seed=N]` opens it directly and
  bypasses the lock (tests, teachers), like `?mode=hideseek`.
- **(added)** Progress `hh.escape.v1` (localStorage): highest section reached in the current
  area. Entering the mode offers "Start" (section 1) and, if saved, "Continue (Section N)".
  Clearing section 3 records the area as cleared.
- English help level reuses the Hide & Seek setting (Beginner / Standard / Advanced).

## 2. Architecture (generic, not library-specific)

Mirror the accepted Hide & Seek pattern: a **pure, dt-stepped simulation** in
`src/game/escape/` (no renderer, clock, audio, DOM), serializable state, commands in,
events out; a render-clock session in the scene drains events into sound/speech/visuals.

```
src/game/escape/
  types.ts        Section/Run/Detective/Ghost/Event types (below)
  geometry.ts     2D boxes, circle-vs-box slide collision, segment-vs-box LOS
  nav.ts          grid pathfinding over a section (0.25 m cells, ghost & detective radii)
  vision.ts       cone test, LOS, clipped visibility polygon for the floor cone
  perception.ts   the ONLY module that reads the ghost's true position; emits sightings/noise
  detective.ts    state machine; input is DetectiveView (no ghost truth)
  distractions.ts activation, sound events, cooldowns, uses
  hiding.ts       hide availability, English panel lifecycle, concealment rules
  run.ts          createRun / commands / step / takeEvents, checkpoints, capture, transitions
  english.ts      prompt/answer for hides, reusing logic/speechMatch + Hide & Seek accept rules
  sections/library/reception.ts, readingRoom.ts, bookshelfMaze.ts, index.ts
```

Section data is plain TypeScript objects (`EscapeSection`): bounds, walls with door gaps,
obstacles (`{id, kind, x, z, w, d, rotY, height, blocksSight, blocksMove}`), hides,
distractions, patrols, entrance, exit, camera framing, theme id. Systems never branch on a
`kind` string; `kind` only selects a renderer in the scene's prop registry. Future
environments (supermarket, museum…) add new section files and new prop renderers only.

### Core types (contract — names may gain fields, not lose them)

```ts
type Prep = "in" | "on" | "under" | "by";
interface Hide { id; prep: Prep; noun: string; objectId: string; x; z; y; approach: {x,z}; }
interface Distraction { id; objectId; kind: "bell"|"phone"|"radio"|"books"|"furniture"|"light";
  activationRange; soundRadius; duration; priority; cooldown; uses: number | null;
  response: "investigate" | "glance"; }
interface PatrolStep { x; z; pause?: number; look?: number[] /* yaws to face during pause */ }
interface Patrol { detectiveId; loop: PatrolStep[]; speed?: number }
interface EscapeSection { id; area; index; title:{en,ja}; size:{w,d}; walls; obstacles; hides;
  distractions; patrols; entrance:{x,z,side}; exit:{x,z,side,width}; camera; tutorials; theme;
  detection: DetectionTuning; }
type DetectiveMode = "patrol" | "pause" | "suspicious" | "investigate" | "pursue" | "search" | "return";
interface DetectiveView { section; self: DetectiveState; time; stimuli: Stimulus[] }  // no ghost
type Stimulus = { kind:"sight"; x; z; strength } | { kind:"noise"; x; z; loudness }
              | { kind:"distraction"; id; x; z; priority };
EscapeEvent: detectiveMode, detectionChanged, noise, distractionStart/End, hideOpened,
  answerJudged, hidden, unhidden, flushedOut, captured, sectionComplete, areaComplete,
  tutorial, line (spoken English line + subtitle)
```

Commands: `setMoveInput(run, {x,z}, sprint)`, `moveTo(run, {x,z}, sprint)` (path), `stop`,
`activate(run, distractionId)`, `requestHide(run, hideId)` (walks to `approach` first if
needed), `answerEnglish(run, alternatives)`, `cancelHide(run)`, `leaveHide(run)`,
`restartSection(run)`, `nextSection(run)`. Each returns `{ok:true}|{ok:false,reason}`.

**Fairness by construction (kept from Hide & Seek).** `detective.ts` never receives the
ghost's position. It sees only stimuli produced by `perception.ts`: a *sight* stimulus while
the ghost is actually visible to that detective (point is the true position — it is seen),
a *noise* stimulus blurred by ~1 m, and distraction events. Last-known position is whatever
the detective last saw or heard. Unit test: same seed and stimuli with a different unseen
ghost position give identical detective decisions.

## 3. Movement and camera

- Ghost speeds: walk 2.6 m/s, sprint 4.2 m/s (Shift / touch Sprint button). Detective patrol
  1.5 m/s, investigate 1.9, pursue 3.1 — **sprint always outruns pursuit** (forgiving).
  No stamina **(changed: not in plan, rejected as extra UI)**.
- WASD/arrows camera-relative; touch: reuse `TouchControls` joystick plus a held Sprint
  button; click/tap floor = path-walk (hold Shift or double-tap = sprint). Clicking a hide
  or distraction walks into range then acts.
- Collision: ghost radius 0.3 m, circle-vs-box slide against `blocksMove` obstacles and walls.
- Camera: fixed elevated three-quarter per section, gently following the ghost inside a
  clamped box, framing the whole room width at 1366x768 and 1024x600. Pitch ~50° for
  rooms, **(added) ~62° for the Bookshelf Maze** so aisles read from above. The
  camera-side wall is cut away. Tall props that cover the ghost, a detective or
  sampled points on a detective's floor cone fade to about 22% opacity.

## 4. Detection and detectives

- Vision: cone half-angle 40°, range 7 m (S1), 7.5 m (S2–S3); LOS blocked by walls and
  `blocksSight` obstacles (tall shelves, cabinets, reception counter, pillars). Low furniture
  (tables, chairs) blocks movement but **not** sight **(added: clear rule kids can learn —
  "low things don't hide you, tall things do, hiding places always do")**.
- **(added) Visible floor vision cones**, clipped by sight blockers (visibility polygon),
  colour by mode: pale yellow patrol, orange suspicious/investigate/search, red pursue.
  This is the main readability tool for children; flashlight beams are decorative.
- Detection meter per detective 0→1, only while seen in-cone with LOS. Fill time at 4 m:
  1.44 s (S1), 1.27 s (S2), 1.10 s (S3). Distance multiplies gain by
  `clamp(4 / distance, 0.96, 1.10)`, for 1.0–1.5 s at 2–6 m while walking.
  Sprinting multiplies gain by 1.5. The meter drains at 0.5/s when unseen.
  ≥0.35 → *suspicious* (stops, turns toward the sighting, shows "?", observes
  for at least 2.5 s after the last sight). 1.0 → *pursue* ("!" + line "Hey! A ghost!").
- Noise: walking makes none; sprinting emits loudness radius 3.5 m every 0.5 s. Heard noise
  → suspicious, turn toward the blurred point, then walk up to 2 m toward it.
- Pursue: chase the last *seen* point (updated only while LOS). LOS lost for 1.2 s →
  *search*: go to the last seen point, sweep left and right ±70° around the arrival
  heading for 4 s, then *return* to the nearest patrol step.
- Capture: during *pursue* with LOS, within 0.7 m. Presentation is playful: detective
  "Gotcha!", ghost puff + giggle, short "Caught! Try again" card, then restart the current
  section from its checkpoint (all detectives/distractions reset). Never restart the area.
- Priority: pursue > distraction (by `priority`) > noise/suspicion > patrol.
- The body, lantern and sight cone use the same simulation yaw. Turns take the shortest
  arc and ease to an exact stop in the last 10°. Turn rates are 90°/s for patrol, pause
  and return, 120°/s for suspicion, 150°/s for investigation, 70°/s for search and
  270°/s for pursuit. Walking aims 0.65 m along the path, or at its end if closer.
  Heading changes under 4° are ignored. Errors over 35° trigger an in-place turn.
- Patrols are fixed waypoint loops with seeded ±10% pause jitter. At a pause, the detective
  turns through the scripted looks in order, splitting any remaining pause time evenly
  between looks. If the turns take longer than the pause, it extends until the last turn
  finishes. Detectives use 0.8 m separation when crossing paths.
- Each detective is the shared `HumanFigure` detective rig with a distinct coat/hat colour
  and a flashlight cone mesh (no shadow-casting lights).

## 5. English hiding

- Hides have a prep (in/on/under/by) and noun. Requesting one (click it, or press E /
  touch "Hide" when within 1.4 m) is **refused while any detective is in `pursue`** (toast
  "Run first! Get out of sight!"); allowed in every other mode.
- While the panel is open the **whole simulation is frozen** (detectives, meters, timers,
  distractions). Panel: TTS + text "Where are you?"; answers by mic or the existing tile
  fallback (mic-free always available). Accept the phrase ("under the table") or a sentence
  ("I'm / I am under the table"); judgement reuses `logic/speechMatch` like Hide & Seek.
  After the first wrong answer show the Japanese **noun only** (`world/nounJa.ts`, extend
  the table for new nouns). No penalty, unlimited tries, Cancel is free.
- Correct → automatic hide animation (in: shrink into it with lid/flap wobble; under: duck
  under; on: float up onto it; by: tuck beside it, translucent), preposition label shown.
  Leaving: any move input, the Leave button, or E — no English.
- Concealment **(changed: made concrete)**:
  - *in / under*: invisible to detectives. Hiding also drains all meters to 0 over 0.5 s.
  - *on*: concealed when y > 1.4 m (above eye line, existing Hide & Seek rule).
  - *by*: concealed beyond 2 m; within 2 m in-cone the meter fills at half rate.
  - **(added) Seen entering**: if any detective's meter was ≥0.35 when the hide was
    accepted, that detective walks to the hide and checks it; reaching it **flushes the ghost
    out** (ghost pops out with "Boo!", detective startled/stunned 1.5 s, then pursues).
    Never an instant capture. This makes "hide out of sight" the lesson, not "hide anywhere".
- **(added) Strategic value by layout**: every section has at least one stretch of its main
  route where the patrol passes within 1.5 m of a hide and no tall cover exists, so hiding
  there and letting the patrol pass is the natural, safest play.

## 6. Distractions

Click (or E when in range and no hide closer) to activate within `activationRange`.
Emits a distraction stimulus to detectives within `soundRadius` whose mode is below
pursue. Each detective responds to its highest-priority stimulus with “What was that?”
and a 0.4 s notice pause. It turns toward the source, walks to the stand point with
in-place turns where needed, then turns to face the object. It inspects with a ±30°
sweep at up to 45°/s for `duration` before returning to the nearest patrol step.
A `glance` response skips the walk. Sight range and the drawn floor cone are halved
throughout the investigation.

An active object cannot be triggered again. Cooldown and uses are enforced independently
of the detective's travel and inspection time. An object on cooldown shows a dimmed icon
with a ring timer. Activation animates the object and shows a floor ripple for `soundRadius`.

Library distractions: service bell (S1, reach 2.5 m), desk radio (S2, reach 1.5 m), wobbling /
falling books on selected shelves (S3, `activationRange` 7 m — "remote haunting", cooldown
8 s, 3 uses each). Books that fell are reset on section restart.

## 7. Sections 1–3 (implemented now)

Rooms are separate scenes connected by matching doors. Each route moves between
short stretches of ordinary cover and designated English hides. A patrol can see
behind a shelf after passing its end. Tables, benches, chairs and low shelves block
movement and allow sight through the aisle. A *by* hide needs a recess between
tall sight blockers or between tall furniture and a wall. The furniture must screen
the hiding point from the patrol aisle. An *on* hide needs a reachable perch above
1.4 m to conceal the ghost. Across the three rooms, players can practise *in*,
*on*, *under* and *by*. The beginner routes target 1–2, 2–3 and 3–4 hide interactions
respectively. Each room offers more hiding places than its route uses.

**S1 Reception** (18 × 12 m, left to right). The entrance cabinet gives the player a
place to watch the detective. Approach the tall counter from the cabinet's north side.
The counter screens the box approach from the detective's east lookout. The detective
walks west along the public aisle and turns into the box approach, so the player says
*in the box* before the sweep. When the detective passes, haunt the service bell on
the public side of the counter and go around its north end. The final stretch runs
across open floor to the exit. The detective's circuit lasts about 28–30 s, including
the east lookout, the west sweep and a second west-facing look from the middle.
Tutorial lines cue watching, moving behind the counter, hiding, haunting and exiting
in that order.

Hiding places: *in the box* by the counter, *under the table* by the waiting
shelves, and *by the cupboard* in the recess on the counter's far side.

**S2 Reading Room** (20 × 14 m, left to top). The west reading tables, the centre
radio and cabinet aisle, and the north reference aisle form three zones. The first
detective walks the west shelves and turns into the table row. Hide *under the table*
at the turning point and leave behind the detective. The second detective loops
east and north around the reference shelf and returns south into the shared middle
aisle. Both patrols can sweep the middle at different points in their circuits.
Haunt the local radio from its screened approach and cross behind the investigator
to hide *in the basket*. The returning guard sweeps the basket approach. Leave via
the west face of the reference shelf or take the wider route behind the northern
cabinets and approach the exit along the window wall.

Hiding places: *under the table* in either the west or east reading row,
*in the basket* beside the cabinet aisle, and *by the cupboard* in the recess
behind the radio shelf.

**S3 Bookshelf Maze** (26 × 11.5 m, bottom to right). Three consecutive challenges
share a public aisle. The front stacks back onto the south wall, and the window
side leaves room for the shelf steps and the northern exit approach. At the
62° camera pitch, tall props fade when they cover a patrol's body or floor cone.

- **A. Western stacks.** The entrance opens behind a shelf screen into a short
  bend along the west wall. Turn into the narrow passage between shelves as the
  detective approaches. The detective cycles between the public aisle and the inner
  aisle in about 14 s. The box is at the end of the covered approach, where the
  detective swings into view. Leave the box after the sweep.
- **B. Cross passage.** The middle detective traverses the public aisle and returns
  through the cross passage in about 31–32 s. Haunt the middle books from the western
  box approach. The detective walks to the shelf, turns to face the books and sweeps
  around them. Use the diverted time to cross to the desk. Stay *under the desk* until
  the return sweep passes, then advance around the endcap.
- **C. Exit aisle.** The third detective walks around the east stacks in about
  21 s and looks north near the final box. Wait behind the endcap, hide *in the box*
  through that look, then leave as the detective turns east. A second strategy
  enters the box earlier and haunts the eastern books on the way out. Both cross
  north of the east stacks and pass the exit cabinet on the wall side.

Hiding places: *in the box* at the west and east crossings, *under the desk* in
the middle, *on the shelf* at the north end of the western stacks via library
steps, and *by the bookshelf* in the passage between the western shelves.

**Transitions and checkpoints.** Exit door glows softly and shows a small floating arrow
when on screen. Touching the exit (no English, allowed even while pursued — reaching the door
is the escape) → `sectionComplete` → door opens, 0.6 s fade, next section starts with the
ghost stepping in at the matching side; checkpoint = section start; progress saved. After S3:
an "Public Library cleared!" / 「こうりつとしょかん クリア！」 card with hides used, haunts used,
times caught, and buttons Play again / Title. S3's exit is labelled as leading to the
Research Library (future).

**Spawn safety (added).** At every section start no detective cone covers the entrance
within 3 m for the first 4 s.

## 8. Future sections (documented, not implemented)

| Area | Section | Main mechanic |
|---|---|---|
| Research Library | 4. Computer Room | Light switches: darkness cuts cone range to ~40%; a detective walks to the switch to restore it |
| Research Library | 5. Study Area | Sustained sound distractions (radio playing for N s holds a detective) |
| Research Library | 6. Reference Room | Darkness + distractions combined |
| Restricted Archives | 7. Sorting Room | Moving hides: NPC staff push covered trolleys on fixed routes; "In the cart" boards, ghost chooses when to leave |
| Restricted Archives | 8. Dark Archives | Flashlight patrols: cones only where the beam points, swinging |
| Restricted Archives | 9. Security Hall | All mechanics combined |

Detectives restoring lights and NPCs moving trolleys are future mechanics.
The data model reserves `Distraction.kind = "light"`, a section `lighting` zone list
and `Hide.moving?: {pathId}`. Object possession would let the ghost move inside a
box and require it to freeze when watched. Future
environments: supermarket, museum, school, warehouse, toy factory, department store,
theatre, train station — new section files + prop renderers only.

## 9. Verification plan

Unit (pure sim): geometry/LOS, visibility polygon, detective state transitions, fairness
(identical decisions for different unseen ghost positions), distraction cooldown/uses,
concealment per prep, flushed-out, capture → section restart, transitions, spawn safety,
and strategy bots using public commands across 20 seeds. They compare direct
click-to-exit walks and sprints across 0.5 s wait offsets, play beginner and alternative
routes, repeat the routes with individual hides or haunts removed, and measure entrance
safety and exit availability. The browser spec plays the shared route fixture on fixed
simulation ticks and answers the hide prompts with real tiles.

E2E (Playwright, `?mode=escape&e2e=1`): card/link entry, keyboard movement, route to each exit,
mic-free hide via tiles, Japanese noun after one miss, refused hide during pursuit,
distraction diverts a detective, capture restarts only the current section, continue from
saved section, area-cleared card. Visual script `scripts/escape.mjs` → `.tmp/escape/<size>/`
at 1366x768 and 1024x600 (each section overview, cones, hide panel, distraction moment,
capture card, cleared card). Performance: report frame time and draw calls per section;
target ≤ 150 draw calls per section. Real-Chromebook checks are for the teacher.
