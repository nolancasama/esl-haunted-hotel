import { createDetective, stepDetective } from "./detective";
import { activate, distractionStimuli, stepDistractions } from "./distractions";
import { distance, moveWithSlide } from "./geometry";
import { leaveHide, openPendingHide, resolveHideChecks } from "./hiding";
import { findPath } from "./nav";
import { perceive } from "./perception";
import { LIBRARY_SECTIONS } from "./sections/library";
import type { CommandResult, EscapeEvent, Point, RunConfig, RunState } from "./types";

export const TICK = 0.05;
export const GHOST_RADIUS = 0.3;
export const WALK_SPEED = 2.6;
export const SPRINT_SPEED = 4.2;
const ok: CommandResult = { ok: true };
const finitePoint = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.z);

export function createRun(config: RunConfig): RunState {
  const section = LIBRARY_SECTIONS.find(s => s.index === config.sectionIndex);
  if (!section) throw new RangeError("Unknown Escape section");
  const run: RunState = {
    config: { ...config }, section: structuredClone(section), sectionIndex: config.sectionIndex,
    status: "playing", time: 0, remainder: 0, rng: config.seed >>> 0,
    ghost: { x: 0, z: 0, y: 0, hidden: null, input: { x: 0, z: 0 }, sprint: false,
      path: [], moving: false, pendingHide: null, pendingActivation: null },
    detectives: [], english: null, distractions: {}, noiseTimer: 0, concealDrainRemaining: 0,
    stats: { hidesUsed: 0, hauntsUsed: 0, timesCaught: 0, questions: 0, acceptedAnswers: 0,
      firstTryAnswers: 0, wrongAnswers: 0, firstTryAccuracy: 0 }, events: [], tutorialsShown: []
  };
  resetCheckpoint(run);
  return run;
}

function resetCheckpoint(run: RunState): void {
  const { entrance } = run.section;
  const offset = { left: { x: 0.6, z: 0 }, right: { x: -0.6, z: 0 },
    top: { x: 0, z: 0.6 }, bottom: { x: 0, z: -0.6 } }[entrance.side];
  run.ghost = { x: entrance.x + offset.x, z: entrance.z + offset.z, y: 0, hidden: null,
    input: { x: 0, z: 0 }, sprint: false, path: [], moving: false, pendingHide: null, pendingActivation: null };
  run.detectives = run.section.patrols.map((p, i) => createDetective(run.section, p, (run.config.seed + i * 7919) >>> 0));
  run.distractions = Object.fromEntries(run.section.distractions.map(d => [d.id,
    { cooldown: 0, remaining: 0, usesLeft: d.uses, serial: 0, recipients: [] }]));
  run.rng = run.config.seed >>> 0;
  run.time = 0; run.remainder = 0; run.noiseTimer = 0; run.concealDrainRemaining = 0;
  run.english = null; run.status = "playing";
}

export function restartSection(run: RunState): CommandResult {
  if (run.english) return { ok: false, reason: "English panel open" };
  resetCheckpoint(run);
  return ok;
}

export function nextSection(run: RunState): CommandResult {
  if (run.status !== "sectionComplete") return { ok: false, reason: "section not complete" };
  const section = LIBRARY_SECTIONS.find(s => s.index === run.sectionIndex + 1);
  if (!section) return { ok: false, reason: "area already complete" };
  run.sectionIndex = section.index; run.config.sectionIndex = section.index;
  run.section = structuredClone(section); resetCheckpoint(run);
  return ok;
}

export function setMoveInput(run: RunState, input: Point, sprint = false): CommandResult {
  if (run.status !== "playing" || run.english) return { ok: false, reason: "unavailable" };
  if (!finitePoint(input)) return { ok: false, reason: "invalid input" };
  if (input.x || input.z) leaveHide(run);
  const length = Math.max(1, Math.hypot(input.x, input.z));
  run.ghost.input = { x: input.x / length, z: input.z / length }; run.ghost.sprint = sprint;
  run.ghost.path = []; run.ghost.pendingHide = null; run.ghost.pendingActivation = null;
  return ok;
}

export function moveTo(run: RunState, destination: Point, sprint = false): CommandResult {
  if (run.status !== "playing" || run.english) return { ok: false, reason: "unavailable" };
  if (!finitePoint(destination)) return { ok: false, reason: "invalid destination" };
  const hide = run.section.hides.find(h => h.id === run.ghost.hidden);
  const path = findPath(run.section, hide?.approach ?? run.ghost, destination, GHOST_RADIUS);
  if (!path) return { ok: false, reason: "unreachable destination" };
  leaveHide(run);
  run.ghost.input = { x: 0, z: 0 }; run.ghost.path = path; run.ghost.sprint = sprint;
  run.ghost.pendingHide = null; run.ghost.pendingActivation = null;
  return ok;
}

export function stop(run: RunState): CommandResult {
  if (run.english) return { ok: false, reason: "English panel open" };
  run.ghost.input = { x: 0, z: 0 }; run.ghost.path = []; run.ghost.moving = false;
  run.ghost.pendingHide = null; run.ghost.pendingActivation = null;
  return ok;
}

