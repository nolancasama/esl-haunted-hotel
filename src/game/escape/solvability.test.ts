import { describe, expect, it } from "vitest";
import { activate, answerEnglish, createRun, leaveHide, moveTo, requestHide, setMoveInput, step, stop, takeEvents } from "./run";
import type { CommandResult, Point, RunState } from "./types";

/** Uses public commands only. Every tick checks capture, not merely the final status. */
class Bot {
  readonly run: RunState;
  readonly trace: string[] = [];
  constructor(sectionIndex: number, seed: number) {
    this.run = createRun({ sectionIndex, seed, level: "standard" });
  }
  command(result: CommandResult, action: string): void {
    expect(result, this.context(action)).toEqual({ ok: true });
  }
  context(action: string): string {
    const r = this.run;
    return JSON.stringify({ action, section: r.sectionIndex, seed: r.config.seed, time: r.time,
      ghost: r.ghost, status: r.status, detectives: r.detectives.map(d => ({
        id: d.id, x: d.x, z: d.z, mode: d.mode, meter: d.meter })), trace: this.trace });
  }
  tick(): void {
    step(this.run, 0.05);
    const events = takeEvents(this.run);
    for (const event of events) {
      if (event.type !== "detectionChanged") this.trace.push(`${this.run.time.toFixed(2)}:${JSON.stringify(event)}`);
      expect(event.type, this.context("tick")).not.toBe("captured");
    }
    this.trace.splice(0, Math.max(0, this.trace.length - 12));
    expect(this.run.status, this.context("tick")).not.toBe("captured");
  }
  wait(seconds: number): void { for (let i = 0; i < Math.round(seconds / 0.05); i++) this.tick(); }
  go(x: number, z: number, sprint = false): void {
    this.command(moveTo(this.run, { x, z }, sprint), `move ${x},${z}`);
    for (let i = 0; i < 600 && this.run.status === "playing" && this.run.ghost.path.length; i++) this.tick();
    expect(this.run.status !== "playing" || this.run.ghost.path.length === 0,
      this.context(`arrive ${x},${z}`)).toBe(true);
  }
  hide(id: string, seconds: number): void {
    this.command(requestHide(this.run, id), `hide ${id}`);
    for (let i = 0; i < 300 && !this.run.english; i++) this.tick();
    expect(this.run.english?.hideId, this.context(`open ${id}`)).toBe(id);
    const hide = this.run.section.hides.find(h => h.id === id)!;
    this.command(answerEnglish(this.run, [hide.prep]), `answer ${id}`);
    expect(this.run.ghost.hidden).toBe(id);
    this.wait(seconds);
    this.command(leaveHide(this.run), `leave ${id}`);
  }
  haunt(id: string): void {
    this.command(activate(this.run, id), `activate ${id}`);
    // Supports the public walk-then-activate command as well as immediate activation.
    for (let i = 0; i < 300 && this.run.ghost.pendingActivation; i++) this.tick();
    expect(this.run.stats.hauntsUsed, this.context(`haunt ${id}`)).toBeGreaterThan(0);
  }
  escaped(): void {
    expect(this.run.status, this.context("escape")).toBe(this.run.sectionIndex === 3 ? "areaComplete" : "sectionComplete");
    expect(this.run.stats.timesCaught).toBe(0);
    expect(this.run.stats.hidesUsed).toBeGreaterThan(0);
    expect(this.run.stats.hauntsUsed).toBeGreaterThan(0);
  }
}

function receptionPlan(bot: Bot): void {
  bot.hide("in-box", 1);
  bot.go(-3, -2.8);
  bot.go(1.7, -1.5);
  bot.haunt("bell");
  bot.go(5, -3.5, true);
  bot.go(8, -3.5, true);
  bot.go(8.8, -2, true);
  bot.escaped();
}

function readingPlan(bot: Bot): void {
  bot.hide("in-basket", 0.5);
  bot.go(-7.8, 5.7);
  bot.go(8.6, 5.7);
  bot.go(8.6, 2.4);
  bot.go(4.8, 2.4);
  bot.go(4.8, 0.7);
  bot.haunt("radio");
  bot.go(7.2, -2.5, true);
  bot.go(7.2, -4.8, true);
  bot.go(4, -6.8, true);
  bot.escaped();
}

function mazePlan(bot: Bot, route: "central" | "perimeter"): void {
  bot.hide("in-box", 1);
  bot.go(-4.5, 6.8);
  bot.go(-4.5, 2);
  if (route === "central") bot.go(-4.5, 0);
  bot.wait(0.5);
  bot.haunt("books-2");
  if (route === "central") {
    // Shelter behind the shelf while the patrols reach the southern books.
    bot.wait(2.5);
    bot.go(-4.5, -2, true);
    bot.go(7.5, -2, true);
    bot.go(8.5, -5, true);
  } else {
    bot.go(-8.7, 2, true);
    bot.go(-8.7, -6.8, true);
    bot.go(8.5, -6.8, true);
    bot.go(8.5, -5, true);
  }
  bot.go(9.8, -5, true);
  bot.escaped();
}

describe("scripted Escape solvability bot", () => {
  for (let seed = 1; seed <= 20; seed++) {
    it(`escapes Reception with a hide and bell, seed ${seed}`, () => receptionPlan(new Bot(1, seed)));
    it(`escapes Reading Room with a hide and radio, seed ${seed}`, () => readingPlan(new Bot(2, seed)));
    it(`escapes Bookshelf Maze by the central route, seed ${seed}`, () => mazePlan(new Bot(3, seed), "central"));
    it(`escapes Bookshelf Maze by the perimeter route, seed ${seed}`, () => mazePlan(new Bot(3, seed), "perimeter"));
    it(`spots a naive Reading Room sprint, seed ${seed}`, () => {
      const run = createRun({ sectionIndex: 2, seed, level: "standard" });
      const spotted = new Set<string>();
      const conesCrossed = new Set<string>();
      const direction: Point = { x: run.section.exit.x - run.ghost.x, z: run.section.exit.z - run.ghost.z };
      expect(setMoveInput(run, direction, true)).toEqual({ ok: true });
      for (let i = 0; i < 160 && run.status === "playing"; i++) {
        step(run, 0.05);
        for (const d of run.detectives) if (d.meter >= 0.35) spotted.add(d.id);
        // Sight evidence records the pose used by perception before the detective turns.
        // Testing only its post-tick cone can miss a genuine sighting on a look-change tick.
        for (const d of run.detectives) if (d.lastSeen) conesCrossed.add(d.id);
        takeEvents(run);
      }
      stop(run);
      expect(spotted.size, JSON.stringify({ seed, detectives: run.detectives, ghost: run.ghost })).toBeGreaterThanOrEqual(1);
      expect(conesCrossed.size, JSON.stringify({ seed, conesCrossed: [...conesCrossed], time: run.time,
        detectives: run.detectives, ghost: run.ghost })).toBe(2);
    });
  }
});
