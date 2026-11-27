import { boxCorners, distance, segmentBoxEntry } from "./geometry";
import type { Box, EscapeSection, Point } from "./types";

/** +z is forward at yaw zero; yaw/half-angle are radians. */
export function inVisionCone(observer: Point & { yaw: number }, target: Point, range = 7, halfAngle = 40 * Math.PI / 180): boolean {
  const length = distance(observer, target);
  if (length > range + 1e-9) return false;
  if (length < 1e-9) return true;
  return ((target.x - observer.x) * Math.sin(observer.yaw) + (target.z - observer.z) * Math.cos(observer.yaw)) / length >= Math.cos(halfAngle) - 1e-9;
}

/** While a detective investigates a haunt it is busy looking at it: its sight reaches half as far. */
export const DISTRACTED_RANGE = 0.5;

/** Sight range for this detective now. Perception and the drawn floor cone both use this. */
export function sightRange(section: EscapeSection, detective: { mode: string; distractionId: string | null }): number {
  return section.detection.range * (detective.mode === "investigate" && detective.distractionId ? DISTRACTED_RANGE : 1);
}

function sightBoxes(section: EscapeSection): Box[] {
  return [...section.walls, ...section.obstacles.filter((obstacle) => obstacle.blocksSight)];
}

export function hasLineOfSight(section: EscapeSection, from: Point, to: Point): boolean {
  return sightBoxes(section).every((box) => segmentBoxEntry(from, to, box) === null);
}

function relativeAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Fan polygon: observer first, then ordered clipped rays. No renderer/THREE dependency. */
export function visibilityPolygon(section: EscapeSection, observer: Point & { yaw: number }, range = section.detection.range, halfAngle = section.detection.halfAngle): Point[] {
  const boxes = sightBoxes(section);
  const angles: number[] = [];
  const count = Math.max(2, Math.ceil(halfAngle * 2 / (Math.PI / 180)));
  for (let i = 0; i <= count; i++) angles.push(-halfAngle + halfAngle * 2 * i / count);
  // Corner rays on either side retain narrow gaps and crisp silhouette edges.
  for (const box of boxes) for (const corner of boxCorners(box)) {
    const offset = relativeAngle(Math.atan2(corner.x - observer.x, corner.z - observer.z) - observer.yaw);
    for (const epsilon of [-1e-6, 0, 1e-6]) {
      const angle = offset + epsilon;
      if (angle > -halfAngle && angle < halfAngle) angles.push(angle);
    }
  }
  angles.sort((a, b) => a - b);
  const polygon: Point[] = [{ x: observer.x, z: observer.z }];
  let previous = -Infinity;
  for (const offset of angles) {
    if (offset - previous < 1e-10) continue;
    previous = offset;
    const dx = Math.sin(observer.yaw + offset);
    const dz = Math.cos(observer.yaw + offset);
    let length = range;
    if (Math.abs(dx) > 1e-9) length = Math.min(length, ((dx > 0 ? 1 : -1) * section.size.w / 2 - observer.x) / dx);
    if (Math.abs(dz) > 1e-9) length = Math.min(length, ((dz > 0 ? 1 : -1) * section.size.d / 2 - observer.z) / dz);
    length = Math.max(0, length);
    const target = { x: observer.x + dx * length, z: observer.z + dz * length };
    let fraction = 1;
    for (const box of boxes) {
      const entry = segmentBoxEntry(observer, target, box);
      if (entry !== null) fraction = Math.min(fraction, entry);
    }
    polygon.push({ x: observer.x + dx * length * fraction, z: observer.z + dz * length * fraction });
  }
  return polygon;
}
