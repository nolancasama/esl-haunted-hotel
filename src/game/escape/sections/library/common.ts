import type { Box, DetectionTuning, EscapeSection, Obstacle, Point, Side } from "../../types";

export const prop = (id: string, kind: string, x: number, z: number, w: number, d: number,
  height = 0.8, blocksSight = false, blocksMove = true): Obstacle =>
  ({ id, kind, x, z, w, d, height, blocksSight, blocksMove, rotY: 0 });

/** Wall centres sit outside the walkable room; gaps retain the exact door coordinate. */
export function roomWalls(w: number, d: number, doors: (Point & { side: Side; width?: number })[]): Box[] {
  const walls: Box[] = [];
  for (const side of ["left", "right", "top", "bottom"] as const) {
    const vertical = side === "left" || side === "right";
    const length = vertical ? d : w;
    const gaps = doors.filter((door) => door.side === side)
      .map((door) => ({ middle: vertical ? door.z : door.x, width: door.width ?? 1.8 }))
      .sort((a, b) => a.middle - b.middle);
    let start = -length / 2;
    const add = (end: number) => {
      if (end - start <= 0) return;
      walls.push({ id: `${side}-${walls.length}`, rotY: 0,
        x: vertical ? (side === "left" ? -w / 2 - 0.1 : w / 2 + 0.1) : (start + end) / 2,
        z: vertical ? (start + end) / 2 : (side === "top" ? -d / 2 - 0.1 : d / 2 + 0.1),
        w: vertical ? 0.2 : end - start, d: vertical ? end - start : 0.2 });
    };
    for (const gap of gaps) { add(gap.middle - gap.width / 2); start = gap.middle + gap.width / 2; }
    add(length / 2);
  }
  return walls;
}

export const detection = (range: number, fillTime: number): DetectionTuning => ({
  range, halfAngle: 40 * Math.PI / 180, fillTime, drain: 0.5,
  suspiciousThreshold: 0.35, pursuitLoss: 1.2, searchDuration: 4
});

export const camera = (width: number, pitch = 50): EscapeSection["camera"] => ({
  pitch, target: { x: 0, z: 0 }, follow: { x: 2, z: 1.5 }, width
});
