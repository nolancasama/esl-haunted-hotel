# Design Decisions

## 2026-11-28 — Escape: how the stealth redesign plan was applied (Claude)

- **Accepted** the user's redesign plan (smooth physical turning, rooms built from safe
  pockets and short exposed stretches, hides placed where patrols pass, distractions that
  open windows, no English quotas), with the turning/detection timings as targets.
- **Changed:** "waiting alone should not win" is proven by strategy bots
  (`strategies.test.ts`: wait-and-sprint probe, beginner plans, load-bearing hides,
  distraction value, alternative routes, fairness) rather than judged by feel. The plan's
  hide counts are hides a beginner *uses*; rooms offer more (3/4/5) so the children have a
  choice and practise all four prepositions. The first redesign placed exactly the target
  count, which removed *on* and *by*; rejected for that reason. S3 has three detectives
  (one per challenge), not wider cones.
- **Not done by Claude:** "play each section" as a fun judgement; bots and screenshots
  cannot say whether it is fun. That needs a student playtest on a Chromebook.
- **Faded shelves draw a depth-only pre-pass** (`Room.tsx`, renderOrder 10, colour 11),
  so a faded shelf shows only its front faces instead of every book smearing through
  every other one. Both passes draw after the floor cones and rings (renderOrder 5–9)
  and the depth material is transparent so three.js queues it with them; an opaque
  depth pass drew first and hid the cones behind faded shelves. Rejected: hiding the
  books while faded (pops visibly as the fade crosses a threshold).

## 2026-11-28 — Escape: stealth level redesign of sections 1-3

Reception teaches the sequence with one detective, the counter, one box and the
bell. Reading Room splits coverage between two patrols, with the west table and
basket as timed stops and the screened radio opening the shared aisle. Bookshelf
Maze keeps three detectives so the west stacks, middle crossing and east exit each
have their own sweep. The third detective makes the final box matter after the
middle books have diverted the second detective. The east loop leaves recurring
exit windows and supports both a timed crossing and a second crossing with the
eastern books.

The Maze is 26 × 11.5 m. The front stacks back onto the south wall, and the
entrance turns immediately into the western shelf passage. The window-side
aisle serves the shelf steps and the northern exit approach. Escape tall props
use the existing ghost fade when they occlude a detective's body, feet or
sampled points on the clipped floor cone.

The beginner targets are hide interactions per run: 1–2 in Reception, 2–3 in
Reading Room and 3–4 in Bookshelf Maze. The rooms offer 3, 4 and 5 hiding places
respectively. Put each hide near a patrol leg or on a strategy route, and offer
all four prepositions (*in*, *on*, *under*, *by*) across the three rooms.

| Section | Direct escape ceiling | Beginner time limit | Hides available | Beginner hide target | Haunts used | Wait limit | Required load-bearing hides |
|---|---:|---:|---:|---:|---:|---:|---:|
| S1 Reception | 20% | 60 s | 3 | 1–2 | ≥1 | 8 s | 1 |
| S2 Reading Room | 5% | 90 s | 4 | 2–3 | ≥1 | 8 s | 2 |
| S3 Bookshelf Maze | 0% (0% observed) | 150 s (43.15 s max observed) | 5 | 3–4 (3 used) | ≥1 (1 used) | 8 s (7.65 s longest) | 3 (3 confirmed) |

All three rooms met these limits with the additional hides. The beginner routes
cleared without pursuit on seeds 1–20, as did the second routes for S2 and S3.
The direct escape ceiling applies to both clean sprints and all sprint/walk
escapes. The direct probe starts at half-second offsets through one
full patrol circuit plus five seconds, rounded up to the next sampled offset.
A hide is load-bearing when skipping its English answer and waiting at the same
approach gets the player spotted or captured on at least 16 of 20 seeds.
Omitting the radio in S2 or the middle books in S3 meets the same threshold.

Place each *by* hide in a recess between tall sight blockers or between
tall furniture and a wall, with the hiding point screened from the patrol aisle.
Use a reachable perch above 1.4 m for an *on* hide. Low tables, benches, chairs
and short shelves leave clear sight lines.

Rejected a permanent exit guard because the door needs recurring safe windows.
Rejected combining the middle and east Maze sweeps under one patrol because the
middle haunt would also clear the final challenge. Rejected question quotas at
the door and exposed *by* hides beside ordinary furniture. English opens a
hide, and reaching the door completes the section.

## 2026-11-28 — Escape: physical detective turning

- Detective yaw turns along the shortest arc at up to 90°/s in patrol, pause and return,
  120°/s when suspicious, 150°/s when investigating, 70°/s in search and 270°/s in pursuit.
  Turns ease over the last 10° and finish exactly. Walking aims 0.65 m along the path
  or at its end, ignores heading changes under 4°, and turns in place for errors over 35°.
  Patrol looks share any pause time left after the turns, with the existing seeded ±10% jitter.
- Walking sight fills the meter in 1.0–1.5 s at 2, 4 and 6 m. The four-metre fill times
  are 1.44 s, 1.27 s and 1.10 s in Library order. Distance scales gain by
  `clamp(4 / distance, 0.96, 1.10)`, sprint adds ×1.5, and unseen meters drain at 0.5/s.
  Suspicion holds for at least 2.5 s after the last sight. Heard noise turns first,
  then prompts a walk of up to 2 m toward the blurred point.
- Search walks to the last seen point and alternates ±70° around the arrival heading
  for four seconds. A haunt prompts a line and a 0.4 s notice pause, then a turn
  toward the source, a walk to the stand point, and a turn to face the object.
  The detective sweeps ±30° at up to 45°/s for the inspection duration before returning
  to the nearest patrol step. Sight range stays halved throughout the investigation.
- Rejected smoothing yaw only in the renderer because the drawn cone and detection
  cone could disagree. The body, lantern, floor cone and perception use simulation yaw.

## 2026-11-28 — Escape: visual architecture (Claude) and the haunt rule

Built by Claude directly at the user's request ("any major visual architecture you do").

- **Scene structure** (`src/scene/escape/`): `Room` (floor, walls, windows, doors, lights,
  props), `EscapeDetectives`, `EscapeGhost`, `EscapeFx`, `EscapeCamera`, composed by
  `EscapeScene`. Moving things read `getEscape().run` every frame; React re-renders only
  on section change. The session (`src/game/escape/session.ts`) is the single seam: it steps
  the run, fans events out through `onEscapeEvent`, owns the fade between sections, the
  captured/cleared `card`, progress `hh.escape.v1`, keyboard movement and the `E` action.
- **Prop registry** (`props.ts`): one low-poly builder per obstacle `kind`, sized from the
  obstacle's own w/d/height (what blocks sight is exactly what is drawn); deep props are
  built along x and turned. Low props merge into one draw; tall sight-blockers are one mesh
  each so they can fade. Bell, radio and loose books are drawn (animated) by the effects
  layer and stand on whatever furniture is under them. Library look: green banker's lamps,
  double-sided book stacks, card-catalogue cabinet, a full-depth reception counter top.
- **Room shell**: far wall full height with night windows (behind window seats, else in free
  spans); side walls slope down toward the camera; the camera-side wall is a 0.5 m cut-away
  (rejected: fading walls — a fixed cut-away is calmer and never flickers). Each section has
  its own wallpaper/floor palette. Two warm point lights per room plus each detective's
  lantern (Chromebook budget); no shadow maps.
- **Camera**: fixed pitch per section; the distance is solved so the whole room (floor
  corners, near cut-away, far wall) fits inside the HUD-safe frame at any aspect; the look-at
  point leans gently toward the ghost. Screens under 500 px tall zoom to ~70% and follow
  further. Tall props that cover the ghost or a detective fade to 22% (3D ray-box test).
- **Detectives** reuse the story's human rig with a coat colour each (yellow, orange, blue:
  `useHumanFigure(palette)`, default unchanged) and keep the hotel's lantern rather than a
  flashlight beam (consistent character; the floor cone carries the meaning). Floor cones
  come from the simulation's own visibility polygon (~15 Hz), pale yellow / orange / red by
  mode, with a brighter edge line. Over the head: a meter bar while sight builds, then "?"
  (wary) or a red "!" (chasing); stars while stunned.
- **The ghost** is Sneaky (the masked ghost suits a stealth mode; ghost choice may come
  later). It leans into walking/sprinting, poses per preposition when hidden (in: shrunk,
  peeking over the rim; under: squashed; on: curled on top; by: tucked, see-through) and has
  a faint player-only silhouette drawn through furniture so it is never lost.
