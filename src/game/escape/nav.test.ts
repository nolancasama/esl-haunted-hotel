import { describe, expect, it } from "vitest";
import { isWalkable } from "./geometry";
import { canWalkSegment, findPath, NAV_CELL } from "./nav";
import type { EscapeSection, Obstacle, Point } from "./types";

function obstacle(overrides: Partial<Obstacle> = {}): Obstacle {
  return { id: "box", kind: "arbitrary", x: 0, z: 0, w: 2, d: 4, rotY: 0, height: 2, blocksMove: true, blocksSight: true, ...overrides };
}
function section(obstacles: Obstacle[] = []): EscapeSection {
  return { id: "nav", size: { w: 10, d: 10 }, walls: [], obstacles } as unknown as EscapeSection;
}
function safePath(room: EscapeSection, from: Point, path: Point[], radius = 0.3): void {
  let previous = from;
  for (const point of path) {
    expect(isWalkable(room, point, radius)).toBe(true);
    expect(canWalkSegment(room, previous, point, radius)).toBe(true);
    previous = point;
  }
}

describe("Escape navigation", () => {
  it("uses quarter-metre grid paths and preserves precise clear destinations", () => {
    expect(NAV_CELL).toBe(0.25);
    const room = section([obstacle()]);
    const start = { x: -3, z: 0 };
    const destination = { x: 3.03, z: 0.07 };
    const path = findPath(room, start, destination)!;
    expect(path).not.toBeNull();
    expect(path.length).toBeGreaterThan(1);
    expect(path[path.length - 1]).toEqual(destination);
    safePath(room, start, path);
  });

  it("takes a direct clear segment without unnecessary waypoints", () => {
    expect(findPath(section(), { x: -2, z: -2 }, { x: 2, z: 2 })).toEqual([{ x: 2, z: 2 }]);
  });

  it("routes around rotated objects with body clearance", () => {
    const room = section([obstacle({ rotY: Math.PI / 5 })]);
    const start = { x: -4, z: 0 };
    const path = findPath(room, start, { x: 4, z: 0 }, 0.4)!;
    expect(path).not.toBeNull();
    safePath(room, start, path, 0.4);
  });

  it("rejects blocked targets and disconnected routes", () => {
    expect(findPath(section([obstacle()]), { x: -3, z: 0 }, { x: 0, z: 0 })).toBeNull();
    const room = section([obstacle({ d: 10 })]);
    expect(findPath(room, { x: -3, z: 0 }, { x: 3, z: 0 })).toBeNull();
  });

  it("respects radius in narrow gaps and does not cut rounded corners", () => {
    const room = section([obstacle({ x: -2.65, w: 4.7, d: 10 }), obstacle({ x: 2.65, w: 4.7, d: 10 })]);
    expect(findPath(room, { x: 0, z: -4 }, { x: 0, z: 4 }, 0.29)).not.toBeNull();
    expect(findPath(room, { x: 0, z: -4 }, { x: 0, z: 4 }, 0.31)).toBeNull();
    expect(canWalkSegment(section([obstacle({ d: 2 })]), { x: -2, z: 1.1 }, { x: 2, z: 1.1 })).toBe(false);
  });

  it("rebuilds changed geometry and gives the same route after JSON reload", () => {
    const room = section([obstacle()]);
    const start = { x: -3, z: 0 };
    const destination = { x: 3, z: 0 };
    const path = findPath(room, start, destination);
    expect(findPath(JSON.parse(JSON.stringify(room)), start, destination)).toEqual(path);
    room.obstacles[0].d = 10;
    expect(findPath(room, start, destination)).toBeNull();
  });
});
