import type { Box, EscapeSection, Point } from "./types";

const EPSILON = 1e-9;

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/** Box-local axes match the actor convention: yaw zero faces +z. */
export function toBoxLocal(box: Box, point: Point): Point {
  const x = point.x - box.x;
  const z = point.z - box.z;
  const c = Math.cos(box.rotY);
  const s = Math.sin(box.rotY);
  return { x: c * x - s * z, z: s * x + c * z };
}

export function fromBoxLocal(box: Box, point: Point): Point {
  const c = Math.cos(box.rotY);
  const s = Math.sin(box.rotY);
  return { x: box.x + c * point.x + s * point.z, z: box.z - s * point.x + c * point.z };
}

export function boxCorners(box: Box): Point[] {
  return [
    { x: -box.w / 2, z: -box.d / 2 }, { x: box.w / 2, z: -box.d / 2 },
    { x: box.w / 2, z: box.d / 2 }, { x: -box.w / 2, z: box.d / 2 }
  ].map((point) => fromBoxLocal(box, point));
}

/** First intersection fraction, including endpoints; null means the segment misses. */
export function segmentBoxEntry(from: Point, to: Point, box: Box): number | null {
  const a = toBoxLocal(box, from);
  const b = toBoxLocal(box, to);
  let entry = 0;
  let exit = 1;
  for (const axis of ["x", "z"] as const) {
    const half = (axis === "x" ? box.w : box.d) / 2;
    const delta = b[axis] - a[axis];
    if (Math.abs(delta) < EPSILON) {
      if (a[axis] < -half || a[axis] > half) return null;
    } else {
      const first = (-half - a[axis]) / delta;
      const last = (half - a[axis]) / delta;
      entry = Math.max(entry, Math.min(first, last));
      exit = Math.min(exit, Math.max(first, last));
      if (entry > exit + EPSILON) return null;
    }
  }
  return entry;
}

export function pointBoxDistanceSquared(point: Point, box: Box): number {
  const local = toBoxLocal(box, point);
  const dx = Math.max(0, Math.abs(local.x) - box.w / 2);
  const dz = Math.max(0, Math.abs(local.z) - box.d / 2);
  return dx * dx + dz * dz;
}

function pointSegmentDistanceSquared(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = dx * dx + dz * dz;
  const t = length > EPSILON ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / length)) : 0;
  return (point.x - a.x - t * dx) ** 2 + (point.z - a.z - t * dz) ** 2;
}

/** Exact swept-circle clearance, including rounded rectangle corners. */
export function segmentBoxDistanceSquared(a: Point, b: Point, box: Box): number {
  if (segmentBoxEntry(a, b, box) !== null) return 0;
  return Math.min(pointBoxDistanceSquared(a, box), pointBoxDistanceSquared(b, box),
    ...boxCorners(box).map((corner) => pointSegmentDistanceSquared(corner, a, b)));
}

export function movementBoxes(section: EscapeSection): Box[] {
  return [...section.walls, ...section.obstacles.filter((box) => box.blocksMove)];
}

export function inBounds(section: EscapeSection, point: Point): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.z) &&
    Math.abs(point.x) <= section.size.w / 2 + EPSILON && Math.abs(point.z) <= section.size.d / 2 + EPSILON;
}

export function isWalkable(section: EscapeSection, point: Point, radius = 0.3): boolean {
  return inBounds(section, point) && movementBoxes(section).every((box) => pointBoxDistanceSquared(point, box) >= radius * radius - EPSILON);
}

function resolveCircle(point: Point, box: Box, radius: number): Point {
  const local = toBoxLocal(box, point);
  const nearest = { x: Math.max(-box.w / 2, Math.min(box.w / 2, local.x)), z: Math.max(-box.d / 2, Math.min(box.d / 2, local.z)) };
  const dx = local.x - nearest.x;
  const dz = local.z - nearest.z;
  const length = Math.hypot(dx, dz);
  if (length >= radius - EPSILON) return point;
  if (length > EPSILON) {
    return fromBoxLocal(box, { x: nearest.x + dx / length * radius, z: nearest.z + dz / length * radius });
  }
  const xDepth = box.w / 2 - Math.abs(local.x);
  const zDepth = box.d / 2 - Math.abs(local.z);
  if (xDepth < zDepth) local.x = (local.x < 0 ? -1 : 1) * (box.w / 2 + radius);
  else local.z = (local.z < 0 ? -1 : 1) * (box.d / 2 + radius);
  return fromBoxLocal(box, local);
}

/** Short substeps prevent tunnelling; normal push-out preserves tangent movement. */
export function moveWithSlide(section: EscapeSection, from: Point, delta: Point, radius = 0.3): Point {
  if (!Number.isFinite(delta.x) || !Number.isFinite(delta.z)) return { ...from };
  const boxes = movementBoxes(section);
  const count = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.z) / Math.max(0.025, radius * 0.4)));
  let point = { ...from };
  for (let step = 0; step < count; step++) {
    point.x += delta.x / count;
    point.z += delta.z / count;
    for (let pass = 0; pass < 6; pass++) {
      point.x = Math.max(-section.size.w / 2, Math.min(section.size.w / 2, point.x));
      point.z = Math.max(-section.size.d / 2, Math.min(section.size.d / 2, point.z));
      const before = point;
      for (const box of boxes) point = resolveCircle(point, box, radius);
      if (distance(before, point) < EPSILON) break;
    }
  }
  return point;
}
