import { resetDetectiveTurn } from "./detective";
import { accept, prompt } from "./english";
import { distance } from "./geometry";
import { findPath } from "./nav";
import type { CommandResult, Hide, RunState } from "./types";

/** Visibility multiplier before cone/LOS tests. No position observation here. */
export function concealment(hide: Hide | undefined, observerDistance: number): number {
  if (!hide) return 1;
  if (hide.prep === "in" || hide.prep === "under" || (hide.prep === "on" && hide.y > 1.4)) return 0;
  if (hide.prep === "by") return observerDistance > 2 ? 0 : 0.5;
  return 1;
}

export function openPendingHide(run: RunState): void {
  const hide = run.section.hides.find(h => h.id === run.ghost.pendingHide);
  if (!hide || distance(run.ghost, hide.approach) > 1.4) return;
  run.ghost.pendingHide = null;
  if (run.detectives.some(d => d.mode === "pursue")) return;
  run.ghost.input = { x: 0, z: 0 };
  run.ghost.path = [];
  run.ghost.moving = false;
  run.english = { hideId: hide.id, attempts: 0, showJapaneseNoun: false };
  run.events.push({ type: "hideOpened", hideId: hide.id }, { type: "line", line: prompt, subtitle: prompt });
}

export function requestHide(run: RunState, hideId: string): CommandResult {
  if (run.status !== "playing" || run.english) return { ok: false, reason: "unavailable" };
  if (run.detectives.some(d => d.mode === "pursue")) return { ok: false, reason: "Run first! Get out of sight!" };
  const hide = run.section.hides.find(h => h.id === hideId);
  if (!hide) return { ok: false, reason: "unknown hide" };
  const occupied = run.section.hides.find(h => h.id === run.ghost.hidden);
  const start = occupied?.approach ?? run.ghost;
  const path = distance(start, hide.approach) <= 1.4 ? [] : findPath(run.section, start, hide.approach);
  if (!path) return { ok: false, reason: "unreachable hide" };
  leaveHide(run);
  run.ghost.pendingActivation = null;
  run.ghost.pendingHide = hideId;
  run.ghost.input = { x: 0, z: 0 };
  run.ghost.path = path;
  openPendingHide(run);
  return { ok: true };
}

export function answerEnglish(run: RunState, alternatives: readonly string[]): CommandResult {
  if (!run.english) return { ok: false, reason: "no English panel" };
  const panel = run.english;
  const hide = run.section.hides.find(h => h.id === panel.hideId)!;
  const correct = accept(alternatives, hide);
  panel.attempts++;
  if (!correct) { panel.showJapaneseNoun = true; run.stats.wrongAnswers++; }
  run.events.push({ type: "answerJudged", hideId: hide.id, correct, showJapaneseNoun: panel.showJapaneseNoun });
  if (!correct) return { ok: false, reason: "try again" };
  run.stats.questions++;
  run.stats.acceptedAnswers++;
  if (panel.attempts === 1) run.stats.firstTryAnswers++;
  run.stats.firstTryAccuracy = run.stats.firstTryAnswers / run.stats.acceptedAnswers;
  run.stats.hidesUsed++;
  run.english = null;
  run.ghost.hidden = hide.id;
  run.ghost.x = hide.x; run.ghost.z = hide.z; run.ghost.y = hide.y;
  run.ghost.path = []; run.ghost.input = { x: 0, z: 0 }; run.ghost.moving = false;
  run.concealDrainRemaining = 0.5;
  for (const d of run.detectives) {
    if (d.meter < run.section.detection.suspiciousThreshold) continue;
    d.checkingHide = hide.id; d.target = { ...hide.approach };
    d.path = []; d.mode = "investigate"; d.elapsed = 0;
    d.distractionId = null; d.distractionPriority = -1;
    resetDetectiveTurn(d);
    run.events.push({ type: "detectiveMode", detectiveId: d.id, mode: d.mode });
  }
  run.events.push({ type: "hidden", hideId: hide.id });
  return { ok: true };
}

export function cancelHide(run: RunState): CommandResult {
  run.english = null;
  run.ghost.pendingHide = null;
  run.ghost.path = [];
  return { ok: true };
}

export function leaveHide(run: RunState): CommandResult {
  if (run.english) return { ok: false, reason: "English panel open" };
  const hide = run.section.hides.find(h => h.id === run.ghost.hidden);
  if (hide) {
    run.ghost.x = hide.approach.x; run.ghost.z = hide.approach.z; run.ghost.y = 0;
    run.ghost.hidden = null; run.concealDrainRemaining = 0;
    run.events.push({ type: "unhidden", hideId: hide.id });
  }
  return { ok: true };
}

/** Checks resolve only at the public approach point; flush never captures. */
export function resolveHideChecks(run: RunState): void {
  for (const d of run.detectives) {
    const hide = run.section.hides.find(h => h.id === d.checkingHide);
    if (!hide || distance(d, hide.approach) > 0.45) continue;
    d.checkingHide = null;
    if (run.ghost.hidden !== hide.id) continue;
    leaveHide(run);
    d.stunned = 1.5; d.resumePursue = true; d.mode = "suspicious"; d.elapsed = 0;
    resetDetectiveTurn(d);
    d.target = { ...hide.approach }; d.lastSeen = { ...hide.approach }; d.path = [];
    run.events.push({ type: "flushedOut", hideId: hide.id, detectiveId: d.id },
      { type: "detectiveMode", detectiveId: d.id, mode: d.mode },
      { type: "line", line: "Boo!", subtitle: "Boo!" });
  }
}
