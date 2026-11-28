import { describe, expect, it } from "vitest";
import {
  createDetective, stepDetective, INVESTIGATE_TURN_RATE, PATROL_TURN_RATE,
  PURSUE_TURN_RATE, SEARCH_TURN_RATE, SUSPICIOUS_TURN_RATE
} from "./detective";
import { perceive } from "./perception";
import { activate, createRun, moveTo, restartSection, step, takeEvents } from "./run";
import { LIBRARY_SECTIONS } from "./sections/library";
import type { DetectiveMode, DetectiveView, EscapeSection, Stimulus } from "./types";
import { inVisionCone, sightRange } from "./vision";

const DEG = Math.PI / 180;
const DT = 0.05;
const angularDistance = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function fixture(): DetectiveView {
  const section: EscapeSection = {
    id: "test", area: "test", index: 1, title: { en: "Test", ja: "Test" }, size: { w: 24, d: 20 },
    walls: [], obstacles: [], hides: [],
    distractions: [
      { id: "bell", objectId: "bell", kind: "bell", activationRange: 1.5, soundRadius: 9, duration: 0.4, priority: 1, cooldown: 2, uses: null, response: "investigate", stand: { x: 1, z: 1 } },
      { id: "radio", objectId: "radio", kind: "radio", activationRange: 1.5, soundRadius: 9, duration: 0.4, priority: 2, cooldown: 2, uses: null, response: "glance", stand: { x: 2, z: 2 } }
    ],
    patrols: [{ detectiveId: "A", loop: [{ x: 0, z: 0 }, { x: 4, z: 0, pause: 1, look: [0, Math.PI] }, { x: 4, z: 4 }] }],
    entrance: { x: -12, z: 0, side: "left" }, exit: { x: 12, z: 0, side: "right", width: 2 },
    camera: { pitch: 50, target: { x: 0, z: 0 }, follow: { x: 1, z: 1 }, width: 24 },
    tutorials: [], theme: "test",
    detection: { range: 7, halfAngle: 40 * Math.PI / 180, fillTime: 1.8, drain: 0.5, suspiciousThreshold: 0.35, pursuitLoss: 1.2, searchDuration: 4 }
  };
  return { section, self: createDetective(section, section.patrols[0], 123), time: 0, stimuli: [] };
}

function advance(view: DetectiveView, seconds: number, stimuli: Stimulus[] = []): void {
  for (let i = 0; i < Math.round(seconds / 0.05); i++) {
    view.time += 0.05; view.stimuli = stimuli;
    stepDetective(view, 0.05);
  }
}

