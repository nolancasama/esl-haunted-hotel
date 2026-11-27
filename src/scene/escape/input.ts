import { escapeCommands, getEscape, nearestAction } from "../../game/escape/session";
import { keys } from "../../input/keyboard";
import { isCanvasTap } from "../../input/tap";
import type { Point } from "../../game/escape/types";

let lastTap = { at: -1e9, x: 0, z: 0 };

/** Floor tap/click: walk there (Shift, or a second tap within 0.4 s near the first, sprints). */
export function escapeTap(point: Point) {
  if (!isCanvasTap(0)) return;
  const run = getEscape().run;
  if (!run || run.english || run.status !== "playing") return;
  const now = performance.now();
  const double = now - lastTap.at < 400 && Math.hypot(point.x - lastTap.x, point.z - lastTap.z) < 1.5;
  lastTap = { at: now, x: point.x, z: point.z };
  escapeCommands.moveTo(point, double || keys.has("ShiftLeft") || keys.has("ShiftRight"));
}

/** Tapping a hiding place walks there and asks "Where are you?"; tapping it while inside leaves. */
export function tapHide(id: string) {
  if (!isCanvasTap(0)) return;
  const run = getEscape().run;
  if (!run || run.english) return;
  if (run.ghost.hidden === id) escapeCommands.leave();
  else escapeCommands.hide(id);
}

/** Tapping a haunt-able object walks into range, then haunts it. */
export function tapHaunt(id: string) {
  if (!isCanvasTap(0)) return;
  escapeCommands.activate(id);
}

export { nearestAction };
