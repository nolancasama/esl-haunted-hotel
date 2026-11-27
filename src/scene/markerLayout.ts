/**
 * Keeps the preposition labels of one piece of furniture apart on screen and clear of the HUD.
 * Each label is anchored where its hiding place is ("on" above the top, "under" at the space
 * beneath, ...); when two anchors project close together, the labels are pushed apart along the
 * axis that needs the least movement, the higher hiding place staying above the lower one. A label
 * under a HUD panel (the clue card over a tall shelf) moves out from under it, and every label
 * stays on screen. Pure, so it is unit-tested.
 */
export interface LabelBox {
  id: string;
  /** Screen centre (CSS px, y down) and size. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** World height of the hiding place: breaks ties so "on" stays above "under". */
  worldY: number;
}

/** A screen rectangle labels must not cover (CSS px). */
export interface Obstacle {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function separateLabels(
  boxes: LabelBox[],
  opts: { gap?: number; obstacles?: Obstacle[]; width?: number; height?: number; iterations?: number } = {}
): Map<string, { dx: number; dy: number }> {
  const gap = opts.gap ?? 8;
  const obstacles = opts.obstacles ?? [];
  const pos = boxes.map((b) => ({ x: b.x, y: b.y }));
  const clamp = (i: number) => {
    const b = boxes[i];
    if (opts.width) pos[i].x = Math.min(opts.width - b.w / 2 - 4, Math.max(b.w / 2 + 4, pos[i].x));
    if (opts.height) pos[i].y = Math.min(opts.height - b.h / 2 - 4, Math.max(b.h / 2 + 4, pos[i].y));
  };
  for (let it = 0; it < (opts.iterations ?? 12); it++) {
    let moved = false;
    // Out from under the HUD: the whole way, along the shorter way out.
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      for (const o of obstacles) {
        const x0 = pos[i].x - b.w / 2;
        const x1 = pos[i].x + b.w / 2;
        const y0 = pos[i].y - b.h / 2;
        const y1 = pos[i].y + b.h / 2;
        if (x1 + gap <= o.x0 || x0 - gap >= o.x1 || y1 + gap <= o.y0 || y0 - gap >= o.y1) continue;
        const moves = [
          { dx: 0, dy: o.y1 + gap - y0 },
          { dx: 0, dy: o.y0 - gap - y1 },
          { dx: o.x1 + gap - x0, dy: 0 },
          { dx: o.x0 - gap - x1, dy: 0 }
        ].filter((m) => {
          // Never out through the edge of the screen.
          const nx = pos[i].x + m.dx;
          const ny = pos[i].y + m.dy;
          return (!opts.width || (nx - b.w / 2 >= 0 && nx + b.w / 2 <= opts.width)) && (!opts.height || (ny - b.h / 2 >= 0 && ny + b.h / 2 <= opts.height));
        });
        if (!moves.length) continue;
        const m = moves.reduce((a, c) => (Math.hypot(c.dx, c.dy) < Math.hypot(a.dx, a.dy) ? c : a));
        pos[i].x += m.dx;
        pos[i].y += m.dy;
        moved = true;
      }
      clamp(i);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const dx = pos[j].x - pos[i].x;
        const dy = pos[j].y - pos[i].y;
        const ox = (a.w + b.w) / 2 + gap - Math.abs(dx);
        const oy = (a.h + b.h) / 2 + gap - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (oy <= ox) {
          // Apart vertically: the higher hiding place goes up (screen y is down).
          const down = Math.abs(dy) > 0.5 ? Math.sign(dy) : b.worldY < a.worldY ? 1 : -1;
          pos[i].y -= (down * oy) / 2;
          pos[j].y += (down * oy) / 2;
        } else {
          const right = Math.abs(dx) > 0.5 ? Math.sign(dx) : 1;
          pos[i].x -= (right * ox) / 2;
          pos[j].x += (right * ox) / 2;
        }
        clamp(i);
        clamp(j);
      }
    }
    if (!moved) break;
  }
  return new Map(boxes.map((b, i) => [b.id, { dx: pos[i].x - b.x, dy: pos[i].y - b.y }]));
}