describe("Escape evidence-only detectives", () => {
  it("patrols at 1.5m/s, pauses with seeded +/-10% jitter and scripted looks", () => {
    const view = fixture();
    advance(view, 1);
    expect(view.self.x).toBeCloseTo(1.5);
    advance(view, 1.65);
    expect(view.self.mode).toBe("pause");
    expect(view.self.pauseDuration).toBeGreaterThanOrEqual(0.9);
    expect(view.self.pauseDuration).toBeLessThanOrEqual(1.1);
    expect(view.self.yaw).toBeCloseTo(Math.PI / 2);
    advance(view, 1.1);
    expect(view.self.yaw).toBeCloseTo(0, 2);
    expect(view.self.mode).toBe("pause");
    advance(view, 2.15);
    expect(view.self.yaw).toBe(Math.PI);
    expect(view.self.mode).toBe("patrol");
    expect(view.self.patrolIndex).toBe(2);
  });

  it("fills at the four-metre tuning, stops suspicious, then pursues at one", () => {
    const view = fixture();
    const sight: Stimulus[] = [{ kind: "sight", x: 4, z: 0, strength: 1 }];
    advance(view, 0.05, sight);
    expect(view.self.meter).toBeCloseTo(0.05 / 1.8);
    advance(view, 0.7, sight);
    expect(view.self.mode).toBe("suspicious");
    const stopped = { x: view.self.x, z: view.self.z };
    advance(view, 0.1, sight);
    expect(view.self.x).toBe(stopped.x);
    expect(view.self.z).toBe(stopped.z);
    advance(view, 1, sight);
    expect(view.self.mode).toBe("pursue");
    const before = view.self.x;
    advance(view, 0.05, sight);
    expect(view.self.x - before).toBeCloseTo(3.1 * 0.05);
  });

  it("drains unseen at 0.5/s and noise turns and advances a few steps", () => {
    const view = fixture();
    view.self.meter = 0.6;
    advance(view, 0.05, [{ kind: "noise", x: -4, z: 0, loudness: 3.5 }]);
    advance(view, 0.15);
    expect(view.self.mode).toBe("suspicious");
    expect(view.self.x).toBe(0);
    expect(angularDistance(view.self.yaw, Math.PI / 2)).toBeCloseTo(24 * DEG);
    expect(view.self.meter).toBeCloseTo(0.5);
    advance(view, 1.25);
    expect(view.self.x).toBe(0);
    advance(view, 0.55);
    expect(view.self.x).toBeLessThan(-0.3);
    expect(view.self.yaw).toBeCloseTo(-Math.PI / 2);
    advance(view, 1.65);
    expect(view.self.mode).toBe("return");
    expect(view.self.x).toBeCloseTo(-2, 1);
    expect(view.self.meter).toBe(0);
  });

  it("holds suspicion for 2.5 seconds after the last sight", () => {
    const view = fixture();
    const sight: Stimulus[] = [{ kind: "sight", x: 4, z: 0, strength: 1 }];
    advance(view, 1.2, sight);
    expect(view.self.mode).toBe("suspicious");
    advance(view, 2.45);
    expect(view.self.mode).toBe("suspicious");
    advance(view, 0.05);
    expect(view.self.mode).toBe("return");
  });

  it("loses pursuit at 1.2s, searches the last seen point for four seconds, then returns", () => {
    const view = fixture();
    view.self.mode = "pursue"; view.self.meter = 1;
    view.self.lastSeen = { x: 0, z: 0 }; view.self.target = { x: 0, z: 0 };
    advance(view, 1.15);
    expect(view.self.mode).toBe("pursue");
    advance(view, 0.05);
    expect(view.self.mode).toBe("search");
    advance(view, 1.2);
    expect(view.self.mode).toBe("search");
    expect(view.self.yaw).toBeCloseTo(Math.PI / 2 - 70 * DEG);
    advance(view, 2.05);
    expect(view.self.yaw).toBeGreaterThan(Math.PI / 2 + 60 * DEG);
    advance(view, 0.8);
    expect(view.self.mode).toBe("search");
    advance(view, 0.05);
    expect(view.self.mode).toBe("return");
    advance(view, 0.05);
    expect(view.self.mode).toBe("patrol");
  });

  it("follows new seen evidence during pursuit, including a zero-strength LOS update", () => {
    const view = fixture();
    view.self.mode = "pursue"; view.self.meter = 1;
    advance(view, 0.05, [{ kind: "sight", x: -4, z: 0, strength: 0 }]);
    expect(view.self.lastSeen).toEqual({ x: -4, z: 0 });
    expect(view.self.target).toEqual({ x: -4, z: 0 });
    expect(view.self.x).toBe(0);
    expect(angularDistance(view.self.yaw, Math.PI / 2)).toBeCloseTo(PURSUE_TURN_RATE * DT);
    expect(view.self.meter).toBeCloseTo(0.975);
    expect(view.self.unseen).toBe(0);
  });

  it("prioritizes pursuit, then the highest distraction, then noise", () => {
    const view = fixture();
    const stimuli: Stimulus[] = [
      { kind: "noise", x: -5, z: 0, loudness: 3.5 },
      { kind: "distraction", id: "bell", x: 1, z: 1, priority: 1 },
      { kind: "distraction", id: "radio", x: 2, z: 2, priority: 2 }
    ];
    advance(view, 0.05, stimuli);
    expect(view.self.mode).toBe("investigate");
    expect(view.self.distractionId).toBe("radio");
    expect(view.self.x).toBe(0); // glance only
    view.self.mode = "pursue"; view.self.meter = 1;
    advance(view, 0.05, [...stimuli, { kind: "sight", x: 3, z: 0, strength: 1 }]);
    expect(view.self.mode).toBe("pursue");
    expect(view.self.target).toEqual({ x: 3, z: 0 });
  });

  it("investigates at 1.9m/s, inspects, returns, and can hear a later activation", () => {
    const view = fixture();
    advance(view, 0.05, [{ kind: "distraction", id: "bell", token: "bell:1", x: 1, z: 1, priority: 1 }]);
    expect(Math.hypot(view.self.x, view.self.z)).toBe(0);
    advance(view, 0.4);
    expect(view.self.yaw).toBe(Math.PI / 2);
    expect(view.self.x).toBe(0);
    advance(view, 0.4);
    expect(view.self.yaw).toBeCloseTo(Math.PI / 4);
    expect(view.self.x).toBe(0);
    advance(view, 0.05);
    expect(Math.hypot(view.self.x, view.self.z)).toBeCloseTo(1.9 * DT);
    advance(view, 1.2);
    expect(view.self.mode).toBe("return");
    advance(view, 0.05, [{ kind: "distraction", id: "bell", token: "bell:2", x: 1, z: 1, priority: 1 }]);
    expect(view.self.mode).toBe("investigate");
    expect(view.self.handledDistractions).toEqual(["bell:1", "bell:2"]);
  });

  it("leaves an arrived hide check for run resolution, then honors the 1.5s stun", () => {
    const view = fixture();
    view.self.mode = "investigate"; view.self.checkingHide = "box";
    view.self.target = { x: 0, z: 0 };
    advance(view, 2);
    expect(view.self.checkingHide).toBe("box");
    expect(view.self.mode).toBe("investigate");
    view.self.checkingHide = null; view.self.stunned = 1.5; view.self.resumePursue = true;
    view.self.lastSeen = { x: 2, z: 0 };
    const position = { x: view.self.x, z: view.self.z };
    advance(view, 1.45);
    expect({ x: view.self.x, z: view.self.z }).toEqual(position);
    expect(view.self.mode).toBe("investigate");
    advance(view, 0.05);
    expect(view.self.mode).toBe("pursue");
    expect(view.self.resumePursue).toBe(false);
  });

  it("makes identical decisions for the same public view regardless of extra unseen truth", () => {
    const a = { ...fixture(), ghost: { x: -10, z: -8 } };
    const b = { ...fixture(), ghost: { x: 10, z: 8 } };
    const clues: Stimulus[] = [{ kind: "noise", x: -3.3, z: 1.2, loudness: 3.5 }];
    advance(a, 0.5, clues); advance(b, 0.5, clues);
    advance(a, 8); advance(b, 8);
    expect(a.self).toEqual(b.self);
  });

  it("JSON round-trips even idle priority and reproduces pause randomness", () => {
    const a = fixture();
    const b = JSON.parse(JSON.stringify(a)) as DetectiveView;
    expect(b).toEqual(a);
    advance(a, 4); advance(b, 4);
    expect(b).toEqual(a);
  });
});

