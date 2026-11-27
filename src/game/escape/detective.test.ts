import { describe, expect, it } from "vitest";
import { createDetective, stepDetective } from "./detective";
import type { DetectiveView, EscapeSection, Stimulus } from "./types";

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
    advance(view, 1.7);
    expect(view.self.mode).toBe("pause");
    expect(view.self.pauseDuration).toBeGreaterThanOrEqual(0.9);
    expect(view.self.pauseDuration).toBeLessThanOrEqual(1.1);
    advance(view, 0.55);
    expect(view.self.yaw).toBe(Math.PI);
    advance(view, 0.6);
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
    advance(view, 0.2, [{ kind: "noise", x: -4, z: 0, loudness: 3.5 }]);
    expect(view.self.mode).toBe("suspicious");
    expect(view.self.x).toBeLessThan(0);
    expect(view.self.yaw).toBeCloseTo(-Math.PI / 2);
    expect(view.self.meter).toBeCloseTo(0.5);
    advance(view, 2.2);
    expect(view.self.mode).toBe("return");
    expect(view.self.meter).toBe(0);
  });

  it("loses pursuit at 1.2s, searches the last seen point for four seconds, then returns", () => {
    const view = fixture();
    view.self.mode = "pursue"; view.self.meter = 1;
    view.self.lastSeen = { x: 0, z: 0 }; view.self.target = { x: 0, z: 0 };
    advance(view, 1.15);
    expect(view.self.mode).toBe("pursue");
    advance(view, 0.05);
    expect(view.self.mode).toBe("search");
    advance(view, 3.9);
    expect(view.self.mode).toBe("search");
    advance(view, 0.1);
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
    expect(view.self.x).toBeCloseTo(-3.1 * 0.05);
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
    expect(Math.hypot(view.self.x, view.self.z)).toBeCloseTo(1.9 * 0.05);
    advance(view, 1.1);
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

describe("investigating a haunt", () => {
  it("faces the haunted object on arrival and sees only half as far meanwhile", async () => {
    const { sightRange } = await import("./vision");
    const view = fixture();
    view.section.obstacles.push({ id: "bell", kind: "serviceBell", x: 1, z: 3, w: 0.2, d: 0.2, rotY: 0, height: 1, blocksSight: false, blocksMove: false });
    view.section.distractions[0].duration = 3;
    expect(sightRange(view.section, view.self)).toBe(7);
    advance(view, 0.05, [{ kind: "distraction", id: "bell", x: 1, z: 1, priority: 1, token: "bell:1" }]);
    expect(view.self.mode).toBe("investigate");
    expect(sightRange(view.section, view.self)).toBe(3.5);
    advance(view, 2);
    expect(Math.hypot(view.self.x - 1, view.self.z - 1)).toBeLessThan(0.1);
    // The bell is due +z of the stand point: yaw 0.
    expect(view.self.yaw).toBeCloseTo(0, 5);
    advance(view, 3);
    expect(view.self.mode).not.toBe("investigate");
    expect(sightRange(view.section, view.self)).toBe(7);
  });
});
