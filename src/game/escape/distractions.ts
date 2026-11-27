import { distance } from "./geometry";
import { findPath } from "./nav";
import { leaveHide } from "./hiding";
import type { CommandResult, RunState, Stimulus } from "./types";

export function activate(run: RunState, id: string): CommandResult {
  if (run.status !== "playing" || run.english) return { ok: false, reason: "unavailable" };
  const def = run.section.distractions.find(d => d.id === id);
  if (!def) return { ok: false, reason: "unknown distraction" };
  const state = run.distractions[id];
  if (state.cooldown > 0 || state.remaining > 0) return { ok: false, reason: "cooldown" };
  if (state.usesLeft === 0) return { ok: false, reason: "no uses left" };
  const object = run.section.obstacles.find(o => o.id === def.objectId)!;
  if (distance(run.ghost, object) > def.activationRange) {
    const occupied = run.section.hides.find(h => h.id === run.ghost.hidden);
    const path = findPath(run.section, occupied?.approach ?? run.ghost, def.stand);
    if (!path) return { ok: false, reason: "unreachable distraction" };
    leaveHide(run);
    run.ghost.pendingHide = null; run.ghost.pendingActivation = id;
    run.ghost.input = { x: 0, z: 0 }; run.ghost.path = path;
    return { ok: true };
  }
  if (run.ghost.pendingActivation === id) {
    run.ghost.path = []; run.ghost.input = { x: 0, z: 0 }; run.ghost.moving = false;
  }
  run.ghost.pendingActivation = null;
  state.cooldown = def.cooldown; state.remaining = def.duration; state.serial++;
  state.recipients = run.detectives.filter(d => d.mode !== "pursue" && distance(d, object) <= def.soundRadius).map(d => d.id);
  if (state.usesLeft !== null) state.usesLeft--;
  run.stats.hauntsUsed++;
  run.events.push({ type: "distractionStart", distractionId: id });
  return { ok: true };
}

export function stepDistractions(run: RunState, dt: number): void {
  for (const def of run.section.distractions) {
    const state = run.distractions[def.id];
    state.cooldown = Math.max(0, state.cooldown - dt);
    const wasActive = state.remaining > 0;
    state.remaining = Math.max(0, state.remaining - dt);
    if (wasActive && !state.remaining) run.events.push({ type: "distractionEnd", distractionId: def.id });
  }
  const pending = run.ghost.pendingActivation;
  if (pending) {
    const def = run.section.distractions.find(d => d.id === pending)!;
    const object = run.section.obstacles.find(o => o.id === def.objectId)!;
    if (distance(run.ghost, object) <= def.activationRange) activate(run, pending);
  }
}

/** Radius and detective state are public; no ghost truth enters the AI. */
export function distractionStimuli(run: RunState, detectiveId: string): Stimulus[] {
  const detective = run.detectives.find(d => d.id === detectiveId)!;
  return run.section.distractions.flatMap(def => {
    const state = run.distractions[def.id];
    if (!state.recipients.includes(detectiveId)) return [];
    state.recipients = state.recipients.filter(id => id !== detectiveId);
    if (detective.mode === "pursue") return [];
    return [{ kind: "distraction" as const, id: def.id, x: def.stand.x, z: def.stand.z, priority: def.priority,
      token: `${def.id}:${state.serial}` }];
  });
}