describe("physical detective turning", () => {
  it.each([90, 180])("turns through a %i degree patrol corner in place", (angle) => {
    const view = fixture();
    const heading = angle * DEG;
    view.self.yaw = view.self.desiredYaw = 0;
    view.self.target = { x: 4 * Math.sin(heading), z: 4 * Math.cos(heading) };
    let seconds = 0;
    while (Math.hypot(view.self.x, view.self.z) < 1e-7 && seconds < 3) {
      advance(view, DT);
      seconds += DT;
    }
    expect(seconds).toBeGreaterThanOrEqual(angle / 90 * 0.8);
    expect(seconds).toBeLessThanOrEqual(angle / 90 * 1.2);
    expect(angularDistance(view.self.yaw, heading)).toBeCloseTo(0);
  });

  it("walks a sub-four-degree detour without changing heading", () => {
    const view = fixture();
    view.section.obstacles.push({
      id: "block", kind: "cabinet", x: 0, z: 2.5, w: 0.2, d: 0.2,
      rotY: 0, height: 1, blocksSight: true, blocksMove: true
    });
    view.self.yaw = view.self.desiredYaw = 0;
    view.self.target = { x: 0, z: 4 };
    view.self.path = [{ x: 0.01, z: 0.2 }, { x: 0, z: 1 }, { x: 0.6, z: 1.6 }, { x: 0.6, z: 3 }, view.self.target];
    advance(view, 0.2);
    expect(view.self.z).toBeCloseTo(0.3);
    expect(view.self.x).toBeGreaterThan(0);
    expect(view.self.yaw).toBe(0);
    expect(view.self.desiredYaw).toBe(0);
  });

  it("perceives a cone edge using the same post-turn yaw the renderer reads", () => {
    const view = fixture();
    view.self.yaw = view.self.desiredYaw = 0;
    const run = createRun({ sectionIndex: 1, seed: 1, level: "standard" });
    run.section = view.section;
    run.detectives = [view.self];
    Object.assign(run.ghost, { x: 4 * Math.sin(44 * DEG), z: 4 * Math.cos(44 * DEG) });
    expect(perceive(run, DT).stimuli.A).toEqual([]);
    advance(view, DT);
    expect(view.self.yaw).toBeCloseTo(4.5 * DEG);
    expect(inVisionCone(view.self, run.ghost)).toBe(true);
    expect(inVisionCone({ ...view.self, yaw: view.self.desiredYaw }, run.ghost)).toBe(false);
    expect(perceive(run, DT).stimuli.A).toEqual([
      { kind: "sight", x: run.ghost.x, z: run.ghost.z, strength: 1 }
    ]);
  });

  const rates: Record<DetectiveMode, number> = {
    patrol: PATROL_TURN_RATE, pause: PATROL_TURN_RATE, return: PATROL_TURN_RATE,
    investigate: INVESTIGATE_TURN_RATE, suspicious: SUSPICIOUS_TURN_RATE,
    search: SEARCH_TURN_RATE, pursue: PURSUE_TURN_RATE
  };
  it.each(LIBRARY_SECTIONS)("limits every turn in $title.en at the entrance and during a sprint", (section) => {
    for (const sprint of [false, true]) {
      const run = createRun({ sectionIndex: section.index, seed: 1, level: "standard" });
      if (sprint) expect(moveTo(run, section.exit, true).ok).toBe(true);
      let heardSprint = false;
      for (let tick = 0; tick < 120 / DT && run.status === "playing"; tick++) {
        const previous = run.detectives.map(({ yaw }) => yaw);
        step(run, DT);
        const events = takeEvents(run);
        heardSprint ||= events.some((event) => event.type === "noise");
        for (const [i, detective] of run.detectives.entries()) {
          expect(angularDistance(detective.yaw, previous[i]),
            `${detective.id} at ${run.time.toFixed(2)}s in ${detective.mode}`)
            .toBeLessThanOrEqual(rates[detective.mode] * DT + 1e-7);
        }
        // Capture freezes the simulation. Start again at the entrance to sample 120 active seconds.
        if (!sprint && run.status !== "playing") expect(restartSection(run).ok).toBe(true);
      }
      if (sprint) expect(heardSprint).toBe(true);
    }
  });
});

