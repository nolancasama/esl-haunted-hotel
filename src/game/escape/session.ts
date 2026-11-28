import { create } from "zustand";
import { keys, keyboardMove } from "../../input/keyboard";
import { getGame, setGame } from "../store";
import {
  activate, answerEnglish, cancelHide, createRun, leaveHide, moveTo, nextSection, requestHide,
  restartSection, setMoveInput, step, stop, takeEvents, TICK
} from "./run";
import type { CommandResult, EscapeEvent, Point, RunState } from "./types";

/**
 * The only live Escape run owner (mirrors hideSeek/session.ts). The scene calls tickEscape
 * from its render clock; views read `getEscape().run` every frame and re-render React parts on
 * `revision`. Every simulation event is fanned out to onEscapeEvent listeners (scene effects,
 * sound and speech), in order, after the tick that produced it.
 *
 * Section flow owned here: sectionComplete -> fade out (FADE s) -> nextSection -> fade in.
 * captured -> CAUGHT_CARD_DELAY s later `card: "captured"`; restartEscapeSection() resumes.
 * areaComplete -> `card: "areaComplete"`. Progress is saved to PROGRESS_KEY.
 */
export interface EscapeSession {
  run: RunState | null;
  revision: number;
  /** Shown by the UI over the room. */
  card: "captured" | "areaComplete" | null;
  /** The friendly reason a command was refused ("Run first! Get out of sight!"), or "". */
  message: string;
  /** The last tutorial line and when (presentation seconds) it appeared. */
  tutorial: { id: string; line: string; at: number } | null;
  /** The last spoken line (detective or prompt) and when it appeared. */
  subtitle: { line: string; detectiveId?: string; at: number } | null;
  /**
   * Presentation clock (seconds, keeps running while the simulation is frozen). NOT reactive:
   * read it with getEscape().clock; selecting it in a component will not update.
   */
  clock: number;
  paused: boolean;
}

export const useEscape = create<EscapeSession>(() => ({
  run: null, revision: 0, card: null, message: "", tutorial: null, subtitle: null, clock: 0, paused: false
}));
export const getEscape = useEscape.getState;

export const PROGRESS_KEY = "hh.escape.v1";
export const FADE = 0.6;
const CAUGHT_CARD_DELAY = 1.3;

export interface EscapeProgress { section: number; cleared: boolean }
export function loadEscapeProgress(): EscapeProgress {
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "null");
    if (raw && Number.isInteger(raw.section) && raw.section >= 1 && raw.section <= 3) return { section: raw.section, cleared: Boolean(raw.cleared) };
  } catch { /* fall through */ }
  return { section: 1, cleared: false };
}
function saveEscapeProgress(patch: Partial<EscapeProgress>) {
  try {
    const next = { ...loadEscapeProgress(), ...patch };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
  } catch { /* private mode: progress is optional */ }
}

