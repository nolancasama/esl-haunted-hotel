import { describe, expect, it } from "vitest";
import { createRun, moveTo, restartSection, step, takeEvents, TICK } from "./run";
import { LIBRARY_SECTIONS } from "./sections/library";
import { Bot, escaped, playLibraryRoute, ticks } from "./strategyBot";
import type { Point, RunState } from "./types";
import { hasLineOfSight, inVisionCone, sightRange } from "./vision";

const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
const create = (sectionIndex: number, seed: number) => createRun({ sectionIndex, seed, level: "beginner" });

const designs = [
  { limit: 60, hides: [1, 2], directLimit: 0.2 },
  { limit: 90, hides: [2, 3], directLimit: 0.05, requiredHaunt: "radio" },
  { limit: 150, hides: [3, 4], directLimit: 0, requiredHaunt: "books-middle" }
];

function visible(run: RunState, point: Point) {
  return run.detectives.some(d => inVisionCone(d, point, sightRange(run.section, d),
    run.section.detection.halfAngle) && hasLineOfSight(run.section, d, point));
}

/** Measure complete waypoint circuits on the actual clock, including turns, pauses and yields. */
function patrolCycles(run: RunState, seconds: number) {
  const arrivals: (number | undefined)[] = run.detectives.map(d => d.patrolIndex === 0 ? 0 : undefined);
  const cycles = run.detectives.map(() => 0);
  const indices = run.detectives.map(d => d.patrolIndex);
  for (let tick = 0; tick < ticks(seconds); tick++) {
    step(run, TICK);
    takeEvents(run);
    for (const [i, d] of run.detectives.entries()) {
      if (d.patrolIndex === 0 && indices[i] !== 0) {
        const previous = arrivals[i];
        if (previous !== undefined) cycles[i] = Math.max(cycles[i], run.time - previous);
        arrivals[i] = run.time;
      }
      indices[i] = d.patrolIndex;
    }
  }
  return cycles;
}

function directProbe(section: number, cycle: number) {
  let cleanSprints = 0;
  let escapes = 0;
  let offsets = 0;
  const finalOffset = Math.ceil((cycle + 5) * 2) / 2;
  for (const seed of seeds) {
    const run = create(section, seed);
    for (let offset = 0; offset <= finalOffset; offset += 0.5) {
      offsets++;
      for (const sprint of [true, false]) {
        expect(restartSection(run)).toEqual({ ok: true });
        step(run, offset);
        // The public click-to-move command takes the findPath route in one action.
        expect(moveTo(run, run.section.exit, sprint)).toEqual({ ok: true });
        let spotted = false;
        for (let tick = 0; tick < ticks(60) && run.status === "playing" && run.ghost.path.length; tick++) {
          step(run, TICK);
          spotted ||= run.detectives.some(d => d.meter >= 1);
          takeEvents(run);
        }
        if (escaped(run)) {
          escapes++;
          if (sprint && !spotted) cleanSprints++;
        }
      }
    }
  }
  return { cleanSprints, escapes, offsets };
}

for (const section of LIBRARY_SECTIONS) {
  const { index } = section;
  const design = designs[index - 1];
  describe(section.title.en, () => {
    it("balances strategies across seeds 1–20", () => {
      const cycles = seeds.flatMap(seed => patrolCycles(create(index, seed), 120));
      expect(Math.min(...cycles)).toBeGreaterThan(0);
      const { cleanSprints, escapes, offsets } = directProbe(index, Math.max(...cycles));
      const plans = seeds.map(seed => {
        const bot = new Bot(create(index, seed));
        playLibraryRoute(bot);
        expect(escaped(bot.run), bot.context("escape")).toBe(true);
        expect(bot.run.stats.timesCaught).toBe(0);
        expect(bot.spotted, bot.context("complete without pursuit")).toBe(false);
        expect(bot.run.stats.hidesUsed).toBeGreaterThanOrEqual(design.hides[0]);
        expect(bot.run.stats.hidesUsed).toBeLessThanOrEqual(design.hides[1]);
        expect(bot.run.stats.hauntsUsed).toBeGreaterThanOrEqual(1);
        expect(bot.longestWait).toBeLessThanOrEqual(8);
        expect(bot.run.time).toBeLessThanOrEqual(design.limit);
        return bot;
      });
      const hits = (omission: string) => seeds.filter(seed => {
        const bot = new Bot(create(index, seed), omission);
        playLibraryRoute(bot);
        expect(bot.omissionApplied, bot.context(`omit ${omission}`)).toBe(true);
        return bot.spotted || bot.run.stats.timesCaught > 0;
      }).length;
      const bearing = plans[0].hideIds.filter(id => hits(id) >= 16);
      const balance = {
        Section: section.title.en,
        "Clean sprints": `${(cleanSprints / offsets * 100).toFixed(2)}% (${cleanSprints}/${offsets})`,
        "All sprint/walk escapes": `${(escapes / (2 * offsets) * 100).toFixed(2)}% (${escapes}/${2 * offsets})`,
        "Beginner maximum (s)": Math.max(...plans.map(bot => bot.run.time)).toFixed(2),
        Hides: plans[0].run.stats.hidesUsed, Haunts: plans[0].run.stats.hauntsUsed,
        "Longest wait (s)": Math.max(...plans.map(bot => bot.longestWait)), "Load-bearing hides": bearing.length
      };
      console.table([balance]);
      expect(cleanSprints / offsets).toBeLessThanOrEqual(design.directLimit);
      expect(escapes / (2 * offsets)).toBeLessThanOrEqual(design.directLimit);
      expect(bearing.length).toBeGreaterThanOrEqual(design.hides[0]);
      if (design.requiredHaunt) expect(hits(design.requiredHaunt)).toBeGreaterThanOrEqual(16);
      if (index !== 1) for (const seed of seeds) {
        const bot = new Bot(create(index, seed));
        playLibraryRoute(bot, true);
        expect(escaped(bot.run), bot.context("alternative escape")).toBe(true);
        expect(bot.run.stats.timesCaught).toBe(0);
        expect(bot.spotted, bot.context("alternative without pursuit")).toBe(false);
      }
    }, 120_000);

    it("keeps the spawn safe and provides continuous exit windows across seeds 1–20", () => {
      for (const seed of seeds) {
        const run = create(index, seed);
        let clear = 0;
        let lastClearEnd = -Infinity;
        for (let tick = 1; tick <= ticks(120); tick++) {
          step(run, TICK);
          takeEvents(run);
          if (run.detectives.some(d => d.meter >= section.detection.suspiciousThreshold)) {
            throw new Error(`Seed ${seed}: entrance reached suspicion at ${run.time}s`);
          }
          clear = visible(run, section.exit) ? 0 : clear + 1;
          if (clear >= ticks(3)) lastClearEnd = tick;
          // A full three-second clear run must fit inside every trailing thirty seconds.
          if (tick >= ticks(30) && lastClearEnd < tick - ticks(27)) {
            throw new Error(`Seed ${seed}: no three-second exit window in the 30s ending at ${run.time}s`);
          }
        }
      }
    }, 10_000);
  });
}