describe("detection ramp", () => {
  it.each(LIBRARY_SECTIONS)("fills in 1.0–1.5 seconds at 2, 4 and 6 m in $title.en", (section) => {
    for (const range of [2, 4, 6]) {
      const { section: openSection } = fixture();
      openSection.detection = section.detection;
      openSection.patrols[0].loop = [{ x: 0, z: 0, pause: 10, look: [0] }];
      const self = createDetective(openSection, openSection.patrols[0], 1);
      const run = createRun({ sectionIndex: section.index, seed: 1, level: "standard" });
      run.section = openSection;
      run.detectives = [self];
      Object.assign(run.ghost, { x: 0, z: range, moving: true, sprint: false });
      let tick = 0;
      while (self.meter < 1 && tick < 30) {
        tick++;
        const { stimuli } = perceive(run, DT);
        stepDetective({ section: openSection, self, time: tick * DT, stimuli: stimuli.A }, DT);
      }
      expect(self.meter, `${range} m`).toBe(1);
      expect(tick * DT, `${range} m`).toBeGreaterThanOrEqual(1);
      expect(tick * DT, `${range} m`).toBeLessThanOrEqual(1.5);
      if (range === 4) expect(tick * DT).toBeCloseTo(openSection.detection.fillTime, 1);
    }
  });
});