function moveGhost(run: RunState): void {
  const g = run.ghost;
  g.moving = false;
  if (g.hidden) return;
  const before = { x: g.x, z: g.z };
  let budget = (g.sprint ? SPRINT_SPEED : WALK_SPEED) * TICK;
  if (g.path.length) {
    while (budget > 1e-9 && g.path.length) {
      const target = g.path[0]; const length = distance(g, target);
      if (length < 1e-6) { g.path.shift(); continue; }
      const amount = Math.min(length, budget);
      const p = moveWithSlide(run.section, g, { x: (target.x - g.x) / length * amount,
        z: (target.z - g.z) / length * amount }, GHOST_RADIUS);
      g.x = p.x; g.z = p.z; budget -= amount;
      if (distance(g, target) < 1e-5) g.path.shift(); else break;
    }
  } else if (g.input.x || g.input.z) {
    const p = moveWithSlide(run.section, g, { x: g.input.x * budget, z: g.input.z * budget }, GHOST_RADIUS);
    g.x = p.x; g.z = p.z;
  }
  g.moving = distance(g, before) > 1e-6;
}

function atExit(run: RunState): boolean {
  const { exit } = run.section;
  const horizontal = exit.side === "top" || exit.side === "bottom";
  return Math.abs((horizontal ? run.ghost.x - exit.x : run.ghost.z - exit.z)) <= exit.width / 2 &&
    Math.abs((horizontal ? run.ghost.z - exit.z : run.ghost.x - exit.x)) <= 0.45;
}

function tutorials(run: RunState): void {
  const previouslyShown = run.tutorialsShown.length;
  for (const tutorial of run.section.tutorials) {
    if (run.tutorialsShown.includes(tutorial.id)) continue;
    if (tutorial.afterHide && (!run.stats.hidesUsed || run.ghost.hidden)) continue;
    if (tutorial.after) {
      const prerequisite = run.tutorialsShown.indexOf(tutorial.after);
      if (prerequisite < 0 || prerequisite >= previouslyShown) continue;
    }
    const active = tutorial.trigger === "move" ? run.ghost.moving : tutorial.trigger === "vision" ? run.time >= 1 :
      tutorial.trigger === "hide" ? run.section.hides.some(h => distance(run.ghost, h.approach) <= 1.4) :
      tutorial.trigger === "distraction" ? run.section.distractions.some(d => distance(run.ghost, d.stand) <= d.activationRange) :
      distance(run.ghost, run.section.exit) <= 4;
    if (!active) continue;
    run.tutorialsShown.push(tutorial.id); run.events.push({ type: "tutorial", id: tutorial.id, line: tutorial.line });
  }
}

function tick(run: RunState): void {
  run.time += TICK;
  moveGhost(run);
  // Reaching a door wins even if pursuit would otherwise capture on this tick.
  if (atExit(run)) {
    run.events.push({ type: "sectionComplete", sectionIndex: run.sectionIndex });
    if (run.sectionIndex === LIBRARY_SECTIONS.length) {
      run.status = "areaComplete"; run.events.push({ type: "areaComplete", stats: { ...run.stats } });
    } else run.status = "sectionComplete";
    return;
  }
  stepDistractions(run, TICK);
  const perception = perceive(run, TICK);
  if (perception.capturedBy) {
    run.status = "captured"; run.stats.timesCaught++;
    run.events.push({ type: "captured", detectiveId: perception.capturedBy, sectionIndex: run.sectionIndex },
      { type: "line", line: "Gotcha!", subtitle: "Gotcha!", detectiveId: perception.capturedBy });
    return;
  }
  const before = run.detectives.map(d => ({ x: d.x, z: d.z }));
  for (let i = 0; i < run.detectives.length; i++) {
    const d = run.detectives[i];
    run.events.push(...stepDetective({ section: run.section, self: d, time: run.time,
      stimuli: [...(perception.stimuli[d.id] ?? []), ...distractionStimuli(run, d.id)] }, TICK));
    // A step that closes on another detective inside 0.8 m is undone (the later one waits).
    // After 1 s of waiting the step is allowed, so a head-on meeting can never freeze a patrol.
    const closing = run.detectives.some((other, j) => j !== i && distance(d, other) < 0.8 - 1e-8 &&
      distance(d, other) < distance(before[i], other) - 1e-8);
    if (closing && (d.blocked ?? 0) < 1) {
      d.x = before[i].x; d.z = before[i].z; d.blocked = (d.blocked ?? 0) + TICK;
    } else if (!closing) d.blocked = 0;
    if (run.concealDrainRemaining > 0) {
      d.meter = Math.max(0, d.meter - 2 * TICK);
      run.events.push({ type: "detectionChanged", detectiveId: d.id, meter: d.meter });
    }
  }
  run.concealDrainRemaining = Math.max(0, run.concealDrainRemaining - TICK);
  resolveHideChecks(run);
  tutorials(run);
  openPendingHide(run);
}

/** Advance fixed ticks. Pending events persist until takeEvents, including command events. */
export function step(run: RunState, dtSeconds: number): EscapeEvent[] {
  if (run.english || run.status !== "playing" || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return [];
  const first = run.events.length;
  run.remainder += dtSeconds;
  while (run.remainder >= TICK - 1e-9 && !run.english && run.status === "playing") {
    run.remainder = Math.max(0, run.remainder - TICK); tick(run);
  }
  if (run.remainder < 1e-9) run.remainder = 0;
  return run.events.slice(first);
}

export function takeEvents(run: RunState): EscapeEvent[] {
  const events = run.events; run.events = []; return events;
}

export { activate };
export { requestHide, answerEnglish, cancelHide, leaveHide } from "./hiding";
