import { expect } from "vitest";
import plans from "../../../tests/fixtures/escape-plans.json";
import { activate, answerEnglish, leaveHide, moveTo, requestHide, step, takeEvents, TICK } from "./run";
import type { CommandResult, RunState } from "./types";

type Route = typeof plans[keyof typeof plans];
export const ticks = (seconds: number) => Math.round(seconds / TICK);
export const escaped = (run: RunState) => run.status === "sectionComplete" || run.status === "areaComplete";

/** Every change to the run goes through a public command, including the ablations. */
export class Bot {
  spotted = false;
  omissionApplied = false;
  longestWait = 0;
  readonly hideIds: string[] = [];

  constructor(readonly run: RunState, readonly omit?: string) {}

  get interrupted() {
    return this.run.status !== "playing" || Boolean(this.omit && this.spotted);
  }

  context(action: string) {
    const { config, time, status, ghost, detectives } = this.run;
    return JSON.stringify({ action, seed: config.seed, time: time.toFixed(2), status, ghost: [ghost.x, ghost.z, ghost.hidden],
      detectives: detectives.map(({ id, x, z, yaw, mode, meter, investigationPhase }) =>
        ({ id, x, z, yaw, mode, meter, investigationPhase })) });
  }

  command(result: CommandResult, action: string) {
    expect(result, this.context(action)).toEqual({ ok: true });
  }

  tick() {
    step(this.run, TICK);
    this.spotted ||= this.run.detectives.some(d => d.meter >= 1);
    takeEvents(this.run);
  }

  wait(seconds: number) {
    if (this.interrupted) return;
    this.longestWait = Math.max(this.longestWait, seconds);
    for (let tick = 0; tick < ticks(seconds) && !this.interrupted; tick++) this.tick();
  }

  go(x: number, z: number, sprint = false) {
    if (this.interrupted) return;
    this.command(moveTo(this.run, { x, z }, sprint), `move ${x},${z}`);
    for (let tick = 0; tick < ticks(30) && !this.interrupted && this.run.ghost.path.length; tick++) this.tick();
    expect(this.interrupted || !this.run.ghost.path.length, this.context(`arrive ${x},${z}`)).toBe(true);
  }

  hide(id: string, seconds: number) {
    if (this.interrupted) return;
    const hide = this.run.section.hides.find(spot => spot.id === id)!;
    this.go(hide.approach.x, hide.approach.z);
    if (this.interrupted) return;
    this.hideIds.push(id);
    if (this.omit === id) {
      this.omissionApplied = true;
      this.wait(seconds);
      return;
    }
    this.command(requestHide(this.run, id), `open ${id}`);
    expect(this.run.english?.hideId, this.context(`open ${id}`)).toBe(id);
    this.command(answerEnglish(this.run, [hide.prep]), `answer ${id}`);
    this.wait(seconds);
    if (this.interrupted) return;
    expect(this.run.ghost.hidden, this.context(`hold ${id}`)).toBe(id);
    this.command(leaveHide(this.run), `leave ${id}`);
  }

  haunt(id: string) {
    if (this.interrupted) return;
    if (this.omit === id) {
      this.omissionApplied = true;
      return;
    }
    const count = this.run.stats.hauntsUsed;
    this.command(activate(this.run, id), `haunt ${id}`);
    expect(this.run.stats.hauntsUsed, this.context(`haunt immediately ${id}`)).toBe(count + 1);
  }

  follow(actions: Route) {
    for (const action of actions) {
      if ("wait" in action && action.wait !== undefined) this.wait(action.wait);
      else if ("move" in action && action.move) this.go(action.move[0], action.move[1]);
      else if ("haunt" in action && action.haunt) this.haunt(action.haunt);
      else if ("hide" in action && action.hide) this.hide(action.hide, action.seconds);
    }
  }

  exit() {
    const { x, z } = this.run.section.exit;
    this.go(x, z);
  }
}


export function playLibraryRoute(bot: Bot, alternative = false) {
  if (bot.run.sectionIndex === 1) {
    bot.follow(plans.reception);
  } else if (bot.run.sectionIndex === 2) {
    bot.follow(plans.reading);
    bot.follow(alternative ? plans.readingAlternative : plans.readingPrimary);
  } else {
    bot.follow(plans.maze);
    bot.follow(alternative ? plans.mazeAlternative : plans.mazePrimary);
  }
  bot.exit();
}
