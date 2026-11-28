import { describe, expect, it } from "vitest";
import { nounJa } from "../world/nounJa";
import { distance, isWalkable, segmentBoxEntry } from "./geometry";
import { findPath } from "./nav";
import { createRun, step, takeEvents } from "./run";
import { LIBRARY_SECTIONS } from "./sections/library";
import { hasLineOfSight, inVisionCone } from "./vision";

describe("Library section contracts", () => {
  it("keeps the linked door sides, room budgets, cameras and remote books rules", () => {
    expect(LIBRARY_SECTIONS.map(s => [s.entrance.side, s.exit.side])).toEqual([
      ["left", "right"], ["left", "top"], ["bottom", "right"]
    ]);
    expect(LIBRARY_SECTIONS[2].exit.leadsTo).toBe("Research Library");
    for (const [i, section] of LIBRARY_SECTIONS.entries()) {
      expect(section.size.w).toBeLessThanOrEqual(i < 2 ? 22 : 26);
      expect(section.size.d).toBeLessThanOrEqual(i < 2 ? 16 : 18);
      expect(section.obstacles.length).toBeLessThanOrEqual(Math.floor([15, 27, 25][i] * 1.3));
    }
    expect(LIBRARY_SECTIONS.map(s => s.patrols.length)).toEqual([1, 2, 3]);
    expect(LIBRARY_SECTIONS.map(s => s.camera.pitch)).toEqual([50, 50, 62]);
    expect(LIBRARY_SECTIONS[2].distractions.length).toBeGreaterThanOrEqual(2);
    for (const d of LIBRARY_SECTIONS[2].distractions) {
      expect([d.kind, d.activationRange, d.cooldown, d.uses]).toEqual(["books", 7, 8, 3]);
    }
  });

  it("offers enough hiding choices and covers all four prepositions", () => {
    const prepositions = LIBRARY_SECTIONS.map(section => new Set(section.hides.map(hide => hide.prep)));
    for (const [i, minimum] of [3, 4, 5].entries()) {
      expect(LIBRARY_SECTIONS[i].hides.length).toBeGreaterThanOrEqual(minimum);
    }
    expect(prepositions[0].size).toBeGreaterThanOrEqual(2);
    expect(prepositions[1].size).toBeGreaterThanOrEqual(3);
    expect(prepositions[1].has("by")).toBe(true);
    expect(prepositions[2].has("by")).toBe(true);
    expect(new Set(prepositions.flatMap(preps => [...preps]))).toEqual(new Set(["in", "on", "under", "by"]));
    expect(LIBRARY_SECTIONS[2].hides.some(hide => hide.prep === "on" && hide.noun === "shelf" && hide.y > 1.4)).toBe(true);
  });

  for (const section of LIBRARY_SECTIONS) {
    it(`has reachable hide approaches, distractions and exit in ${section.title.en}`, () => {
      const run = createRun({ sectionIndex: section.index, seed: 1, level: "beginner" });
      expect(isWalkable(section, run.ghost, 0.3)).toBe(true);
      for (const h of section.hides) {
        expect(section.obstacles.some(o => o.id === h.objectId), h.id).toBe(true);
        expect(nounJa(h.noun), h.id).toBeTruthy();
        expect(findPath(section, run.ghost, h.approach, 0.3), h.id).not.toBeNull();
      }
      for (const d of section.distractions) {
        expect(section.obstacles.some(o => o.id === d.objectId), d.id).toBe(true);
        expect(findPath(section, run.ghost, d.stand, 0.4), d.id).not.toBeNull();
      }
      expect(findPath(section, run.ghost, section.exit, 0.3)).not.toBeNull();
      for (const patrol of section.patrols) for (const [i, point] of patrol.loop.entries()) {
        const next = patrol.loop[(i + 1) % patrol.loop.length];
        expect(findPath(section, point, next, 0.4), `${patrol.detectiveId} leg ${i + 1}`).not.toBeNull();
      }
    });

    it(`places each by hide in a recess in ${section.title.en}`, () => {
      const blockers = [...section.walls, ...section.obstacles.filter(o => o.blocksSight && o.height > 1.4)];
      for (const hide of section.hides.filter(h => h.prep === "by")) {
        expect(isWalkable(section, hide), hide.id).toBe(true);
        // Probe four sides independently. A single blocker at a corner cannot count twice.
        const coveredSides = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dz]) => {
          const edge = { x: hide.x + dx * 0.91, z: hide.z + dz * 0.91 };
          return blockers.filter(box => segmentBoxEntry(hide, edge, box) !== null);
        });
        expect(coveredSides.some((side, i) => side.some(box =>
          coveredSides.slice(i + 1).some(other => other.some(blocker => blocker !== box))
        )), hide.id).toBe(true);
      }
    });

    it(`puts every hide near a patrol and keeps an exposed strategic hide in ${section.title.en}`, () => {
      const run = createRun({ sectionIndex: section.index, seed: 1, level: "beginner" });
      const nearby = new Set<string>();
      let exposed = false;
      for (let i = 0; i < 1400 && (!exposed || nearby.size < section.hides.length); i++) {
        step(run, 0.05);
        for (const hide of section.hides) for (const detective of run.detectives) {
          const gap = distance(detective, hide);
          if (gap <= 2.5) nearby.add(hide.id);
          if (gap <= 1.5 && hasLineOfSight(section, detective, hide)) exposed = true;
        }
        takeEvents(run);
      }
      expect(section.hides.filter(hide => !nearby.has(hide.id)).map(hide => hide.id)).toEqual([]);
      expect(exposed).toBe(true);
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
