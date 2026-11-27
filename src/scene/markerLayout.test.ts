import { describe, expect, it } from "vitest";
import { separateLabels, type LabelBox } from "./markerLayout";

const overlap = (a: LabelBox, b: LabelBox) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
const placed = (boxes: LabelBox[]) => {
  const off = separateLabels(boxes);
  return boxes.map((b) => ({ ...b, x: b.x + off.get(b.id)!.dx, y: b.y + off.get(b.id)!.dy }));
};

describe("preposition label layout", () => {
  it("leaves labels that do not touch exactly where they are", () => {
    const boxes = [
      { id: "on", x: 100, y: 100, w: 60, h: 40, worldY: 1 },
      { id: "under", x: 100, y: 300, w: 90, h: 40, worldY: 0.2 }
    ];
    const off = separateLabels(boxes);
    expect(off.get("on")).toEqual({ dx: 0, dy: 0 });
    expect(off.get("under")).toEqual({ dx: 0, dy: 0 });
  });

  it("separates overlapping labels and keeps the higher hiding place on top", () => {
    const out = placed([
      { id: "under", x: 200, y: 210, w: 90, h: 40, worldY: 0.2 },
      { id: "on", x: 205, y: 200, w: 60, h: 40, worldY: 0.9 },
      { id: "in", x: 195, y: 205, w: 50, h: 40, worldY: 0.5 }
    ]);
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(overlap(out[i], out[j])).toBe(false);
    const y = Object.fromEntries(out.map((b) => [b.id, b.y]));
    expect(y.on).toBeLessThan(y.under);
  });

  it("moves a label out from under a HUD panel and keeps it on screen", () => {
    const card = { x0: 270, y0: 10, x1: 830, y1: 95 };
    const boxes = [{ id: "on", x: 560, y: 70, w: 70, h: 44, worldY: 1.9 }, { id: "by", x: 980, y: 330, w: 70, h: 44, worldY: 0.6 }];
    const off = separateLabels(boxes, { obstacles: [card], width: 1024, height: 600 });
    const on = { ...boxes[0], y: boxes[0].y + off.get("on")!.dy, x: boxes[0].x + off.get("on")!.dx };
    expect(on.y - on.h / 2).toBeGreaterThanOrEqual(card.y1);
    expect(on.x).toBeCloseTo(560);
    const by = { ...boxes[1], x: boxes[1].x + off.get("by")!.dx };
    expect(by.x + by.w / 2).toBeLessThanOrEqual(1024);
  });

  it("separates labels at the very same point (higher one up)", () => {
    const out = placed([
      { id: "under", x: 50, y: 50, w: 80, h: 40, worldY: 0.1 },
      { id: "on", x: 50, y: 50, w: 60, h: 40, worldY: 0.8 }
    ]);
    expect(overlap(out[0], out[1])).toBe(false);
    expect(out[1].y).toBeLessThan(out[0].y);
  });
});
