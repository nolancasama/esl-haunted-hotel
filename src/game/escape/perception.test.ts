import { describe, expect, it } from "vitest";
import { stepDetective } from "./detective";
import { perceive } from "./perception";
import { createRun } from "./run";
import type { Hide, RunState } from "./types";

function fixture(): RunState {
  const run = createRun({ sectionIndex: 1, seed: 42, level: "standard" });
  run.section.walls = []; run.section.obstacles = [];
  run.section.detection.halfAngle = 40 * Math.PI / 180;
  run.detectives = [run.detectives[0]];
  Object.assign(run.detectives[0], { x: 0, z: 0, yaw: 0, mode: "patrol", meter: 0 });
  Object.assign(run.ghost, { x: 0, z: 4, moving: false, sprint: false, hidden: null });
  run.events = [];
  return run;
}

function hide(run: RunState, prep: Hide["prep"], y = 0): void {
  run.section.hides = [{ id: "hide", objectId: "object", prep, noun: "box", x: 0, z: 4, y, approach: { x: 0, z: 4 } }];
  run.ghost.hidden = "hide";
  run.ghost.y = y;
}

describe("Escape perception", () => {
  it("only emits sightings inside the cone and range with clear LOS", () => {
    const run = fixture();
    const id = run.detectives[0].id;
    expect(perceive(run, 0.05).stimuli[id]).toEqual([{ kind: "sight", x: 0, z: 4, strength: 1 }]);
    run.ghost.x = 4; run.ghost.z = 0;
    expect(perceive(run, 0.05).stimuli[id]).toEqual([]);
    run.ghost.x = 0; run.ghost.z = 7.1;
    expect(perceive(run, 0.05).stimuli[id]).toEqual([]);
    run.ghost.z = 4;
    run.section.obstacles = [{ id: "shelf", kind: "arbitrary", x: 0, z: 2, w: 2, d: 0.5, rotY: 0, height: 2, blocksSight: true, blocksMove: true }];
    expect(perceive(run, 0.05).stimuli[id]).toEqual([]);
    run.section.obstacles[0].height = 0.8; run.section.obstacles[0].blocksSight = false;
    expect(perceive(run, 0.05).stimuli[id][0].kind).toBe("sight");
  });

  it("multiplies running sight by 1.5 and emits blurred sprint sound every half second", () => {
    const run = fixture();
    run.ghost.z = 3; run.ghost.moving = true; run.ghost.sprint = true;
    const id = run.detectives[0].id;
    for (let i = 0; i < 9; i++) expect(perceive(run, 0.05).stimuli[id].some(s => s.kind === "noise")).toBe(false);
    const stimuli = perceive(run, 0.05).stimuli[id];
    expect(stimuli.find(s => s.kind === "sight")).toMatchObject({ strength: 1.5 });
    const noise = stimuli.find(s => s.kind === "noise")!;
    expect(noise).toMatchObject({ kind: "noise", loudness: 3.5 });
    const offset = Math.hypot(noise.x - run.ghost.x, noise.z - run.ghost.z);
    expect(offset).toBeGreaterThan(0);
    expect(offset).toBeLessThanOrEqual(1);
    expect(run.events.filter(e => e.type === "noise")).toHaveLength(1);
    for (let i = 0; i < 9; i++) expect(perceive(run, 0.05).stimuli[id].some(s => s.kind === "noise")).toBe(false);
    expect(run.events.filter(e => e.type === "noise")).toHaveLength(1);
    expect(perceive(run, 0.05).stimuli[id].some(s => s.kind === "noise")).toBe(true);
    expect(run.events.filter(e => e.type === "noise")).toHaveLength(2);
    run.ghost.z = 3.6;
    for (let i = 0; i < 10; i++) expect(perceive(run, 0.05).stimuli[id].some(s => s.kind === "noise")).toBe(false);
    run.ghost.sprint = false;
    for (let i = 0; i < 20; i++) expect(perceive(run, 0.05).stimuli[id].some(s => s.kind === "noise")).toBe(false);
  });

  it.each(["in", "under"] as const)("%s is fully concealed", prep => {
    const run = fixture(); hide(run, prep);
    expect(perceive(run, 0.05).stimuli[run.detectives[0].id]).toEqual([]);
  });

  it("on conceals only above 1.4m, and by is half rate only within two metres", () => {
    const run = fixture(); const id = run.detectives[0].id;
    hide(run, "on", 1.4);
    expect(perceive(run, 0.05).stimuli[id][0]).toMatchObject({ strength: 1 });
    run.section.hides[0].y = 1.41;
    expect(perceive(run, 0.05).stimuli[id]).toEqual([]);
    hide(run, "by");
    run.ghost.z = 2.01;
    expect(perceive(run, 0.05).stimuli[id]).toEqual([]);
    run.ghost.z = 2;
    expect(perceive(run, 0.05).stimuli[id][0]).toMatchObject({ strength: 0.5 });
  });

  it("updates pursue evidence with LOS outside the cone, without filling the meter", () => {
    const run = fixture(); const d = run.detectives[0];
    d.mode = "pursue"; run.ghost.x = 4; run.ghost.z = 0;
    expect(perceive(run, 0.05).stimuli[d.id]).toEqual([{ kind: "sight", x: 4, z: 0, strength: 0 }]);
  });

  it("captures only a pursuing detective within 0.7m with LOS, never a stunned one", () => {
    const run = fixture(); const d = run.detectives[0]; run.ghost.z = -0.7;
    expect(perceive(run, 0.05).capturedBy).toBeNull();
    d.mode = "pursue";
    expect(perceive(run, 0.05).capturedBy).toBe(d.id); // LOS capture does not require facing
    run.ghost.z = -0.71;
    expect(perceive(run, 0.05).capturedBy).toBeNull();
    run.ghost.z = -0.6; d.stunned = 1;
    expect(perceive(run, 0.05).capturedBy).toBeNull();
    d.stunned = 0;
    run.section.walls = [{ id: "wall", x: 0, z: -0.3, w: 1, d: 0.1, rotY: 0 }];
    expect(perceive(run, 0.05).capturedBy).toBeNull();
    run.section.walls = []; hide(run, "under");
    expect(perceive(run, 0.05).capturedBy).toBeNull();
  });

  it("does not change timers, RNG or events while the English panel is open", () => {
    const run = fixture(); run.english = { hideId: "hide", attempts: 0, showJapaneseNoun: false };
    run.ghost.sprint = true; run.ghost.moving = true;
    const before = JSON.stringify(run);
    perceive(run, 5);
    expect(JSON.stringify(run)).toBe(before);
  });

  it("same seed and public stimuli yield identical decisions with different unseen true positions", () => {
    const a = fixture(); const b = fixture();
    Object.assign(a.ghost, { x: -8, z: -5 }); Object.assign(b.ghost, { x: 8, z: -5 });
    const aStimuli = perceive(a, 0.05).stimuli[a.detectives[0].id];
    const bStimuli = perceive(b, 0.05).stimuli[b.detectives[0].id];
    expect(aStimuli).toEqual([]); expect(bStimuli).toEqual(aStimuli);
    for (let tick = 0; tick < 80; tick++) {
      stepDetective({ section: a.section, self: a.detectives[0], time: tick * 0.05, stimuli: aStimuli }, 0.05);
      stepDetective({ section: b.section, self: b.detectives[0], time: tick * 0.05, stimuli: bStimuli }, 0.05);
    }
    expect(a.detectives).toEqual(b.detectives);
  });

  it("noise replay remains identical after a JSON round trip", () => {
    const a = fixture(); a.ghost.sprint = true; a.ghost.moving = true; a.ghost.z = 3;
    perceive(a, 0.25);
    const b = JSON.parse(JSON.stringify(a)) as RunState;
    expect(perceive(a, 0.25)).toEqual(perceive(b, 0.25));
    expect(a).toEqual(b);
  });
});