type Listener = (event: EscapeEvent, run: RunState) => void;
const listeners = new Set<Listener>();
export function onEscapeEvent(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

let timeScale = 1;
let lastKeyInput = { x: 0, z: 0, sprint: false };
let transition: { phase: "out" | "in"; t: number } | null = null;
let caughtAt: number | null = null;

function bump(patch: Partial<EscapeSession> = {}) {
  useEscape.setState({ ...patch, revision: getEscape().revision + 1 });
}

const FRIENDLY: Record<string, string> = {
  "Run first! Get out of sight!": "Run first! Get out of sight!",
  "unreachable hide": "You can't get there from here.",
  "unreachable destination": "",
  "English panel open": "Say where you are first.",
  unavailable: ""
};
function publish(result: CommandResult): CommandResult {
  const message = result.ok ? "" : FRIENDLY[result.reason] ?? "";
  if (message !== getEscape().message || !result.ok) bump({ message });
  else bump();
  return result;
}

export function startEscape(config: { section?: number; seed?: number } = {}) {
  const sectionIndex = config.section ?? 1;
  const seed = config.seed ?? (Math.random() * 2 ** 31) >>> 0;
  const level = getGame().settings.englishLevel;
  transition = { phase: "in", t: 0 };
  caughtAt = null;
  lastKeyInput = { x: 0, z: 0, sprint: false };
  useEscape.setState({ run: createRun({ sectionIndex, seed, level }), card: null, message: "", tutorial: null, subtitle: null, paused: false });
  saveEscapeProgress({ section: sectionIndex });
  bump();
}

export function leaveEscape() {
  transition = null; caughtAt = null;
  useEscape.setState({ run: null, card: null, message: "", tutorial: null, subtitle: null, paused: false });
  setGame({ fade: 0 });
  bump();
}

export function restartEscapeSection(): CommandResult {
  const run = getEscape().run;
  if (!run) return { ok: false, reason: "unavailable" };
  const result = restartSection(run);
  if (result.ok) { caughtAt = null; transition = { phase: "in", t: 0 }; lastKeyInput = { x: 0, z: 0, sprint: false }; bump({ card: null, message: "" }); }
  return result;
}

export function setEscapePaused(paused: boolean) { bump({ paused }); }

/** Commands for UI, touch, pointer and e2e. Each refreshes `revision` and `message`. */
export const escapeCommands = {
  move: (input: Point, sprint = false) => withRun((run) => setMoveInput(run, input, sprint)),
  moveTo: (point: Point, sprint = false) => withRun((run) => moveTo(run, point, sprint)),
  stop: () => withRun((run) => stop(run)),
  activate: (id: string) => withRun((run) => activate(run, id)),
  hide: (id: string) => withRun((run) => requestHide(run, id)),
  answer: (alternatives: readonly string[]) => withRun((run) => answerEnglish(run, alternatives)),
  cancelHide: () => withRun((run) => cancelHide(run)),
  leave: () => withRun((run) => leaveHide(run)),
  restart: () => restartEscapeSection()
};
function withRun(fn: (run: RunState) => CommandResult): CommandResult {
  const run = getEscape().run;
  if (!run) return { ok: false, reason: "unavailable" };
  const result = publish(fn(run));
  drain(run);
  return result;
}

/** Closest thing the E key / contextual button acts on: leave a hide, else the nearest hide or haunt in range. */
export function nearestAction(run: RunState): { kind: "leave" } | { kind: "hide"; id: string } | { kind: "haunt"; id: string } | null {
  if (run.ghost.hidden) return { kind: "leave" };
  const g = run.ghost;
  let best: { kind: "hide" | "haunt"; id: string; d: number } | null = null;
  for (const h of run.section.hides) {
    const d = Math.hypot(h.approach.x - g.x, h.approach.z - g.z);
    if (d <= 1.4 && (!best || d < best.d)) best = { kind: "hide", id: h.id, d };
  }
  for (const s of run.section.distractions) {
    const state = run.distractions[s.id];
    const object = run.section.obstacles.find((o) => o.id === s.objectId);
    if (!state || !object || state.cooldown > 0 || state.usesLeft === 0) continue;
    // Same reach rule as the simulation's activate(): measured from the object itself.
    const d = Math.hypot(object.x - g.x, object.z - g.z);
    if (d <= s.activationRange && (!best || d < best.d - 0.3)) best = { kind: "haunt", id: s.id, d };
  }
  return best ? { kind: best.kind, id: best.id } : null;
}

/** Fresh key presses while the Escape screen is up. */
export function escapeKey(code: string) {
  const s = getEscape();
  const run = s.run;
  if (!run || s.paused || getGame().settingsOpen) return;
  if (s.card === "captured" && (code === "Enter" || code === "Space" || code === "KeyR")) { restartEscapeSection(); return; }
  if (run.english) { if (code === "Escape") escapeCommands.cancelHide(); return; }
  if (code === "KeyE" || code === "Space") {
    const action = nearestAction(run);
    if (action?.kind === "leave") escapeCommands.leave();
    else if (action?.kind === "hide") escapeCommands.hide(action.id);
    else if (action?.kind === "haunt") escapeCommands.activate(action.id);
  }
}

/** A tap/click that hit no prop: nothing to do in Escape (floor taps are handled by the floor mesh). */
export function escapePointerMissed() { /* the floor catches taps; the void around the room does nothing */ }

/** Held WASD/arrows -> camera-relative move input. The Escape camera looks along -z, so up = -z. */
function readKeyboard(run: RunState) {
  const k = keyboardMove();
  const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
  const input = { x: k.x, z: -k.y, sprint };
  const active = input.x !== 0 || input.z !== 0;
  const was = lastKeyInput.x !== 0 || lastKeyInput.z !== 0;
  if (input.x !== lastKeyInput.x || input.z !== lastKeyInput.z || (active && input.sprint !== lastKeyInput.sprint)) {
    // Releasing the keys stops keyboard motion but never cancels a tap-to-move path started since.
    if (active || was) setMoveInput(run, { x: input.x, z: input.z }, sprint);
    lastKeyInput = input;
  }
}

function drain(run: RunState) {
  const events = takeEvents(run);
  if (!events.length) return;
  const clock = getEscape().clock;
  let patch: Partial<EscapeSession> = {};
  for (const event of events) {
    if (event.type === "tutorial") patch = { ...patch, tutorial: { id: event.id, line: event.line, at: clock } };
    else if (event.type === "line") patch = { ...patch, subtitle: { line: event.line, detectiveId: event.detectiveId, at: clock } };
    else if (event.type === "captured") caughtAt = clock;
    else if (event.type === "sectionComplete" && run.status === "sectionComplete") {
      transition = { phase: "out", t: 0 };
      saveEscapeProgress({ section: Math.min(3, event.sectionIndex + 1) });
    } else if (event.type === "areaComplete") {
      saveEscapeProgress({ section: 1, cleared: true });
      patch = { ...patch, card: "areaComplete" };
    }
    for (const listener of listeners) listener(event, run);
  }
  // Meter and noise events matter only to the 3D view (which reads the run every frame);
  // re-rendering the UI for them would cost a React pass per frame on a Chromebook.
  if (Object.keys(patch).length || events.some((e) => e.type !== "detectionChanged" && e.type !== "noise")) bump(patch);
}

/** Render-clock step (called first each frame by EscapeScene). */
export function tickEscape(rawDt: number) {
  const s = getEscape();
  const run = s.run;
  if (!run) return;
  const dt = Math.min(rawDt, 0.1);
  // Non-reactive on purpose: advanced in place (zustand copies it into later states), so the
  // per-frame clock never re-renders React. Views that need time use timers or useFrame.
  s.clock += dt;
  const frozen = s.paused || getGame().settingsOpen;
  if (transition) {
    transition.t += dt;
    if (transition.phase === "out") {
      setGame({ fade: Math.min(1, transition.t / FADE) });
      if (transition.t >= FADE) {
        nextSection(run);
        lastKeyInput = { x: 0, z: 0, sprint: false };
        transition = { phase: "in", t: 0 };
        bump({ tutorial: null, subtitle: null });
      }
      return;
    }
    setGame({ fade: Math.max(0, 1 - transition.t / FADE) });
    if (transition.t >= FADE) transition = null;
  }
  if (caughtAt !== null && s.card === null && getEscape().clock - caughtAt >= CAUGHT_CARD_DELAY) bump({ card: "captured" });
  if (frozen || run.status !== "playing") return;
  if (!run.english) readKeyboard(run);
  step(run, dt * timeScale);
  drain(run);
}

/** `?e2e=1` only: detached reads and commands (never feeds truth to detective decisions). */
if (typeof window !== "undefined" && new URLSearchParams(location.search).has("e2e")) {
  Object.assign(window, {
    __escape: () => JSON.parse(JSON.stringify({ run: getEscape().run, card: getEscape().card, message: getEscape().message })),
    escCommand: (name: keyof typeof escapeCommands, ...args: unknown[]) => (escapeCommands[name] as (...a: unknown[]) => CommandResult)(...args),
    escTimeScale: (n: number) => { timeScale = Math.max(0, n); },
    // Keep route timings independent of render frames while fades and UI still render.
    escTick: () => {
      const { run, paused } = getEscape();
      if (!run || paused || timeScale !== 0 || getGame().settingsOpen) return;
      step(run, TICK);
      drain(run);
    }
  });
}