describe("investigating a haunt", () => {
  it("blocks repeat activations while active even with a shorter cooldown", () => {
    const run = createRun({ sectionIndex: 1, seed: 1, level: "standard" });
    const def = run.section.distractions[0];
    const object = run.section.obstacles.find((entry) => entry.id === def.objectId)!;
    def.cooldown = 0.1;
    run.detectives = [];
    Object.assign(run.ghost, { x: object.x, z: object.z });
    expect(activate(run, def.id).ok).toBe(true);
    step(run, 0.15);
    expect(run.distractions[def.id].cooldown).toBe(0);
    expect(run.distractions[def.id].remaining).toBeGreaterThan(0);
    expect(activate(run, def.id).ok).toBe(false);
    step(run, def.duration);
    expect(activate(run, def.id).ok).toBe(true);
  });

  it("faces the haunted object on arrival, then sweeps slowly for the full inspection", () => {
    const view = fixture();
    view.section.obstacles.push({ id: "bell", kind: "serviceBell", x: 1, z: 3, w: 0.2, d: 0.2, rotY: 0, height: 1, blocksSight: false, blocksMove: false });
    view.section.distractions[0].duration = 3;
    expect(sightRange(view.section, view.self)).toBe(7);
    advance(view, 0.05, [{ kind: "distraction", id: "bell", x: 1, z: 1, priority: 1, token: "bell:1" }]);
    expect(view.self.mode).toBe("investigate");
    expect(sightRange(view.section, view.self)).toBe(3.5);
    for (let tick = 0; tick < 100 && view.self.investigationPhase !== "inspect"; tick++) {
      const before = view.self.yaw;
      advance(view, DT);
      expect(angularDistance(view.self.yaw, before)).toBeLessThanOrEqual(INVESTIGATE_TURN_RATE * DT + 1e-7);
    }
    expect(view.self.investigationPhase).toBe("inspect");
    expect(Math.hypot(view.self.x - 1, view.self.z - 1)).toBeLessThan(0.1);
    // The bell is due +z of the stand point: yaw 0.
    expect(view.self.yaw).toBeCloseTo(0, 5);
    expect(view.self.inspectRemaining).toBe(3);
    const headings = [];
    for (let tick = 0; tick < 60; tick++) {
      const before = view.self.yaw;
      advance(view, DT);
      expect(angularDistance(view.self.yaw, before)).toBeLessThanOrEqual(45 * DEG * DT + 1e-7);
      headings.push(view.self.yaw);
      expect(view.self.mode).toBe("investigate");
    }
    expect(Math.min(...headings)).toBeCloseTo(-30 * DEG);
    expect(Math.max(...headings)).toBeCloseTo(30 * DEG);
    advance(view, DT);
    expect(view.self.mode).toBe("return");
    expect(sightRange(view.section, view.self)).toBe(7);
  });
});