- **Feedback**: hide labels (the existing "in/on/under/by" pills) and a stand-here ring
  appear within ~3 m; haunt-able objects always shimmer purple (brighter in reach) with a
  cooldown ring; haunts pop "DING!/THUD!/♪♫" with a ripple showing the sound radius;
  sprinting draws small white noise ripples (teaches that sprinting is loud); "Boo!" on a
  flush-out, "Gotcha!" on capture. The exit is a lit doorway with floor glow and a bobbing
  arrow.
- **Haunt rule changed (sim)**: a detective investigating a haunt faces the haunted object
  on arrival and its sight reaches half as far while it investigates (`sightRange` in
  `vision.ts`, shared by perception and the drawn cone, so the cone visibly shrinks). Why:
  the first look showed the bell pulling the detective to the ghost and the exit route with
  full sight, which redirected nothing. Reception's bell reach is 2.5 m (was 1.5) so it can
  be rung from cover. Rejected: moving the bell (every placement left the detective looking
  at the ghost's escape route).
- Tutorial lines added for the Reading Room ("Two detectives! …", "Hide under a table …")
  and the Maze ("Click glowing books …", "Find your own way …").

## 2026-11-28 — Escape phase A simulation details

- Simulation ticks are 50 ms. Commands and the event queue are part of the JSON state;
  capture holds the current section until `restartSection`, and section completion waits
  for `nextSection`, giving the future presentation layer control of cards and fades.
  Restart resets the section's RNG, detectives, ghost, distractions and timers while
  preserving cumulative stats and tutorials already shown during the run.
- At four metres, detection uses each section's frozen fill time. Distance multiplies
  that rate by `clamp(4 / distance, 0.5, 2)`, before the specified sprint/concealment
  multipliers. Noise suspicion advances up to two metres at 1 m/s and returns after
  two seconds without sight. Search inspects for four seconds after arrival at the
  last seen point. A pursuing detective keeps LOS evidence outside its cone, but that
  evidence does not fill the meter; capture needs LOS, not facing.
- A distraction's sound is emitted once to detectives in range and below pursuit at
  activation. Its serialized recipient list survives save/resume; each activation has
  its own token so later uses can attract the same detective again. `glance` turns
  without walking. Object duration and the detective's inspection duration start at
  activation and arrival respectively. A queued haunt stops walking when it reaches
  activation range.
- Hide acceptance checks suspicion before concealment drains the meter. A seen-entry
  check targets the public approach point, flushes there, and gives the full 1.5 second
  stun before pursuit. English accuracy counts accepted questions; cancelled panels
  do not count as attempts at a completed question. All Library hiding nouns already
  have Japanese translations; the noun coverage test now includes Escape data.
- Reception's counter circuit is 16 m, nominally 13.17 seconds including its 2.5 second
  west-facing pause (the frozen brief's approximate twelve seconds). The east-end
  waypoint is on the exit's sightline, 6.5 m from the door and inside the 7 m sight range.
  Walking all the way to the east wall made the same full counter circuit exceed twenty
  seconds; the closer circuit retains the specified 1.5 m/s speed. The desk sits farther
  behind the counter to keep this circuit clear; the eastern table hide is within 1.5 m.
- Reading Room A circles clockwise, keeping its northward leg out of exit sight range.
  B patrols the top aisle between x=-3 and x=3, with its four second lookout spending
  two thirds facing west and one third facing the exit. Its outbound walk and far-end
  pause produce a measured approximately five second clear exit window each cycle,
  across all twenty tested seeds. Low furniture leaves a physical direct sprint lane;
  the naive sprint produces sight evidence for both detectives and at least one meter
  above 0.35. Bookshelf Maze's eastern reading desk leaves the central aisle clear and
  provides a hide beside the lower cross passage. Its central bot route waits behind a
  shelf after haunting books; the perimeter route uses the outer cover.
- The solvability harness was checked with a temporary cabinet across Reception's exit:
  the previously passing seed-1 plan failed with `unreachable destination`. The cabinet
  was removed before final validation. No mutation hook or alternate simulation rules
  remain in production code.

## 2026-11-28 — Escape mode ("Escape from the Library"), sections 1–3

The teacher's plan, accepted with Claude's changes; the full frozen spec is
`docs/escape-mode.md`. Summary of what was decided beyond the plan:

- **Third title card "Escape" (だっしゅつ)**, same unlock as Hide & Seek, link
  `?mode=escape[&section=]`, progress `hh.escape.v1` with Continue.
- **Pure simulation like Hide & Seek** (`src/game/escape/`), detective AI fed only by a
  perception module (no ghost truth), sections as generic data; `kind` strings only pick
  renderers. Rejected: scene-coupled AI (untestable, not reusable for other buildings).
- **Separate room scenes joined by matched doors**, not one continuous library. Rejected
  for Chromebook draw calls and nav size; door sides keep the geography consistent.
- **Clear sight rule**: tall things block sight, low furniture does not, hiding places
  always conceal (in/under fully; on above eye line; by beyond 2 m). **Visible floor vision
  cones** clipped by cover are the main readability tool for children.
- **Seen entering → flushed out, not captured**: if a detective was suspicious when the
  hide was accepted, it checks the hide and the ghost pops out with "Boo!", stunning it
  1.5 s. Keeps English hiding strategic ("hide out of sight") without punishing.
- **Forgiving pursuit**: sprint (4.2 m/s) always outruns pursuit (3.1 m/s); capture only
  within 0.7 m with sight; capture restarts only the section. No stamina (rejected: extra UI).
- **Hiding refused only during `pursue`**; the world is frozen while the English panel is
  open; leaving, sprinting, distractions and doors never ask English.
- **Bookshelf Maze uses two detectives**, not "two or three"; a third only if verification
  shows it too easy. Steeper camera (~62°) there; tall shelves fade when they cover the ghost.
- **Solvability bot**: scripted routes per section across seeds must escape uncaught, and a
  naive sprint across the Reading Room must be spotted (proves hiding matters).
- Sections 4–9, light switches, moving trolleys, possession and other buildings are
  documented in the spec only; the data model leaves room for lights and moving hides.

## 2026-11-24 — The clue's noun in Japanese after one miss; preposition labels on hiding places

The user's plan, with Claude's changes marked **(changed)** or **(added)**.

- **Japanese for the noun after the first empty search.** Under the English clue:
  "bed = ベッド". Only the noun (or noun phrase, "red box = あかい はこ"), never the
  preposition. It appears with the first empty search for the current clue and stays until
  the ghost is found or the clue changes (relocation, the next round, the next ghost). It is
  derived from the hunt's own per-clue counter (`wrongSearchesThisClue >= 1`), which every
  clue change already resets, so there is no new state to keep in step. Normal Story, Replay,
  Hard Story and Practice alike. In Hard Story, looking again at a place already found empty
  costs nothing, so it does not count as the first miss either.
- **Boo replays the English clue when the translation appears**, without holding the close-up
  (like Hard Story's room hints). The second-miss "Listen!" repeat and Hard Story's room clues
  at 2/4 misses are unchanged, as is the help ladder (no glow, no picture from one miss).
- **Translations live in one table**, `world/nounJa.ts` (`NOUN_JA`, keyed by the hiding-place
  noun that the furniture data already carries). `nounJa.test.ts` fails if any searchable noun
  lacks one. **(changed)** Only nouns that are really hiding places are listed (window,
  bookshelf, basket, bathtub, suitcase... from the plan; wardrobe, rug, fireplace and
  grandfather clock are not hiding places in this game). **(changed)** Words children use:
  bathtub = おふろ（よくそう）, not 浴槽 alone; harder kanji carry their reading in brackets
  (本棚（ほんだな）, 窓（まど）, 洗面台（せんめんだい）).
- **(added) The Settings "Japanese" switch turns it off**, like every other Japanese line, so
  a teacher who wants English only still gets English only.
- **Close-up markers show their preposition** ("in", "on", "under", "by", lowercase) instead
  of "?", at the hiding place's existing anchor (on: above the top; under: at the front of the
  space beneath; in: inside; by: beside), so the label always comes from the spot's own
  preposition data. One style for all four (a lavender storybook pill, gold when selected), so
  the word is learnt, not a colour. **Trade-off accepted at the user's request:** the "?" was
  chosen (2026-10-12) so that only the position taught the word; with labels a student in a
  close-up can match the clue's word to a label. They must still find the right furniture,
  and still say the whole sentence.
- **(added) Labels keep a fixed size on screen** (7.2% of the screen height, 42–56 px:
  readable and tappable on a 1024x600 Chromebook however far the close-up camera is), and a
  small screen-space pass (`scene/markerLayout.ts`) keeps one object's labels apart (the
  higher hiding place stays above), out from under HUD panels (a tall shelf's "on" sat under
  the clue card; the old "?" did too) and on screen. Hit-testing follows the drawn label.
- Rejected: a different colour per preposition (the plan's own rule); Japanese for the whole
  sentence (the preposition is the thing being learnt).
- **(added) Test harness:** `clickMarker` waits until the marker stops moving before clicking.
  Under software rendering the close-up camera can still be easing in, and the click landed
  where the marker had been — very likely the documented "a search-marker click never reaches
  the answer phase" flake in `chapter2.spec.ts`.

## 2026-11-24 — Room entry: held still for Boo's clue; the first room's look-around

The user's plan, with Claude's changes marked **(changed)** or **(added)**.

- **(changed, reverses 2026-10-12 "Students can search while Boo is still reading the
  clue") Controls are held during the room-entry clue.** From walking into a ghost's room
  until Boo has asked "Where is the ghost?" and given the clue, the story is in phase
  `busy`: no walking (keys, joystick, taps), no furniture, no E/R, queued paths cancelled.
  The old complaint was that E was *silently* ignored; now the joystick and search button
  disappear and the subtitle/clue card show why. Inputs are dropped, never queued; keys
  still held when it ends count only after they are released (`ignoreHeldKeys`), and the
  joystick clears its input if it is hidden mid-touch.
- **Completion follows the speech promises**, which already end on `onend`, `onerror`,
  a per-line watchdog (Chromebooks that drop `onend`) or a length estimate (no speech
  synthesis). **(added)** A 30 s watchdog lets go whatever happens. Music and ambience
  already duck under Boo's voice; the ghost's in-room mischief waits (`busy`).
- **Where it applies:** Normal Story and Replay room entries (every ghost's first entry).
  Not on revisits or "Listen again". **Hard Story and Practice are unchanged**: they never
  had a room-entry clue (their clue comes as the encounter starts, already in `busy`).
- **(added) A short step just inside the door** (0.8 m) when the hold starts, so nobody is
  frozen straddling the threshold. Players already well inside stay put.
- **The first room's look-around** (bedroom, first encounter, once per playthrough,
  `roomLookShown` reset by `startGame`): the camera comes down into the player's eyes
  (1.2 s blend), turns left → right on the spot (±0.85 rad, 3.8 s, ease in/out, no pause
  on anything), then rises back to the room's own camera (1.1 s) before the clue.
  Sleepy's snore and "Where is the ghost?" play during the turn; **(changed)** the answer
  "It's under the bed." comes after the camera is back, so it lands with the whole room in
  view and the clue card up. Pure maths in `logic/lookAround.ts`.
- **(changed) Standing point 1.7 m in and 0.4 m to the latch side**, not "just inside":
  the bedroom door hangs on its west jamb and opens 100° into the room, and from 0.9 m its
  leaf filled half the screen at the start of the turn. A narrow edge of it can still show
  at the far left on 844x390; accepted (phones are the fallback).
- **No ceiling, so the pitch is -0.24 rad**: the top of the picture stays below the far
  walls at 16:9 and 2.2:1 (`lookAround.test.ts`). The player fades out as the camera starts
  down (`rt.camera.look`) and stays hidden on the way up until the camera is 3.2 m away
  (`CameraShot.hideNear`); Boo steps out of view as in every scripted shot.
- **Not deliberately revealing:** the hidden ghost is not drawn at all; the turn is even.
  The bed's existing under-furniture shadow reads as a dark patch from eye level; it is the
  same shadow every view has, so it was left alone.
- Rejected: an orbit or dolly through the room (the plan asks for the player's view);
  speaking the whole question and answer during the turn (the clue is clearer in the room
  view); fixed timers for the hold (speech-driven with fallbacks instead).


The user's plan, with Claude's changes marked **(changed)** or **(added)**.

- **A separate difficulty, not a new mode.** `GameState.hard` with `mode: "story"` and
  `scope: "all"`, so the intro, the Chapter 2 cutscene and stairs, the ending and the
  spoken answer (mic and word buttons) are the Normal Story's own. Normal Story, random
  replay and Hide & Seek take no Hard code path (their plans have no `searchRooms`).
- **(changed) Unlock needs a new key.** No existing flag proves the full story was finished:
  `hh.replay.v1` and `hh.finish.v2` are also written by Chapter 1 alone and by random
  replays. Hard opens only from `hh.hardstory.v1`, written when the full Normal Story with
  fixed hiding places ends with all eight caught (`earnsHardStory`). Old saves stay locked.
  The stage list shows Normal Story / Hard Story (locked: "Finish Normal Story to unlock!")
  / Hide & Seek; the first stage list after unlocking plays a one-time sparkle
  (`hh.hardstory.seen.v1`).
- **Plans are pre-generated and seeded** (`logic/hard.ts` `hardPlan`): same ghosts, same
  order, Chapter 1 downstairs and Chapter 2 upstairs. A room is picked first (so rooms,
  not just spots, are random), then a spot. A clue must describe exactly one place in its
  room (so searching that place settles the room) and preferably fit 2+ rooms of the
  chapter; every current preposition has such clues on both floors.
- **(added) Ghosts never move while hidden.** Relocation after empty searches is off.
  Finale ghosts (Mischief, Shadow) still re-hide after each correct answer, now anywhere in
  the chapter, with a new preposition each time (pre-chosen in the plan).
- **(changed) Clues keep "It's ..."** (not "He's"), because the answer frame is "It's ___
  the ...". Room clues: after 2 empty searches "It's not in the <room>." (only a room the
  ghost is not in), after 4 "It's in the <room>."; as soon as only one room can be left,
  Boo names it. They show under the clue card and replay with it. Room clues are target
  English, so no Japanese (as with all clues); Boo's instructions have Japanese.
- **Searching:** a miss anywhere in the chapter counts; the same place again costs nothing
  and its marker is dimmed. Misses show a crossed-out ghost (an original SVG, **(changed)**
  from emoji, which some devices cannot draw). Boo speaks a room clue without holding the
  close-up. Object/spot glow help only after the room has been named (6 and 8 misses).
- **No beacon to the ghost's room.** Only the stairs glow when the chapter is upstairs and
  the player is downstairs; the upstairs "follow the glowing circle" shot is skipped.
- **(added) Room-specific ghost tricks are off in Hard** (storage rattles, playroom toys,
  instruments, bathroom steam, the entry cue in the room): they would give the room away.
  A quiet, non-positional voice (snore, munch or giggle) replaces them. Shadow's escape
  rattles the room it was found in.
- **Notebook** (top right, under the gear): the chapter's four rooms as Not checked /
  Checked (n) / No ghost / It's here!. "No ghost" only when certain: Boo said so, Boo named
  another room, or the one place there the clue names was searched.
- **Medals** per ghost from empty searches before each find (a finale ghost: the average):
  gold 0–1, silver 2–3, bronze 4+. Shown for a moment at capture, on the results portraits,
  and in a "Ghost Hunter Report" above the usual stats. Play Again replays Hard. No timer.
- **The Guest Wing keeps its own rules** and is not part of Hard; its spots are "elsewhere".

## 2026-11-07 — The detective crouches with real knees

- **The leg is jointed (thigh, shin, foot) and solved with two-bone IK.** The old
  crouch rotated each one-piece leg 1.55 rad at the hip and tilted the whole figure
  from the floor, so the legs stuck straight out and the feet left the floor. Now the
  hips drop and move back, the feet stay where they stood, the knees bend forward and
  open a little outward (the leg turns about its hip-ankle line, which keeps the foot
  fixed), and the feet are turned back flat. The knees open outward because the long
  raincoat otherwise hides them completely. Rejected: an animation library or
  skinned mesh (heavy, and the figure is a few merged primitives).
- **The torso leans at the hip and the head tilts at the neck.** `HumanFigure` gained
  `torso`, `neck`, `knee*` and `foot*` joints. Each piece is built where it was in
  figure space and then moved onto its joint, so colours and proportions are
  unchanged. The story player never moves the new joints and looks as before.
- **The pose comes from the hiding place** (`scene/crouchPose.ts`): under → deep
  crouch with the lantern low; in → squat for a low box, standing for a wardrobe;
  on → by the surface height (a rug: squat; a table: stand and look down; a high
  shelf: look up); by → by object height. Heights are object `spec.h`, or the
  ghost's surface for "on".
- **Lower, hold, rise is presentation only.** An eased ramp lowers him in 0.45 s and
  raises him in 0.55 s, inside the core's 2 s search and 0.8 s react. Search timing,
  rules, suspicion and AI are unchanged.

## 2026-10-27 — First-person hiding, heartbeat, and the clock door

The teacher's plan, with Claude's changes marked **(changed)** or **(added)**.

**Camera.** Hiding is first person, strategy is overhead. The first spot, the
Move destination picker, English panels and ability targeting use the existing
overhead room view. A relocation is followed in third person (behind and above
the ghost), and arrival returns to first person. The Stay/Move card appears over
the first-person view; Stay keeps it. **(changed)** The camera mode is a pure
function of match and session state (`cameraMode` in `hideSeek/views.ts`), not
a second stored state machine, so it cannot drift from the match. Transitions
are timed, eased moves (0.7 s; instant with reduced motion), and **a decision
countdown does not run until the camera has settled** (`hsPresentation.cameraSettling`).
The first hide is held in the room view for 0.9 s so the student sees the ghost
in its place, and an ability fired while hidden gets a 1.6 s room view.
Rejected: a free-roaming or pointer-locked camera.

**A view per hiding place, from the spot data (`hidingView`).** Under: low
(half the clearance, at most 0.3 m), 0.45 m back from the edge so the underside
frames the top of the picture, looking out of whichever open side faces the
most room (a table's long side, a bed's side). In a lidded box, basket or crate: a
slit between the front wall and a lid lifted 10% **(added: the lid really opens a
crack, and the detective really opens lids and the clock door when inspecting
them; before, these parts never moved in Hide & Seek)**. In the bathtub: over the
rim. In the clock: inside the case, framed by its sides and door. On: above the
surface, looking down toward the middle of the room. By: turned so the object's
near edge sits about 24° off-centre, on whichever side opens onto more room,
so the object covers one side of the view. **(changed)** "By" first aimed at the
room centre, which stared straight into tables in mid-room, and then offset
from the object's centre, which still filled the view with the piano. Every
view is checked in `views.test.ts` (inside the room, not inside other furniture,
two metres of room ahead), and all 8 rooms were checked as rendered views
(`node scripts/firstperson.mjs`). No furniture fades in first person (no X-ray).
The student's own ghost is not drawn when the camera is within 0.9 m of it.

**Looking.** Drag (mouse or touch) or the arrow keys, ±32–45° per spot and a
small vertical range, smoothed. **(changed)** No mouse-hover look: the view would
swing every time a student reaches for a button.

**Heartbeat.** Procedural Web Audio lub-dub on its own bus under the effects
volume. Level from the detective's horizontal distance (silent beyond 6.5 m,
linear to 1 at 0.8 m), 65→130 BPM, smoothed (faster up than down). Ducked to 15%
while English is spoken, silent while the microphone listens or an English panel
is open, and off while paused, in the background, after the match and outside
Hide & Seek. One scheduler, which stops itself when the level is zero or the
audio context is suspended. Settings → Hide & Seek → Heartbeat sound.
**(added)** a settings button in the Hide & Seek HUD. Settings were reachable
only from the title, and opening them pauses the match.

**Footsteps and search.** Detective footsteps on each footfall, louder and
panned by distance and direction from the view. **(changed)** Walking is detected
from actual movement, so a paused match (decision, English) no longer walks in
place. The detective crouches to look under things.

**The end.** Found: hold first person for 1.1 s (the detective at the spot,
the lid open), a small "poof", then a third-person shot of the surprised ghost
popped out of its hiding place, then Found!. Escaped: the ghost celebrates in
shot. The results card waits 2.6 s for this. **First-person hiding** can be
switched off in Settings (default on); off restores the overhead view throughout.

**Grandfather clock door.** The door frame ended at 1.35 m under a cornice at
1.43 m, leaving an 8 cm slot. It now reaches 1.426 m (4 mm clearance), and it
sits 2 mm proud of the body instead of 1 cm inside it. Tested in `polish.test.ts`:
no slot, no overlap when closed, and it stays under the cornice when open.

## 2026-10-25 — Hide & Seek (Ghost Mode) and the two-card stage list

The teacher's plan, with Claude's changes marked **(changed)** or **(added)**.

**Stage list.** Exactly two cards: **All Levels** (ぜんぶのステージ, the existing
eight-ghost adventure) and **Hide & Seek** (かくれんぼ). Chapter 1, Chapter 2 and
Practice are no longer cards, but `?mode=`/`?chapter=` links still work
(teacher links, e2e). The Random toggle stays under the cards once unlocked.
Hide & Seek unlocks when Chapter 1 is complete. That is the existing `hh.ch2.v1`
flag, already saved at the 4th capture in the full adventure (`chapterTwo()`) and
at the end of Chapter 1 played alone. A dedicated `hh.hideseek.v1` flag is saved
at the same points, and the mode is unlocked if either flag is set, so existing
Chapter 1 graduates get it without a migration. **(added)** Link
`?mode=hideseek[&ghost=&room=&seed=]` opens the mode directly (tests, teachers).
It bypasses the lock the way `?chapter=2` already does.

**Rules (frozen).**
- One ghost (student), one human detective (the existing player figure, not Boo),
  one room, 5 searches, 2 relocations, 1 ability. Surviving the 5th completed
  search wins. Being found loses.
- A *search* is a completed inspection of one hiding spot. Inspecting a decoy
  counts as a search. **(changed)** Walking toward a sound is not a search,
  but every investigation ends by inspecting a real spot.
- **(added) Concealment by preposition.** Spots *in* and *under* are concealed.
  Spots *on* and *by* are exposed: visible if they are in the detective's vision
  cone, unoccluded, and within range. The exception is an *on* spot above eye line
  (spot y > 1.4 m: shelf tops etc.), which is concealed. Being visible produces a
  glimpse (suspicion), never an instant loss. In return, the detective's search
  prior favours in/under over on/by. That keeps all four prepositions strategically
  live: exposed spots are searched less but can be glimpsed.
- **(added) One relocation per detective search**, and none while one is under way.
  A relocation is spent when the English answer is accepted and the ghost starts
  moving. Cancelling the panel before that spends nothing (time was frozen, so
  nothing was gained). Moving is locked once the detective has started inspecting
  the spot the ghost is in.
- Normal relocation reach is limited (path distance, ~4.5 m, tuned per room so
  every room has several options). Movement follows collision-safe floor paths.
  The ghost floats, never teleports, and only ends on valid spots.
- Discovery: (a) the detective inspects the occupied spot (or the spot the ghost
  is arriving at), or (b) **caught in the open:** the ghost is in transit, not
  invisible or behind bubbles, and continuously seen at close range (~2.5 m) for
  ~0.6 s. Anything shorter is a glimpse that raises suspicion.

**Detective fairness by construction.** The detective AI module never receives the
ghost's position. Its inputs are the room's public spot list, its own pose and
memory (searched spots), suspicion, a seeded RNG, and *clue events* produced by a
separate perception module (sound, glimpse, munch, decoy, music, bubbles). Each
clue carries an approximate position: sound is blurred by ~1 m, a glimpse is near
exact. Only perception and search resolution see the truth. A unit test checks
that the same seed and clues with a different true spot give identical decisions.
Suspicion (0–100) rises with clues and decays without evidence. At 100 the
detective investigates the clue region next (the nearest unsearched spots to the
last clue), which is still not knowledge of the spot. Empty searched spots are
avoided unless a newer clue points there, so moving quietly into a spot already
searched is the core winning strategy.

**Abilities** (one use each, all change what the detective perceives or decides):
Sleepy *Deep Sleep*: for the current search, no incidental creaks (every hidden
ghost may creak when the detective is close) and halved suspicion gain;
suspicion −30. Hungry *Snack Distraction*: munching sound at a chosen spot; the
detective usually (not always) retargets there, less often when it was already
searched or suspicion points elsewhere. Sneaky *Silent Move*: the next relocation
makes no sound. Mischief *Decoy*: a false silhouette at a chosen spot (a glimpse
clue); inspecting it dissolves it and spends a search; a suspicious detective
sometimes sees through it. Bouncy *Super Bounce*: the next relocation ignores
reach, moves about 2× faster, about 1.6× louder. Bubbles *Bubble Screen*: a cloud
(~1.5 m, ~8 s) at the ghost that blocks line of sight; a weak clue itself.
Melody *Phantom Music*: ~10 s of music that masks movement sound (heard ×0.25)
but is itself a blurred clue near where it started; works in every room. Shadow
*Vanish*: the next relocation is invisible but makes normal sound. Movement
abilities still spend the relocation. Choosing an ability's target spot asks no
English.

**English.** "Where are you?" on the starting spot and each relocation (at most 3
per match, never for staying hidden). The sentence is generated from the actual
spot (`I'm under the table.`); "I am" is accepted; speech reuses `speechMatch`,
always has button fallback, and never costs anything strategically. While the
panel is open, the whole simulation is frozen (detective, timers, suspicion).
Support level is a setting, **English help: Beginner / Standard / Advanced**,
separate from the detective (there is one tuned detective difficulty; a
difficulty selector is out of scope). Beginner: the model is spoken, the spot is
highlighted, and the student picks the preposition. Standard: `I'm ___ the table.`
with preposition tiles, optional mic. Advanced: no frame; say it, or build it from
tiles. Standard/Advanced never show the full sentence before the first attempt.
The detective announces each target in English ("Maybe under the table!"). Only on
Beginner is that spot also highlighted, so on the higher levels understanding the
detective is the strategic edge. **(added)**

**Presentation.** Fixed elevated three-quarter camera per room, with wall fade.
The ghost has a player-only outline when hidden. The simulation is a pure,
dt-stepped, seeded module (serializable state, commands in, events out), so the
scene/UI only renders it. That also keeps a later multiplayer port possible.
Rejected: real-time chase (reflex-based, unfair for Chromebooks), an English
question on every stay (interrupts the strategy), and letting the AI peek at the
true spot "for difficulty".

**Playable-mode integration (2026-10-25).** A separate render-clock session owns
the accepted simulation and drains its events into detective speech/subtitles,
sounds and visual cues. Entering the mode cancels the story director and unmounts
its scene controllers; leaving resets the story runtime through the existing menu
path. The human figure's geometry and rig are shared with the story player, while
its detective controller only reads the simulation pose. No simulation rules or
the DetectiveView boundary change.

Controls and English questions occupy a scrollable left rail (compact on short
screens), with the fixed room camera framed into the remaining space. Hidden
ghost silhouettes and faded furniture are presentation-only. `?e2e=1` exposes
detached semantic snapshots through `__hh.hs()`, core commands through
`hsCommand`, and a separate `hsTimeScale`; these never supply truth to detective
decisions. `scripts/hideseek.mjs` produces the controller-owned visual acceptance
artifacts under `.tmp/hideseek/<size>/`.

## 2026-10-19 — Title: "in Matsubara", stages after Start

- **The title shows only the name, Start and Settings** (Settings directly
  under Start). The subtitle is "in Matsubara" (replacing "Ghost Hunt"); the
  in / on / under / by tagline is gone. Decided by the teacher.
- **Start opens a stage list** (Full Adventure, Chapter 1, Chapter 2, Practice,
  the Random toggle once unlocked, Back). One tap on a stage plays it, so there
  is no separate selected state; the last stage played gets keyboard focus.
  Before, the four choices sat under Start as radio chips and Start played the
  selected one.
- **A link that names the stage skips the list** (`?mode=story|practice|replay`,
  `?chapter=1|2`): the teacher already chose, so Start plays it. A story or
  replay link without a chapter plays the adventure, never the practice room.
  The e2e specs and dev scripts all boot with such a link; `title.spec.ts`
  covers the list itself and fails if Start skips it.

## 2026-10-19 — Storybook hotel UI design system

- Shared plum, antique gold, ivory and teal tokens now drive the title, HUD,
  answer panel, dialogue, settings and results. Book-binding `.panel` corners,
  beveled primary/secondary buttons, brass icon medallions, word tiles and pill
  switches form one consistent component language. Gold prepositions remain the
  strongest text cue; Japanese stays secondary and lavender.
- The display serif uses system fonts only, matching the hotel sign without
  webfonts, downloads or CDNs that school networks may block.
- The full-game stage is **Full Adventure** (ぜんぶ), with ghost counts and
  explicit Chapter 2 unlock instructions rather than an unexplained faded option.
- Looping decoration is limited to title ghost bobbing, Boo's speaking indicator,
  the listening mic rings and results star twinkles. Capture and answer flourishes
  run once, use transform/opacity only and never gate input. Reduced-motion
  preferences disable all animation and transitions.
- The answer panel keeps its existing height budget (no more than 10% taller at
  target viewports). `CameraRig` shifts the lens by half the panel height, capped
  at 30% of the screen: extra panel height would obscure the found ghost.
- Japanese on a gold button is dark plum, not lavender (lavender on gold was
  unreadable on Start and Play Again).
- Subtitles and the hint bar stay tap-through (no `ui` class): a tap on the floor
  under them still walks the player. Only their buttons take pointer input.
- Eight-ghost results put each medallion beside its name with the sentences
  below, so all eight, the stats and the unlock ticket fit above the buttons at
  1366x768 and 1024x600; on 844x390 the card scrolls under its sticky buttons.
- `scripts/ui.mjs` shoots every screen and state at 1366x768, 1024x600 and
  844x390 touch (`.tmp/ui/<size>/`) and writes `measurements.json` (clipped text,
  overlapping HUD boxes, page overflow, answer-panel size).
- Rejected: a webfont for the title (school networks), backdrop blur on panels
  (Chromebook GPU cost), and a 'processing' mic state (the recognizer does not
  report one, so it would misrepresent the microphone).

## 2026-10-19 — Door leaves fill their openings

- **A closed leaf now reaches the frame head with a 3 mm clearance.** Every
  hinged leaf was built 4 cm shorter than its opening (`height - 0.04`) while the
  frame head sat at the full opening top, so a see-through slot showed above
  each closed door. The entrance door was also 2.40 m in a 2.45 m wall opening.
- **The wall opening is the single source of door height** (`DOOR_H`,
  `ENTRANCE_H`, `ATTIC_DOOR_H` in `rooms.ts`, used by both the opening and the
  `DoorDef`); `doorFit()` derives head and leaf. `doors.test.ts` checks every
  hinged door matches its opening and leaves at most 5 mm, and fails on the old
  geometry. The thin dark line still visible under the head from below is the
  frame's soffit (the leaf sits ~10 cm back from the frame face), not a gap.
- The stairs gate keeps its open iron-bar construction and its old dimensions.
  Rejected: trim strips over the slot (would hide wrong geometry, not fix it).
  `scripts/doors.mjs` shoots every door from both sides plus the swing.

## 2026-10-16 — One-way exit track at the end

- **After the last ghost, the player walks out on a fixed track** (`logic/exitTrack.ts`):
  they start in the foyer just inside the open front door, facing out, and the
  only possible movement is forward along z = 0 through the middle of the
  doorway. Keys, joystick and taps all feed it: any input that is not clearly
  backwards walks forward, and one tap anywhere (furniture, floor, sky)
  walks the rest of the way. Backwards input does nothing.
- **Everything else is off while it is active** (`rt.exit.active`): tap-to-move,
  furniture taps, door and stairs taps, beacon rings, room entry. Before, the
  student could wander the house after "Go home!", and a beacon ring or a tap
  could start an automatic walk into a wall. The old 9-second scripted push
  toward the door is gone; nothing on the track can block the player.
- Reaching x −9.0 (on the porch) starts the existing results fade exactly
  once, and the player is frozen through that fade (a held key used to walk
  them on). The camera's turn from the last room is stopped when the track
  starts, so "forward" on the keys means out of the door (a sideways key could
  briefly point back into the house and do nothing). `exit.spec.ts` checks backwards does nothing, a sideways tap or
  key walks straight out, and the results come once. It fails with the track
  switched off.

## 2026-10-16 — Real windows

- **Windows are real holes in the outer walls** (`rooms.ts` window openings with
  a `bottom`, `WINDOW_GLASS` / `ROUND_GLASS`), so students see the actual 3D
  garden and falling rain through faint glass. This replaced the painted
  night-sky texture and the scrolling rain texture on the pane. The wall below
  each window is a sill-height piece that starts at the floor, so a window
  still blocks walking; `windows.test.ts` checks every window has a hole and
  still collides, and fails without the sill piece.
- **Rain falls all round the hotel**, densest just outside each window, and
  each window's room light warms the drops near it. Rain is still discarded
  inside the hotel's footprint. Bushes and trees were added on the north,
  south and east sides, so every window has something to look at.
- The round attic window keeps a square wall hole hidden behind a wooden
  surround with a circular cut-out on both faces.
- Rejected: keeping a painted pane with better rain (still looks flat), and
  render-to-texture views (one extra render pass per window is too costly for
  Chromebooks).

## 2026-10-16 — Furniture construction polish

- Furniture contact shadows use a single horizontal face at 12 mm, above the
  rugs' 6 mm surface. This keeps UNDER spaces readable on either floor without
  coincident box tops, depth flags or render-order exceptions.
- Books stand 4 mm above boards with individual depth setbacks and small lateral
  gaps; leaning boxes were intersecting both their neighbours and the boards.
  Clock hood mouldings meet in successive layers and the crown arches upward.
- Chest lids meet the body at the rim with matching footprints; bands and handles
  sit outside the panels. Existing animated hinges and hiding spots stay fixed.
  The gramophone uses a connected hollow horn above its cabinet and a separate
  platter, record and pivoted tone arm. Geometry stays merged with similar segment
  counts, following the Chromebook rendering budget.

## 2026-10-16 — Beacon proximity entry

- The gold ring is an entry trigger at its nominal 0.62 m outer radius, on
  the player's floor, for the current open beacon door only. It shares the
  tap movement guard. Fixed beacon positions are cached; each frame needs one
  squared-distance check and no allocation.
- Entry supplies a path to the existing tap follower, about 1 m across the
  threshold (snapped by navigation). Stairs reuse the ramp route to the landing,
  accounting for its 1:1 slope in automatic walking speed so a 0.1 s controller
  frame travels less than 0.4 m in 3D.
  There is no extra destination ring. Collision, floor changes and the existing
  once-only room introduction/clue detector remain responsible for arrival.
- Held keys or joystick input keep the automatic entry going unless they point
  clearly back out of the doorway (more than ~107 degrees off "into the room");
  taps replace the path normally. **2026-10-17 fix:** the first version also
  cancelled on sideways input, so a student walking along the lobby wall onto
  the ring was cancelled in the same frame, and the ring then stayed dead (see
  below). Reported as "the circle doesn't work"; reproduced on the live site.
- **A tap walk passing over the ring is not taken over.** First version: a tap
  on the bed from the lobby crossed the bedroom ring, which replaced the walk
  with "1 m into the room", so the student stopped at the door and the search
  never opened (caught by `tapmove.spec.ts`). The ring fires when the student
  walks onto it with keys or joystick, or when a tap walk ends on it.
- A ring fires once, then stays quiet while the player is still on it (no loop
  after a cancel or an unreachable target). **Stepping off it re-arms it**, so
  a cancelled entry can be tried again by walking back on. (First version: once
  spent, a ring never fired again until the next room.) Once the room is
  entered, the beacon moves on, so walking back out over the ring does nothing.

## 2026-10-16 — Global tap-to-move navigation

- **Taps supply waypoints to the existing player controller.** A cached 0.25 m
  grid is built from WORLD's floor-specific wall, furniture and door colliders,
  inflated by the player radius plus a small steering allowance. Door masks track
  the same `rt.doorsOpen.has(id)` predicate as collision. A* runs on a new tap,
  with one retry if stuck; collision-checked line-of-sight smoothing removes grid
  steps. Movement still uses the keyboard/joystick speed, acceleration, turning,
  `moveBody` and `floorState`; the ramp is the only link between floors.
  Rejected: a navmesh dependency (unnecessary size and setup for fixed rectangular
  rooms), and straight-line walking (gets stuck on furniture and walls).
- **Floor taps travel; furniture taps travel then search.** Object approaches
  must satisfy interaction distance and `nearestSearchable`. Open thresholds
  lead just through the door; locked doors use the existing locked toast/sound.
  Invalid floor points snap to reachable space in the destination room, never
  across a locked wall. The stairs tap traverses the ramp; its gate still follows
  Chapter 2 progression. A subtle cyan ring marks floor destinations in one draw
  call and fades on arrival; furniture uses its existing interaction highlight.
- **Manual input and camera gestures remain in charge.** Keys/joystick cancel
  a path. Pointer travel over 8 px, including a gesture returning to its start,
  suppresses all movement clicks. Only canvas geometry receives movement taps;
  menus, cutscenes, reveals, close-ups and frozen states cannot start a path.
  Search markers retain their existing close-up behavior. No new camera rotation,
  idle raycasts, per-frame pathfinding, assets or npm dependencies.

This file records meaningful product, UX, visual, architectural, or behavioral decisions for this project.

For each significant decision, record:

- Date
- What was decided or changed
- Why
- Previous approach, if relevant
- Rejected alternatives, if useful

Only record decisions that may be useful to understand later.

Do NOT record:
- trivial UI adjustments
- routine bug fixes
- formatting changes
- mechanical refactors with no design consequence
- every individual code modification

Git is the source of truth for detailed code-change history.

A useful rule:

> If a future developer or AI could reasonably ask, "Why is it designed this way?", record the answer here.

## 2026-10-12 — Brief accepted, with these changes

The brief ("Haunted Hotel: Ghost Hunt", in / on / under / by for Japanese grade 5–6
beginners) was accepted as the product definition. Changes made while planning:

- **The preposition must decide the search, not the noun.** The brief's example
  spots (under the bed, in the toy box, on the desk, by the window) each use a
  different object, so a student only needed to catch "bed". Every searchable
  object now has two or three spots with different prepositions (on / under / by
  the bed; in / on / by the box; ...). Rejected: one spot per object.
- **One noun, one object per room.** "Under the chair" in a room with six chairs
  has no single answer, so duplicates (dining chairs, crates) are decor and cannot
  be searched. Clue nouns come from the brief's familiar list plus katakana
  loanwords children know (sofa, piano, clock). Wardrobe, cabinet, barrel, trunk
  and cupboard stay decor. Tests assert noun uniqueness per room.
- **"Visually meaningful" is tested geometry.** Furniture kinds (`world/kinds.ts`)
  carry the surface, clearance, cavity and side gap each preposition needs; both
  the 3D models and the hiding spots are built from those numbers, and
  `spots.test.ts` checks ON sits on the surface, UNDER fits below the clearance,
  IN is inside the cavity (peeking out when revealed), BY is beside and the
  object is the nearest thing. The test was shown to fail on broken geometry.
- **The clue text hides while answering.** Otherwise the answer is just reading
  the clue aloud. The student sees the ghost in place and the frame
  "It's ____ the bed." and has to produce the word.
- **Search close-up with identical "?" markers.** Approach an object, press E (or
  tap it): the camera frames it and every spot gets the same marker, so only the
  marker's position carries the meaning. Rejected: per-spot proximity in the world
  (on/under the same bed overlap) and labelled markers ("under") that would turn
  listening into text matching.
- **Empty searches teach.** A small gag item appears and the caption names the
  chosen place: "No ghost under the bed." (preposition highlighted).
- **Relocation hides the destination.** The ghost pops out where it was, laughs,
  loops round the room and vanishes; Boo then says the new clue. Watching it fly
  to the new spot would make the clue unnecessary.
- **Multi-round ghosts escape after correct answers until all four prepositions
  are used** (the brief's Mischief, and the Phase 1 practice ghost). Relocation
  never moves such a ghost to an already-answered preposition; if no valid spot
  exists it stays put (found by the random-player simulation test).
- **Search help ladder per clue** (no dead ends): 2 empty searches → Boo repeats
  the clue; 3 → a picture hint of the preposition (box-and-ghost icon, not a
  translation); 5 → the right object glows; 7 → the right marker glows.
  Relocations per round are capped so a struggling student is not chased forever.
- **Camera: elevated diorama view with cutaway walls.** A whole wall line (door
  included) fades when the camera is on its far side from the player. Rejected: a
  low over-the-shoulder camera, which fights walls indoors and causes dizziness.
  Mouse/touch drag turns the camera; no auto-rotation or bobbing.
- **Close-ups keep the view clear:** the player steps to the object's front corner
  (away from any BY spot), fades out if still in the camera line, and Boo leaves
  close-ups. UNDER reveals use a near-floor camera so the ghost is visible below
  the rail; UNDER ghosts sit at the front edge of the space underneath.

## 2026-10-12 — Speech follows the rules proven in the other ESL games

- One press of Space / the mic = one bounded session (8 s cap). Interim results
  are accepted the moment they contain the right preposition; wrong is decided
  only when the attempt ends (esl-time).
- Only the top hypothesis judges; alternatives rescue only a result with no
  preposition at all (esl-time). Judged on the preposition alone, so "under",
  "under bed" and "It's under the bed." all pass; by/bye/buy and ander/anda are
  accepted variants. Saying three or more different prepositions does not count.
- Only permission/hardware errors (not-allowed, service-not-allowed,
  audio-capture) switch to the word buttons at once; silence and a single network
  error are just a miss (esl-counting). Ladder: miss 1 "Try again", miss 2 Boo
  models the sentence, miss 3 the word buttons become tappable.
- The four words are always visible under the sentence; they are inert while
  speech is the mode (a child cannot say a word they have not seen) and tappable
  in mic-free mode or after the rescue. Mic-free is a Settings choice for the
  teacher, not a per-question button (in esl-verbs most students ticked it).
- The microphone is requested once on Start, with an 8 s timeout. Music and rain
  go silent while the mic is open and duck under Boo's voice.
- Instructions/UI chrome have optional Japanese (hiragana-forward); target English
  (clues, the question, answers) is never translated.

## 2026-10-12 — Everything procedural, nothing downloaded

All sound (rain, thunder, a quiet music-box waltz, giggles, captures), all
textures (wallpaper, floors, faces, the stormy window) and all models are generated
at runtime. No asset files, webfonts or CDNs: the game must start on a school
network that blocks or slows them. Fixed light set (hemisphere, moon, one warm
"room light" that moves to the player's room, the lantern) because changing light
counts recompiles shaders on Chromebooks.

## 2026-10-15 — Intro slam reaction; no coplanar tops

- **The front door slams only once the player has arrived inside.** The intro
  waits for the scripted walk to finish (not a fixed 2.3 s). Previously, on a
  slow device the walk was cut short and the player was teleported in, then
  snapped 180° (a `stepTo` on the spot sets the yaw instantly). If the walk
  still has not finished after 15 s and the player is in the doorway, they are
  moved in behind a short fade, never in view.
- **A startled hop and turn** (`logic/startle.ts`, played by `Player`): a 15 cm
  arc of 0.34 s, arms flung out and a lean back, a soft landing squash, and a
  0.55 s eased turn that starts mid-hop. A near half-turn goes round the side
  that faces the camera, so the face shows. The animation is driven by game
  time (`rt.time`), so it plays the same at any frame rate, with fewer frames on
  slow machines. Then about 0.9 s looking at the door before Boo appears. Any
  scene cut (`placePlayer`, so Skip too) clears it. Rejected: a bigger cartoon
  jump (too much for the tone), and turning after landing (two reactions, not
  one).
- **No two surfaces share a plane where both can be seen.** Lobby/landing plant:
  the soil disc's top was flush with the rim's closed top. Now the rim is 4 mm
  lower, so the soil sits 6 mm proud. Sink: the water disc's top was flush with
  the basin's closed top. Now the water dips into the basin and stands 4 mm
  proud, and the side aprons stop at the front one. The fix is the geometry,
  not `polygonOffset` or depth tricks. Offsets of 4–6 mm hold even on a 16-bit
  depth buffer at room distance.

## 2026-10-14 — Chapter 2: upstairs, eight ghosts

- **Two stacked floors with walkable ramp stairs** (lobby → landing, the floor
  flips halfway up). Only the floor you are on is drawn, plus the stairs, the
  lobby seen through the stairwell and one cheap `GroundShell` for the outer
  walls, so upstairs stays in the same ~100–200 draw-call budget. Rejected: a
  separate scene or level load (breaks the walk-in story), drawing both floors
  (doubles the draw calls on Chromebooks).
- **An iron gate closes the stairs until the 4th ghost** in the full adventure;
  the Chapter 2 cutscene (skippable) opens it. The HUD and lobby board show 4
  ghosts and then 8 (two rows), so Chapter 1 never feels "half done".
- **Four upstairs rooms with familiar clue nouns** (toy box, table, bathtub,
  sink, basket, piano, drum, sofa, clock, window...), following the same one
  noun per room rule. Room tricks are atmosphere only: Bouncy's toys move,
  Melody's instruments play, Shadow's attic blacks out and rattles while Shadow
  escapes after each of its first three answers. The fourth answer is the capture,
  with no blackout, so the finale is never hidden in the dark.
- **The bathroom steam silhouette never marks a spot.** It drifts on its own
  path; a fan switch clears the steam. A silhouette pointing at the ghost would
  replace listening.
- **Shadow is the finale:** four rounds in the attic, all four prepositions, like
  Mischief. After the 8th ghost the lantern blazes and the existing sunrise
  ending plays.
- **Chapter 1 on its own keeps its four-ghost ending.** Chapter 2 unlocks after
  Chapter 1 is finished (stored on the device). Title chips: All 8 / Chapter 1 /
  Chapter 2 / Practice, plus "Random hiding places" once replay is unlocked.
  `?chapter=1|2` for teachers who split it over two lessons. Rejected: forcing
  the full 20-minute run (too long for one lesson).

## 2026-10-13 — Phase 3: polish for classrooms and phones

- **Lens shift while answering.** The answer panel covers up to ~45% of a
  landscape phone; the camera's view is shifted up by half the panel height (no
  perspective change), so the found ghost stays visible above it. Rejected:
  shrinking the panel (the four words must stay big enough to tap).
- **Short screens** (≤ 520 px high) get compact title and results cards, and
  the results buttons are sticky at the bottom of the card.
- **Adaptive pixel ratio:** starts at up to 1.5×; if frames stay under ~28 fps
  for 4 s it drops to 1× once and never flips back. Renderer load is ~100–200
  draw calls and ~25k triangles. Rejected: a graphics setting (teachers should
  not need to tune it).
- **Cobwebs** in upper room corners (thin line webs, fade with their walls) —
  the last atmosphere item from the brief.
- **Replay** is Play Again after the story and a title button once unlocked;
  `?mode=replay` jumps to it.

## 2026-10-13 — Phase 2: the hotel and the story

- **A lobby hub with four rooms, opened one at a time** (bedroom → dining →
  storage → library). The current room's door swings open with a creak, a
  golden arrow and floor ring mark it, other doors show a padlock (bumping one
  says "まだ あかないよ"). The clue starts when the student walks in, so a clue
  can only ever mean the room they are standing in. Cleared rooms stay open and
  their objects stay searchable for fun (a search there never counts as a miss).
  Rejected: all rooms open at once (clues would need room names; "the window"
  exists in three rooms).
- **Storage boxes carry colours** (red / blue / yellow box). It is Sneaky's
  "careful listening" twist with words grade 3 already taught, and the only way
  to have several boxes and still one referent per clue.
- **Personalities are behaviour, not harder English:** Sleepy never moves and
  shows the picture hint from the start (tutorial); Hungry slips away after 2
  empty searches; Sneaky after 3 and makes other objects rattle (never its own
  hiding place); Mischief after 2, and needs four answers with four different
  prepositions. Each announces itself on entry (snore, "Yum yum!", rattle,
  "Catch me!") and makes the same harmless noise now and then.
- **The story's starting spots are fixed** (under / on / in / by, then
  Mischief's scripted rounds), so a class shares one story; Replay randomises.
- **Intro:** walk in from the rain, the door slams, lights flicker, Boo appears
  and says the brief's three lines (each waits for ▶ / Space or the voice plus a
  moment; Skip is always there). **Ending:** fade to the lobby, "Great job! / You
  found four ghosts!", the front door unlocks, the sun comes up (warm light,
  rain stops, birds), the student walks out (auto-walk after 9 s) → results.
- **Replay** unlocks after the story (stored on the device) and is what Play
  Again starts: random predefined spots, three different starting prepositions
  for the first three ghosts, Mischief's four in random order. Plan tests run a
  random student through 200 stories and 200 replays without a dead end.
- **The camera turns once, gently, when a ghost's room starts,** so the room is
  in front of the student (library and storage are entered heading "down").
  Keys held through the turn keep walking the way they were going (input basis
  is locked until released); dragging cancels the turn. Rejected: continuous
  auto-follow rotation (dizzying), never turning (south rooms were seen
  backwards from the doorway).
- **Things hung on a wall disappear with it** in the cutaway view (paintings,
  the ghost board, windows); each knows its wall line.
- **Hats are pressed flat in tight "under" spots** and the geometry test
  includes the flattened hat height, so nothing pokes through a bed or desk.
- **Students can search while Boo is still reading the clue.** Entering a room
  no longer locks the controls (E was silently ignored for the first seconds).
  **Superseded 2026-11-24:** the controls are held, visibly, until the clue is spoken.
- **Hints vs. toasts.** The standing hint (go to the open door, walk out) and
  short messages (locked, microphone blocked) are separate, so a short message
  never erases the standing hint.

## 2026-10-12 — Phase 1 practice ghost

Phase 1 is one ghost in the bedroom that must be answered four times (it escapes
after each correct answer to a preposition not yet used), so one round practises
in / on / under / by, then it is captured. It also slips away after two empty
searches on a clue (once per round). Kept as `?mode=practice`.

## 2026-10-16 — Outdoor rainfall

- **Outdoor rain uses two batched shader systems:** 2,100 instanced streaks in
  one draw call and 160 porch/path splash rings in one more. Static seeds and
  `rt.time` drive wrapped falling motion and slow wind gusts without per-drop
  CPU updates, keeping the effect cheap on school Chromebooks. Sparse brighter
  near streaks layer over dimmer distant rain; lamp proximity adds warm light.
  The west volume is clipped outside the hotel footprint, remains visible on
  both floors, and fades with sunrise before becoming invisible at full daylight.
  Rejected: per-drop React components (CPU and draw-call overhead), and a
  full-screen post effect (rain would overlay indoor rooms and lack world depth).
- **Rain must never read as indoors.** The cutaway hotel draws only the floor
  you are on, so from inside (or with the follow camera swung out over the
  wall while the player is inside) rain above the drawn walls' top is
  discarded. Rain still shows through the open door and over the porch.
- **Each drop's start height is independent of its speed.** Both came from one
  seed, which made the rain fall in horizontal sheets early in a session (the
  intro). The wind drift is centred on the fall, and the near layer falls from
  4.5 m, so the dense rain stays over the porch and path where cameras look.
- **Far streaks stay about a pixel wide and dim to match.** Without
  antialiasing (SwiftShader, some Chromebooks) sub-pixel streaks flickered at
  full strength and piled into a bright band at the horizon.

## 2026-10-16 — The intro reaction is now visible (and bigger)

- **Why the startle "did nothing": the player was invisible during it.** The
  player fades out when standing between a scripted camera and its target, and
  the old entrance shot looked through the player at the door, so the hop and
  turn played at opacity ~0. A shot can now set `keepPlayer`. The entrance shot
  is a held three-quarter view (door on the left, player clear of it on the
  right) with `keepPlayer`, and so is Boo's reveal shot. On slow devices the
  camera ease into Boo's shot used to fade the player out as well. The intro
  e2e test now checks the player's opacity through the reaction, and fails on
  the old shot.
- **A readable cartoon reaction**, reversing the 2026-10-15 "small hop" choice,
  which proved too subtle at cutscene distance: a flinch crouch, a 0.3 m hop
  (about a quarter of the player's height) of 0.5 s with squash and stretch,
  arms thrown up, a recoil lean, a 0.75 s turn mostly done in the air, then
  1.2 s staring at the shut door before Boo. The lantern now hangs upright from
  the hand however the arm moves; with the arm up, its dark base showed as a
  black disc. Rejected: a camera cut at the slam (the reaction would play during
  a camera move).

## 2026-11-28 — Escape B2 interface placement

- The section plaque, tutorial and subtitles are tap-through. Tutorials fade after five
  presentation seconds; refusal toasts last four seconds. The contextual action stays at
  the bottom right, with held Sprint above it on touch screens.
- English uses a narrow left-edge book panel (36vw maximum desktop, 41vw in short
  landscape), leaving the room centre visible. All help levels keep bare preposition
  answers available; Standard adds the sentence frame and Beginner speaks the model.
  Japanese after a miss translates the noun only and respects Settings.
- Escape adds a fourth card beside Normal Story, Hard Story and Hide & Seek. The four
  cards use one row on wide/short landscape displays and two columns on smaller tall
  displays. Escape uses Sneaky's portrait, matching the finished scene.
- Sound presentation subscribes to session events only while Escape is mounted, reuses
  the existing procedural effects, and lowers detective speech pitch. Scene footsteps
  and the simulation remain unchanged. Browser/visual acceptance is still pending.

## 2026-11-28 — Machine-wide browser testing workflow

- Adopted the accepted testing kit unchanged in `tests/support/`, following the
  Magic Stationery reference. All browser npm scripts acquire the machine-wide lock
  before building, verify local server identity, log the WebGL renderer and append
  `.tmp/test-runs.jsonl`. This avoids competing runs and wrong-server results.
- Preview moved from 4173 (English Adventure's port) to **4175**, or **4275** in
  a git worktree; `PREVIEW_PORT` overrides it. `BASE_URL` supports an explicit external
  server, for which the kit skips local build identity comparison.
- Hardware Chromium (`channel: "chromium"`) is the default. SwiftShader is enabled
  only with `CB_SWIFTSHADER=1` (including `e2e:compat`), for compatibility or an
  unavailable GPU. Rejected alternative: SwiftShader as a Chromebook proxy. Its
  software frame rate is not representative of a real school Chromebook; desktop
  FPS is a GTX 1080 benchmark, and Chromebook performance remains unmeasured here.
- Tier projects explicitly select `tests/e2e`, `tests/visual`, `tests/perf` and
  `tests/soak`. All 15 existing specs remain functional: even screenshot cases
  assert layout, state or gameplay. No screenshot-only or FPS-only spec was found;
  no specs or imports moved. Triangle/draw-call checks remain functional.
- Preserved the 1366 x 768 / scale 1 viewport, 180 s default timeout, existing
  per-test long timeouts (including 420–600 s playthroughs), CI retry, failure
  traces/screenshots and server timeout. Historical slow SwiftShader runs do not
  justify retuning those timeouts during an infrastructure migration.
- Added tier scripts and `test:kit`; repaired `shots` to alias `e2e:visual` instead
  of a missing config. Typecheck initially rejected the kit's explicit `.ts`
  imports (TS5097), so both existing no-emit tsc commands now use
  `--allowImportingTsExtensions`; the kit and compiler config remain unchanged.
- Added `AGENTS.md` with the test map and shared/core triggers for all Tier 1.
  Default one worker; `PW_WORKERS=2` is not eligible without a qualifying recorded
  benchmark. No worker or GPU-vs-SwiftShader benchmark was run for this migration.
- Validation: `npm run typecheck` passes after the import-extension flag;
  `npm run test:kit` passes 7/7. No browser suite run; controller owns functional
  acceptance and renderer verification. Functional run 2026-11-28 on the GTX 1080: 96/103 in 20.8 min (1 worker, avg machine CPU 35%). Of the 7 failures, 4 were already failing before (see Known Issues) and 3 fail only on the GPU (see Known Issues).
  No production code or gameplay state machine changed. The kit exposes its
  semantic state through the read-only `holder` record and `tickets/*.json` queue;
  its self-tests establish preconditions before asserting outcomes.

## 2026-11-29 — Player height follows the stairs ramp exactly

- **What:** on the stairs, `rt.player.y` is set to the ramp height directly
  (`src/scene/Player.tsx`); off the stairs it still eases to the floor height (snapping
  after teleports).
- **Why:** the old `dt * 18` follow lagged behind the ramp at high frame rates, then caught
  up in one step after a slow frame (a 0.44 m hop, reproduced from the movement code). Any
  fast device with an occasional hitch, like a Chromebook, could show it.
- **Rejected:** raising the test's 0.4 m continuity limit (hides the bug); bounded simulation
  substeps (larger change for the same result). The ramp is entered only at its ends (the
  banisters close its sides), so following it directly causes no jump.

## 2026-11-29 — A stairs tap going down stops past the stairs beacon

- **What:** tapping the stairs from upstairs now walks to just past the stairs beacon's ring
  (`STAIRS.beacon.x - BEACON_RADIUS - 0.25`, about x 2.0) instead of x 2.9, the ring's centre
  (`director.tapStairs`).
- **Why:** while the next room is upstairs, stopping on the ring counts as choosing it, so a
  student who tapped the stairs to go down was walked straight back up. Decided by the user.
  Walking onto the ring on purpose still carries them up.
- **Rejected:** keeping the old stop and changing the test to expect the trip back up.

## 2026-11-29 — Full functional suite only on request

- **What:** while working, run only the affected specs (AGENTS.md test map); the full Tier 1
  suite runs only when the user asks. For shared/core changes the agent recommends a full run
  once instead of starting one.
- **Why:** user choice; a full run takes ~20 minutes and blocks the machine-wide test lock.
- **Rejected:** always running all of Tier 1 for shared/core changes (the previous rule).
