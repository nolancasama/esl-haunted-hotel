import { describe, expect, it } from "vitest";
import { distance } from "./geometry";
import { hasLineOfSight, inVisionCone, visibilityPolygon } from "./vision";
import type { Box, EscapeSection, Obstacle } from "./types";

function obstacle(overrides: Partial<Obstacle> = {}): Obstacle {
  return { id: "box", kind: "arbitrary", x: 0, z: 2, w: 4, d: 1, rotY: 0, height: 2, blocksMove: true, blocksSight: true, ...overrides };
}
function section(obstacles: Obstacle[] = [], walls: Box[] = []): EscapeSection {
  return { size: { w: 20, d: 20 }, walls, obstacles, detection: { range: 7.5, halfAngle: 40 * Math.PI / 180 } } as EscapeSection;
}

describe("Escape sight and floor visibility", () => {
  it("uses a 40-degree half cone with configurable section range", () => {
    const observer = { x: 0, z: 0, yaw: 0 };
    expect(inVisionCone(observer, { x: 0, z: 7 }, 7)).toBe(true);
    expect(inVisionCone(observer, { x: 0, z: 7.01 }, 7)).toBe(false);
    expect(inVisionCone(observer, { x: Math.sin(40 * Math.PI / 180) * 5, z: Math.cos(40 * Math.PI / 180) * 5 })).toBe(true);
    expect(inVisionCone(observer, { x: 4, z: 3 })).toBe(false);
    expect(inVisionCone({ ...observer, yaw: Math.PI / 2 }, { x: 7.5, z: 0 }, 7.5)).toBe(true);
    expect(inVisionCone(observer, observer)).toBe(true);
  });

  it("blocks LOS with walls and flagged tall obstacles; low furniture stays transparent", () => {
    const from = { x: 0, z: 0 };
    const to = { x: 0, z: 4 };
    expect(hasLineOfSight(section([obstacle()]), from, to)).toBe(false);
    expect(hasLineOfSight(section([obstacle({ height: 0.8, blocksSight: false })]), from, to)).toBe(true);
    expect(hasLineOfSight(section([], [obstacle({ rotY: Math.PI / 4 })]), from, to)).toBe(false);
    expect(hasLineOfSight(section([obstacle({ blocksMove: false })]), from, to)).toBe(false);
  });

  it("provides a fan with unclipped arc endpoints at the section range", () => {
    const room = section();
    const observer = { x: 0, z: 0, yaw: 0 };
    const polygon = visibilityPolygon(room, observer);
    expect(polygon[0]).toEqual({ x: 0, z: 0 });
    expect(polygon.length).toBeGreaterThan(40);
    for (const point of polygon.slice(1)) {
      expect(distance(observer, point)).toBeCloseTo(7.5);
      expect(inVisionCone(observer, point, 7.5)).toBe(true);
    }
    expect(polygon[1].x).toBeLessThan(0);
    expect(polygon[polygon.length - 1].x).toBeGreaterThan(0);
  });

  it("clips rays to blocker faces and never fills the occluded region", () => {
    const room = section([obstacle()]);
    const observer = { x: 0, z: 0, yaw: 0 };
    const polygon = visibilityPolygon(room, observer);
    expect(polygon.some((point) => Math.abs(point.x) < 1e-7 && Math.abs(point.z - 1.5) < 1e-7)).toBe(true);
    for (const point of polygon.slice(1)) {
      expect(point.z).toBeLessThanOrEqual(1.5 + 1e-7);
      expect(hasLineOfSight(room, observer, { x: point.x * 0.99999, z: point.z * 0.99999 })).toBe(true);
    }
    expect(visibilityPolygon(section([obstacle({ blocksSight: false })]), observer)).toEqual(visibilityPolygon(section(), observer));
  });

  it("clips the floor cone at room boundaries and handles rotated occluder edges", () => {
    const room = section([obstacle({ x: 1, z: 4, w: 2, d: 0.5, rotY: Math.PI / 4 })]);
    const observer = { x: 0, z: 0, yaw: 0 };
    const polygon = visibilityPolygon(room, observer, 20);
    for (const point of polygon.slice(1)) {
      expect(Math.abs(point.x)).toBeLessThanOrEqual(10 + 1e-7);
      expect(Math.abs(point.z)).toBeLessThanOrEqual(10 + 1e-7);
      expect(hasLineOfSight(room, observer, { x: point.x * 0.99999, z: point.z * 0.99999 })).toBe(true);
    }
    expect(polygon.some((point) => distance(observer, point) < 5)).toBe(true);
  });
});
