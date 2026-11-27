import { describe, expect, it } from "vitest";
import { activate, createRun, restartSection, step, takeEvents } from "./index";
import { distractionStimuli } from "./distractions";

describe("Escape distractions", () => {
  it("enforces remote range, cooldown, finite uses and checkpoint reset", () => {
    const run = createRun({ sectionIndex: 3, seed: 1, level: "beginner" });
    const def = run.section.distractions[0], object = run.section.obstacles.find(o => o.id === def.objectId)!;
    run.ghost.x = object.x; run.ghost.z = object.z;
    // Isolate activation timers from patrol observations.
    run.detectives = [];
    for (let use = 0; use < 3; use++) {
      expect(activate(run, def.id).ok).toBe(true);
      expect(activate(run, def.id)).toEqual({ ok: false, reason: "cooldown" });
      step(run, 8.1);
    }
    expect(activate(run, def.id)).toEqual({ ok: false, reason: "no uses left" });
    expect(run.stats.hauntsUsed).toBe(3);
    expect(takeEvents(run).filter(e => e.type === "distractionEnd")).toHaveLength(3);
    restartSection(run);
    expect(run.distractions[def.id]).toMatchObject({ usesLeft: 3, cooldown: 0, remaining: 0 });
  });
  it("walks into activation range before emitting the sound", () => {
    const run = createRun({ sectionIndex: 1, seed: 1, level: "standard" });
    run.detectives = [];
    const def = run.section.distractions[0];
    expect(activate(run, def.id).ok).toBe(true);
    expect(run.stats.hauntsUsed).toBe(0);
    for (let i = 0; i < 400 && !run.stats.hauntsUsed; i++) step(run, 0.05);
    expect(run.stats.hauntsUsed).toBe(1);
    expect(run.ghost.path).toEqual([]);
    expect(run.ghost.pendingActivation).toBeNull();
  });

  it("delivers each one-shot sound only to eligible detectives at activation", () => {
    const run = createRun({ sectionIndex: 2, seed: 1, level: "standard" });
    const def = run.section.distractions[0], object = run.section.obstacles.find(o => o.id === def.objectId)!;
    run.ghost.x = object.x; run.ghost.z = object.z;
    const [a, b] = run.detectives;
    a.x = object.x; a.z = object.z; a.mode = "pursue";
    b.x = object.x; b.z = object.z; b.mode = "patrol";
    activate(run, def.id);
    a.mode = "search";
    expect(distractionStimuli(run, a.id)).toEqual([]);
    expect(distractionStimuli(run, b.id)).toHaveLength(1);
    expect(distractionStimuli(run, b.id)).toEqual([]);
  });
});
