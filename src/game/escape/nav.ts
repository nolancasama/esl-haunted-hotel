import { distance, inBounds, isWalkable, movementBoxes, segmentBoxDistanceSquared } from "./geometry";
import type { EscapeSection, Point } from "./types";

export const NAV_CELL = 0.25;
interface Node extends Point { edges: { to: number; cost: number }[] }
interface Grid { signature: string; nodes: Node[]; cells: Int32Array; nx: number; nz: number }
const grids = new WeakMap<EscapeSection, Map<number, Grid>>();

export function canWalkSegment(section: EscapeSection, a: Point, b: Point, radius = 0.3): boolean {
  return inBounds(section, a) && inBounds(section, b) && movementBoxes(section).every((box) =>
    segmentBoxDistanceSquared(a, b, box) >= radius * radius - 1e-9);
}

function getGrid(section: EscapeSection, radius: number): Grid {
  // Geometry is public serializable data and may be edited by a test/editor. No ID-only cache.
  const signature = JSON.stringify([section.size, movementBoxes(section)]);
  let radii = grids.get(section);
  if (!radii) { radii = new Map(); grids.set(section, radii); }
  const existing = radii.get(radius);
  if (existing?.signature === signature) return existing;
  const nx = Math.floor(section.size.w / NAV_CELL) + 1;
  const nz = Math.floor(section.size.d / NAV_CELL) + 1;
  const cells = new Int32Array(nx * nz).fill(-1);
  const nodes: Node[] = [];
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const point = { x: -section.size.w / 2 + ix * NAV_CELL, z: -section.size.d / 2 + iz * NAV_CELL };
    if (!isWalkable(section, point, radius)) continue;
    cells[iz * nx + ix] = nodes.length;
    nodes.push({ ...point, edges: [] });
  }
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const index = cells[iz * nx + ix];
    if (index < 0) continue;
    for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      if (ix + dx < 0 || ix + dx >= nx || iz + dz >= nz) continue;
      const other = cells[(iz + dz) * nx + ix + dx];
      if (other < 0 || !canWalkSegment(section, nodes[index], nodes[other], radius)) continue;
      const cost = Math.hypot(dx, dz) * NAV_CELL;
      nodes[index].edges.push({ to: other, cost });
      nodes[other].edges.push({ to: index, cost });
    }
  }
  const grid = { signature, nodes, cells, nx, nz };
  radii.set(radius, grid);
  return grid;
}

function connector(section: EscapeSection, grid: Grid, point: Point, radius: number): number {
  let best = -1;
  let closest = Infinity;
  const ix = Math.round((point.x + section.size.w / 2) / NAV_CELL);
  const iz = Math.round((point.z + section.size.d / 2) / NAV_CELL);
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    if (ix + dx < 0 || ix + dx >= grid.nx || iz + dz < 0 || iz + dz >= grid.nz) continue;
    const id = grid.cells[(iz + dz) * grid.nx + ix + dx];
    if (id < 0) continue;
    const length = distance(point, grid.nodes[id]);
    if (length >= closest || !canWalkSegment(section, point, grid.nodes[id], radius)) continue;
    closest = length;
    best = id;
  }
  return best;
}

/** 0.25 m A*, excluding the start, then string-pulled using swept-circle clearance. */
export function findPath(section: EscapeSection, start: Point, destination: Point, radius = 0.3): Point[] | null {
  if (!isWalkable(section, start, radius) || !isWalkable(section, destination, radius)) return null;
  if (canWalkSegment(section, start, destination, radius)) return [{ ...destination }];
  const grid = getGrid(section, radius);
  const first = connector(section, grid, start, radius);
  const goal = connector(section, grid, destination, radius);
  if (first < 0 || goal < 0) return null;
  const score = new Float64Array(grid.nodes.length).fill(Infinity);
  const previous = new Int32Array(grid.nodes.length).fill(-1);
  const closed = new Uint8Array(grid.nodes.length);
  const heap: { id: number; f: number }[] = [];
  const push = (id: number, f: number) => {
    let i = heap.length;
    heap.push({ id, f });
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].f <= f) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = { id, f };
  };
  const pop = () => {
    const id = heap[0].id;
    const last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      while (i * 2 + 1 < heap.length) {
        let child = i * 2 + 1;
        if (child + 1 < heap.length && heap[child + 1].f < heap[child].f) child++;
        if (heap[child].f >= last.f) break;
        heap[i] = heap[child];
        i = child;
      }
      heap[i] = last;
    }
    return id;
  };
  score[first] = 0;
  push(first, distance(grid.nodes[first], grid.nodes[goal]));
  while (heap.length) {
    const current = pop();
    if (closed[current]) continue;
    if (current === goal) break;
    closed[current] = 1;
    for (const edge of grid.nodes[current].edges) {
      const candidate = score[current] + edge.cost;
      if (closed[edge.to] || candidate >= score[edge.to]) continue;
      score[edge.to] = candidate;
      previous[edge.to] = current;
      push(edge.to, candidate + distance(grid.nodes[edge.to], grid.nodes[goal]));
    }
  }
  if (!Number.isFinite(score[goal])) return null;
  const route: Point[] = [];
  for (let id = goal; id >= 0; id = previous[id]) route.push({ x: grid.nodes[id].x, z: grid.nodes[id].z });
  route.reverse();
  route.push({ ...destination });
  const path: Point[] = [];
  let anchor = start;
  for (let from = 0; from < route.length;) {
    let next = from;
    for (let i = route.length - 1; i > from; i--) {
      if (canWalkSegment(section, anchor, route[i], radius)) { next = i; break; }
    }
    path.push(route[next]);
    anchor = route[next];
    from = next + 1;
  }
  return path;
}
