import { describe, expect, it } from "vitest";
import { distance, isWalkable } from "./geometry";
import { findPath } from "./nav";
import { createRun, step, takeEvents } from "./run";
import { LIBRARY_SECTIONS } from "./sections/library";
import { hasLineOfSight, inVisionCone } from "./vision";
import { createDetective, stepDetective } from "./detective";

describe("Library section contracts", () => {
  it("circuits the Reception counter and exit sightline about every twelve seconds", () => {
    const section = LIBRARY_SECTIONS[0];
    for (let seed = 1; seed <= 20; seed++) {
      const self = createDetective(section, section.patrols[0], seed);
      let departed = false, time = 0;
      do {
        time += 0.05;
        stepDetective({ section, self, time, stimuli: [] }, 0.05);
        departed ||= self.patrolIndex !== 0;
      } while (time < 20 && !(departed && self.patrolIndex === 0 && self.mode === "pause"));
      expect(time).toBeGreaterThan(12.5);
      expect(time).toBeLessThan(13.7);
      expect(distance(self, section.exit)).toBeLessThanOrEqual(section.detection.range);
    }
  });
  it("leaves a measured 4–6 second exit gap each Reading Room patrol cycle", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const run = createRun({ sectionIndex: 2, seed, level: "standard" });
      const gaps: number[] = [];
      let gap = 0;
      for (let tick = 0; tick < 700; tick++) {
        const covered = run.detectives.some(d => inVisionCone(d, run.section.exit,
          run.section.detection.range, run.section.detection.halfAngle) && hasLineOfSight(run.section, d, run.section.exit));
        if (covered && gap) { gaps.push(gap); gap = 0; }
        else if (!covered) gap += 0.05;
        step(run, 0.05); takeEvents(run);
      }
      const crossingWindows = gaps.filter(seconds => seconds >= 4);
      expect(crossingWindows.length, JSON.stringify({ seed, gaps })).toBeGreaterThanOrEqual(2);
      for (const seconds of crossingWindows) expect(seconds).toBeLessThanOrEqual(6);
    }
  }, 15000);
  it("keeps the specified dimensions, door sides, vocabulary, cameras and props", () => {
    expect(LIBRARY_SECTIONS.map(s => [s.index, s.size.w, s.size.d, s.entrance.x, s.entrance.z,
      s.entrance.side, s.exit.x, s.exit.z, s.exit.side])).toEqual([
      [1, 18, 12, -9, 0, "left", 9, -2, "right"],
      [2, 20, 14, -10, 2, "left", 4, -7, "top"],
      [3, 20, 16, -6, 8, "bottom", 10, -5, "right"]
    ]);
    const vocabulary = LIBRARY_SECTIONS.map(s => [...new Set(s.hides.map(h => `${h.prep} the ${h.noun}`))].sort());
    expect(vocabulary).toEqual([
      ["by the chair", "by the desk", "in the box", "under the table"],
      ["by the chair", "by the window", "in the basket", "under the table"],
      ["by the bookshelf", "in the box", "on the shelf", "under the desk"]
    ]);
    expect(LIBRARY_SECTIONS.map(s => s.patrols.length)).toEqual([1, 2, 2]);
    expect(LIBRARY_SECTIONS.map(s => s.camera.pitch)).toEqual([50, 50, 62]);
    expect(LIBRARY_SECTIONS[0].tutorials.map(t => t.trigger)).toEqual(["move", "vision", "hide", "distraction", "exit"]);
    expect(LIBRARY_SECTIONS[2].distractions).toHaveLength(5);
    for (const d of LIBRARY_SECTIONS[2].distractions) {
      expect([d.activationRange, d.cooldown, d.uses]).toEqual([7, 8, 3]);
    }
  });

  for (const section of LIBRARY_SECTIONS) {
    it(`has reachable hide approaches, distractions and exit in ${section.title.en}`, () => {
      const run = createRun({ sectionIndex: section.index, seed: 1, level: "beginner" });
      expect(isWalkable(section, run.ghost, 0.3)).toBe(true);
      for (const h of section.hides) expect(findPath(section, run.ghost, h.approach, 0.3), h.id).not.toBeNull();
      for (const d of section.distractions) expect(findPath(section, run.ghost, d.stand, 0.3), d.id).not.toBeNull();
      expect(findPath(section, run.ghost, section.exit, 0.3)).not.toBeNull();
    });

    it(`has an exposed strategic hide within 1.5 m of a patrol in ${section.title.en}`, () => {
      const run = createRun({ sectionIndex: section.index, seed: 1, level: "beginner" });
      let passedHide = false;
      for (let i = 0; i < 1400 && !passedHide; i++) {
        step(run, 0.05);
        passedHide = section.hides.some(h => run.detectives.some(d =>
          distance(d, h) <= 1.5 && hasLineOfSight(section, d, h)));
        takeEvents(run);
      }
      expect(passedHide).toBe(true);
    });

    it(`keeps the entire entrance neighbourhood outside cones for four seconds in ${section.title.en}`, () => {
      // The 0.25 m lattice covers the whole in-room entrance disk, not only the spawn point.
      const points: { x: number; z: number }[] = [];
      for (let dx = -3; dx <= 3; dx += 0.25) for (let dz = -3; dz <= 3; dz += 0.25) {
        const p = { x: section.entrance.x + dx, z: section.entrance.z + dz };
        if (Math.hypot(dx, dz) <= 3 && isWalkable(section, p, 0.3)) points.push(p);
      }
      for (let seed = 1; seed <= 20; seed++) {
        const run = createRun({ sectionIndex: section.index, seed, level: "standard" });
        for (let tick = 0; tick <= 80; tick++) {
          const violation = run.detectives.flatMap(d => points.filter(p =>
            inVisionCone(d, p, section.detection.range, section.detection.halfAngle) &&
              hasLineOfSight(section, d, p)).map(p => ({ detective: d.id, point: p })))[0];
          expect(violation, JSON.stringify({ seed, time: run.time, violation })).toBeUndefined();
          step(run, 0.05); takeEvents(run);
        }
      }
    });
  }
});
