import { describe, expect, it } from "vitest";
import { distance, fromBoxLocal, isWalkable, moveWithSlide, segmentBoxDistanceSquared, segmentBoxEntry } from "./geometry";
import type { Box, EscapeSection, Obstacle } from "./types";

function section(obstacles: Obstacle[] = [], walls: Box[] = []): EscapeSection {
  return { size: { w: 12, d: 12 }, walls, obstacles } as EscapeSection;
}
function obstacle(overrides: Partial<Obstacle> = {}): Obstacle {
  return { id: "box", kind: "arbitrary", x: 0, z: 0, w: 2, d: 2, rotY: 0, height: 2, blocksMove: true, blocksSight: true, ...overrides };
}

describe("Escape collision geometry", () => {
  it("uses exact circle clearance around corners and obeys movement flags", () => {
    const room = section([obstacle()]);
    expect(isWalkable(room, { x: 1.2, z: 1.2 })).toBe(false);
    expect(isWalkable(room, { x: 1.22, z: 1.22 })).toBe(true);
    expect(isWalkable(room, { x: 6.01, z: 0 })).toBe(false);
    room.obstacles[0].blocksMove = false;
    expect(isWalkable(room, { x: 0, z: 0 })).toBe(true);
  });

  it("slides along a wall while preserving its tangent movement", () => {
    const room = section([], [obstacle({ x: 0, w: 0.2, d: 10 })]);
    const position = moveWithSlide(room, { x: -1, z: -1 }, { x: 2, z: 2 });
    expect(position.x).toBeCloseTo(-0.4);
    expect(position.z).toBeCloseTo(1);
    expect(isWalkable(room, position)).toBe(true);
  });

  it("cannot tunnel through thin boxes even with a long movement command", () => {
    const room = section([obstacle({ w: 0.05, d: 8 })]);
    const position = moveWithSlide(room, { x: -4, z: 0 }, { x: 8, z: 0 });
    expect(position.x).toBeCloseTo(-0.325);
    expect(isWalkable(room, position)).toBe(true);
  });

  it("collides and slides in rotated box coordinates", () => {
    const box = obstacle({ w: 4, d: 0.4, rotY: Math.PI / 4 });
    const room = section([box]);
    const start = fromBoxLocal(box, { x: -1, z: -1 });
    const end = fromBoxLocal(box, { x: 1, z: 1 });
    const position = moveWithSlide(room, start, { x: end.x - start.x, z: end.z - start.z });
    expect(distance(position, fromBoxLocal(box, { x: 1, z: -0.5 }))).toBeLessThan(1e-7);
    expect(isWalkable(room, position)).toBe(true);
  });

  it("tests finite segments against rotated boxes and rounded circle corners", () => {
    const box = obstacle({ w: 4, d: 0.4, rotY: Math.PI / 4 });
    expect(segmentBoxEntry({ x: -3, z: 0 }, { x: 3, z: 0 }, box)).not.toBeNull();
    expect(segmentBoxEntry({ x: -3, z: -3 }, { x: -2, z: -2 }, box)).toBeNull();
    expect(segmentBoxEntry({ x: 0, z: 0 }, { x: 0, z: 0 }, box)).toBe(0);
    expect(segmentBoxDistanceSquared({ x: 1.22, z: 1.22 }, { x: 2, z: 2 }, obstacle())).toBeCloseTo(0.22 ** 2 * 2);
  });
});
