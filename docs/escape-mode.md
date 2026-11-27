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
  rooms, **(added) ~62° for the Bookshelf Maze** so aisles read from above. Camera-side walls
  fade (reuse `wallFade` approach); **(added)** any tall obstacle between camera and ghost
  or a detective fades to ~25%.

## 4. Detection and detectives

- Vision: cone half-angle 40°, range 7 m (S1), 7.5 m (S2–S3); LOS blocked by walls and
  `blocksSight` obstacles (tall shelves, cabinets, reception counter, pillars). Low furniture
  (tables, chairs) blocks movement but **not** sight **(added: clear rule kids can learn —
  "low things don't hide you, tall things do, hiding places always do")**.
- **(added) Visible floor vision cones**, clipped by sight blockers (visibility polygon),
  colour by mode: pale yellow patrol, orange suspicious/investigate/search, red pursue.
  This is the main readability tool for children; flashlight beams are decorative.
- Detection meter per detective 0→1, only while seen in-cone with LOS. Fill time at 4 m:
  ~1.8 s (S1), ~1.4 s (S2), ~1.2 s (S3); faster when near, ×1.5 when sprinting. Drains at
  0.5/s when unseen. ≥0.35 → *suspicious* (stops, turns toward the sighting, "?" icon,
  slows). 1.0 → *pursue* ("!" + line "Hey! A ghost!").
- Noise: walking makes none; sprinting emits loudness radius 3.5 m every 0.5 s. Heard noise
  → suspicious, turn toward the blurred point, walk a few steps toward it.
- Pursue: chase the last *seen* point (updated only while LOS). LOS lost for 1.2 s →
  *search*: go to last-known point, look around ~4 s, → *return* to the nearest patrol step.
- Capture: during *pursue* with LOS, within 0.7 m. Presentation is playful: detective
  "Gotcha!", ghost puff + giggle, short "Caught! Try again" card, then restart the current
  section from its checkpoint (all detectives/distractions reset). Never restart the area.
- Priority: pursue > distraction (by `priority`) > noise/suspicion > patrol.
- Patrols are fixed waypoint loops with pauses and scripted look yaws; no randomness except
  ±10% pause jitter from the seeded RNG. Detectives never overlap (simple 0.8 m separation;
  the later one waits).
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
pursue; the highest-priority one walks to a stand point next to the object, inspects for
`duration` ("What was that?" / "Hmm, just a bell."), then returns. Cooldown and uses
enforced; an object on cooldown shows a dimmed icon with a ring timer. Feedback: object
animation, a floor ripple ring showing `soundRadius`, the detective's "?!" and line.

**(changed 2026-11-28)** On arrival the detective faces the haunted object, and while it
investigates a haunt its sight range is halved (`sightRange`; the floor cone shrinks too).

Library distractions: service bell (S1, reach 2.5 m), desk radio or table lamp click (S2), wobbling /
falling books on selected shelves (S3, `activationRange` 7 m — "remote haunting", cooldown
8 s, 3 uses each). Books that fell are reset on section restart.

## 7. Sections 1–3 (implemented now)

Rooms are separate scenes connected by matching doors **(changed: not one continuous world
— keeps draw calls and nav small on Chromebooks; consistency comes from matched door sides
and a walk-through-door transition)**. Coordinates: x right, z toward the camera (bottom
wall = camera side), origin room centre.

**S1 Reception** (18 × 12 m). Enter left wall (x=−9, z=0), exit right wall (x=+9, z=−2).
Reception counter (tall, blocks sight, 4 × 1 m) centre; service bell on its corner (bell
range 1.5 m, sound radius 9 m — reaches the whole room). Waiting chairs (rows of 3, low),
two small tables (hide *under the table*), storage boxes near the left-top (*in the box*),
a chair cluster (*by the chair*), bookshelves and cabinets along the top wall (tall), desk
(*by the desk*: behind the counter's far side). One detective, loop around the counter that
passes in front of the exit every ~12 s with a 2.5 s pause facing the entrance side.
Tutorials (once each, one line, non-blocking): move → stay out of the light cone → hide
(first time near a hide) → haunt the bell (first time near it) → the exit glows.
Vocabulary: by the desk, in the box, under the table, by the chair.

**S2 Reading Room** (20 × 14 m). Enter left (x=−10, z=+2), exit top wall (x=+4, z=−7).
Three rows of reading tables (low; *under the table*) with benches and chairs (*by the
chair*), low shelves (block move, not sight) and two tall shelf islands (block sight),
windows on the top wall with window seats (*by the window*), storage baskets (*in the
basket*). Desk radio distraction (range 1.5 m, radius 7 m). Two detectives: A walks the
left/centre table aisles (long loop), B patrols the top wall in front of the exit with a
look-out pause; their timings leave a safe 4–6 s gap at the exit every cycle. The direct
sprint line to the exit must cross both cones at least once per cycle, so table-to-table
hiding is the intended play.
Vocabulary: under the table, by the chair, in the basket, by the window.

**S3 Bookshelf Maze** (20 × 16 m). Enter bottom wall (x=−6, z=+8), exit right wall
(x=+10, z=−5). Five long rows of tall shelves (block sight) with two cross passages,
storage boxes (*in the box*), reading desks (*under the desk*), shelf ends (*by the
bookshelf*), and low library steps beside one short shelf whose top is a hide (*on the
shelf*, y ≥ 1.5). Two routes: a short central-aisle route crossing a patrol, and a longer
perimeter route with more cover. 4–5 books distractions on shelf faces. **Two detectives
(changed: not "two or three")** — A walks along the central aisles, B crosses between them
through the cross passages. A third only if the verification shows the section is too
easy, and then recorded as a decision.
Vocabulary: by the bookshelf, on the shelf, in the box, under the desk.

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

Future mechanics planned in the data model now: `Distraction.kind = "light"` and a section
`lighting` zone list (unused yet); `Hide.moving?: {pathId}` (unused yet). Object possession
(ghost moves inside a box, must freeze when watched) is a later mechanic. Future
environments: supermarket, museum, school, warehouse, toy factory, department store,
theatre, train station — new section files + prop renderers only.

## 9. Verification plan

Unit (pure sim): geometry/LOS, visibility polygon, detective state transitions, fairness
(identical decisions for different unseen ghost positions), distraction cooldown/uses,
concealment per prep, flushed-out, capture → section restart, transitions, spawn safety,
and **(added) a solvability bot**: scripted waypoint plans (with hides/distractions) per
section run headless through `step` across 20 seeds must reach the exit without capture —
S3 with two distinct routes — and a naive straight sprint in S2 must be spotted at least
once per seed (proves the hiding matters). The bot harness is untrusted until it has
failed on a planted blocking change.

E2E (Playwright, `?mode=escape&e2e=1`): card/link entry, keyboard move to each exit,
mic-free hide via tiles, Japanese noun after one miss, refused hide during pursuit,
distraction diverts a detective, capture restarts only the current section, continue from
saved section, area-cleared card. Visual script `scripts/escape.mjs` → `.tmp/escape/<size>/`
at 1366x768 and 1024x600 (each section overview, cones, hide panel, distraction moment,
capture card, cleared card). Performance: report frame time and draw calls per section;
target ≤ 150 draw calls per section. Real-Chromebook checks are for the teacher.
