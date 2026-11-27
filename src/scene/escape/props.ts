import * as THREE from "three";
import type { Obstacle } from "../../game/escape/types";
import { PartBuilder } from "../partBuilder";
import { C, books, underShadow } from "../models/common";

/**
 * Escape prop registry: one builder per obstacle `kind`, sized from the obstacle's own w/d/height
 * so what students see is exactly what blocks movement and sight in the simulation.
 * Builders work in a local frame: origin on the floor at the centre, length `L` along +x,
 * depth `D` along z, +z = the side facing the camera. Obstacles deeper than wide are built
 * along x and turned 90 degrees (`rotation`). New buildings add kinds here; systems never see them.
 */
export interface PropBuild {
  solid: THREE.BufferGeometry;
  glow: THREE.BufferGeometry | null;
  /** Local lamp-bulb positions, for additive glow sprites. */
  lamps: [number, number, number][];
}
export interface PropFrame { L: number; D: number; H: number; rotation: number; seed: number }
type Builder = (f: PropFrame, b: PartBuilder, g: PartBuilder, lamps: [number, number, number][]) => void;

/** Kinds drawn by the effects layer (they animate), not as static props. */
export const ANIMATED_KINDS = new Set(["serviceBell", "deskRadio", "looseBooks"]);

const WOOD = "#7a4a2e";
const WOOD_DARK = "#4f2d1b";
const WOOD_LIGHT = "#a8744c";
const GREEN_SHADE = "#2f8a5c";

function legs(b: PartBuilder, L: number, D: number, h: number, r = 0.045, inset = 0.1, color = WOOD_DARK) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(r, r * 0.8, h, sx * (L / 2 - inset), 0, sz * (D / 2 - inset), color, 8);
}

/** A green banker's lamp: brass base and stem, glowing shade underside. */
function bankerLamp(b: PartBuilder, g: PartBuilder, lamps: [number, number, number][], x: number, y: number, z: number) {
  b.cyl(0.07, 0.08, 0.025, x, y, z, C.brass, 10);
  b.cyl(0.012, 0.012, 0.26, x, y + 0.02, z, C.brass, 6);
  b.add(new THREE.CylinderGeometry(0.06, 0.07, 0.18, 12, 1, true, 0, Math.PI), GREEN_SHADE, [x, y + 0.3, z], [0, 0, Math.PI / 2]);
  g.add(new THREE.BoxGeometry(0.16, 0.012, 0.05), C.bulb, [x, y + 0.27, z]);
  lamps.push([x, y + 0.24, z]);
}

function openBook(b: PartBuilder, x: number, y: number, z: number, rot = 0, cover = "#8c2f45") {
  b.box(0.34, 0.02, 0.24, x, y, z, cover, rot);
  b.add(new THREE.BoxGeometry(0.15, 0.012, 0.21), C.linen, [x - Math.cos(rot) * 0.08, y + 0.026, z + Math.sin(rot) * 0.08], [0, rot, 0.06]);
  b.add(new THREE.BoxGeometry(0.15, 0.012, 0.21), C.linen, [x + Math.cos(rot) * 0.08, y + 0.026, z - Math.sin(rot) * 0.08], [0, rot, -0.06]);
}

const BUILDERS: Record<string, Builder> = {
  table(f, b, g, lamps) {
    const { L, D, H } = f;
    underShadow(b, L * 0.9, D * 0.9);
    b.box(L, 0.07, D, 0, H - 0.07, 0, WOOD);
    b.box(L - 0.16, 0.08, D - 0.16, 0, H - 0.15, 0, WOOD_DARK);
    legs(b, L, D, H - 0.07);
    if (L > 1.2) bankerLamp(b, g, lamps, L / 2 - 0.3, H, -D / 2 + 0.25);
    openBook(b, -0.2, H, 0.05, 0.25, "#3e6ea8");
  },
  readingTable(f, b, g, lamps) {
    const { L, D, H } = f;
    underShadow(b, L * 0.92, D * 0.9);
    b.box(L, 0.08, D, 0, H - 0.08, 0, WOOD);
    b.box(L + 0.04, 0.025, D + 0.04, 0, H - 0.1, 0, WOOD_DARK);
    // Trestle ends keep the space under the table open (the "under the table" hide).
    for (const sx of [-1, 1]) {
      b.box(0.08, H - 0.1, D * 0.7, sx * (L / 2 - 0.2), 0, 0, WOOD_DARK);
      b.box(0.12, 0.06, D * 0.86, sx * (L / 2 - 0.2), 0, 0, WOOD_DARK);
    }
    b.box(L - 0.5, 0.06, 0.06, 0, 0.25, 0, WOOD_DARK);
    for (const sx of [-0.25, 0.25]) bankerLamp(b, g, lamps, sx * L, H, 0);
    openBook(b, -0.12 * L, H, D * 0.22, -0.2, "#4f8a4a");
    openBook(b, 0.38 * L, H, -D * 0.2, 2.9, "#a83e3e");
  },
  readingDesk(f, b, g, lamps) {
    const { L, D, H } = f;
    underShadow(b, L * 0.9, D * 0.9);
    b.box(L, 0.06, D, 0, H - 0.06, 0, WOOD_LIGHT);
    // A slanted reading board along the back edge.
    b.add(new THREE.BoxGeometry(L * 0.8, 0.03, D * 0.45), WOOD, [0, H + 0.08, -D * 0.22], [-0.45, 0, 0]);
    legs(b, L, D, H - 0.06, 0.035, 0.07, WOOD);
    b.box(L - 0.14, 0.04, 0.04, 0, 0.18, -D / 2 + 0.07, WOOD);
    bankerLamp(b, g, lamps, L / 2 - 0.18, H, D / 2 - 0.2);
  },
  desk(f, b, g, lamps) {
    const { L, D, H } = f;
    underShadow(b, L * 0.9, D * 0.9);
    b.box(L, 0.06, D, 0, H - 0.06, 0, WOOD);
    // A drawer pedestal at one end, open knee space beside it.
    b.box(Math.min(0.5, L * 0.35), H - 0.06, D - 0.06, L / 2 - Math.min(0.25, L * 0.175) - 0.03, 0, 0, WOOD_DARK);
    for (const y of [0.15, 0.38, 0.6]) if (y < H - 0.15) b.box(0.08, 0.03, 0.02, L / 2 - Math.min(0.25, L * 0.175) - 0.03, y, D / 2 - 0.02, C.brass);
    for (const sz of [-1, 1]) b.cyl(0.035, 0.03, H - 0.06, -L / 2 + 0.07, 0, sz * (D / 2 - 0.07), WOOD_DARK, 8);
    if (L > 1.4) { bankerLamp(b, g, lamps, -L / 2 + 0.3, H, -D / 2 + 0.22); books(b, -0.25, 0.15, H, -D / 2 + 0.2, 0.22, 17 + f.seed, 0.22); }
  },
  chair(f, b) {
    const { L, D } = f;
    const seat = 0.46;
    underShadow(b, L * 0.8, D * 0.8);
    legs(b, L, D, seat, 0.03, 0.06);
    b.box(L, 0.06, D, 0, seat, 0, "#8c2f45");
    b.box(L, 0.04, 0.05, 0, seat + 0.06, -D / 2 + 0.03, WOOD);
    for (const sx of [-1, 1]) b.box(0.05, 0.5, 0.05, sx * (L / 2 - 0.03), seat + 0.06, -D / 2 + 0.03, WOOD);
    b.box(L - 0.06, 0.18, 0.04, 0, seat + 0.36, -D / 2 + 0.03, WOOD);
  },
  bench(f, b) {
    const { L, D, H } = f;
    underShadow(b, L * 0.9, D * 0.8);
    b.box(L, 0.07, D, 0, H - 0.07, 0, WOOD_LIGHT);
    for (const sx of [-1, 1]) b.box(0.07, H - 0.07, D * 0.8, sx * (L / 2 - 0.15), 0, 0, WOOD);
  },
  bookshelf(f, b) {
    const { L, D, H } = f;
    const shelves = Math.max(2, Math.round(H / 0.48));
    underShadow(b, L, D, "#100816");
    b.box(L, H - 0.06, 0.04, 0, 0, 0, WOOD_DARK);
    for (const sx of [-1, 1]) b.box(0.06, H - 0.06, D, sx * (L / 2 - 0.03), 0, 0, WOOD);
    b.box(L - 0.06, 0.1, D, 0, 0, 0, WOOD_DARK);
    const step = (H - 0.2) / shelves;
    for (let i = 0; i <= shelves; i++) b.box(L - 0.06, 0.035, D - 0.02, 0, 0.1 + i * step, 0, WOOD);
    // Books on both faces (library stacks are double-sided).
    for (let i = 0; i < shelves; i++) for (const side of [-1, 1]) {
      books(b, -L / 2 + 0.07, L / 2 - 0.07, 0.1 + i * step + 0.035, side * (D / 4 + 0.005), D / 2 - 0.08, f.seed * 31 + i * 7 + (side > 0 ? 3 : 0), Math.min(0.38, step - 0.06));
    }
    b.box(L + 0.08, 0.06, D + 0.06, 0, H - 0.06, 0, WOOD_DARK);
    // Brass row labels at the ends.
    for (const sx of [-1, 1]) b.box(0.012, 0.08, 0.14, sx * (L / 2 + 0.006), H * 0.72, 0, C.brass);
  },
  lowBookshelf(f, b) {
    BUILDERS.bookshelf(f, b, b, []);
  },
  cabinet(f, b) {
    // A card-catalogue cabinet: a grid of little drawers with brass pulls.
    const { L, D, H } = f;
    underShadow(b, L, D);
    b.box(L, 0.12, D, 0, 0, 0, WOOD_DARK);
    b.box(L, H - 0.18, D - 0.04, 0, 0.12, -0.02, WOOD);
    b.box(L + 0.06, 0.06, D + 0.04, 0, H - 0.06, 0, WOOD_DARK);
    const cols = Math.max(3, Math.round(L / 0.32)), rows = Math.max(4, Math.round((H - 0.3) / 0.22));
    const cw = (L - 0.1) / cols, rh = (H - 0.3) / rows;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const x = -L / 2 + 0.05 + cw * (c + 0.5), y = 0.15 + rh * r;
      b.box(cw - 0.03, rh - 0.03, 0.02, x, y + 0.015, D / 2 - 0.02, WOOD_LIGHT);
      b.box(0.06, 0.02, 0.02, x, y + rh * 0.45, D / 2, C.brass);
      b.box(0.07, 0.03, 0.005, x, y + rh * 0.68, D / 2 - 0.005, C.linen);
    }
  },
  receptionCounter(f, b, g, lamps) {
    const { L, D, H } = f;
    underShadow(b, L, D);
    // Tall front panel facing the room (+z), lower work surface behind it.
    b.box(L, 0.1, D, 0, 0, 0, WOOD_DARK);
    b.box(L, H - 0.16, 0.08, 0, 0.1, D / 2 - 0.04, WOOD);
    for (let i = 0; i < 5; i++) b.box(L / 5 - 0.12, H - 0.5, 0.02, -L / 2 + L / 10 + (L / 5) * i, 0.3, D / 2 + 0.005, WOOD_LIGHT);
    for (const sx of [-1, 1]) b.box(0.08, H - 0.16, D, sx * (L / 2 - 0.04), 0.1, 0, WOOD);
    b.box(0.08, H - 0.16, D, 0, 0.1, -D / 2 + 0.04, WOOD_DARK);
    // A full-depth top, so what stands on it (the service bell) is in plain view.
    b.box(L + 0.1, 0.07, D + 0.06, 0, H - 0.07, 0, WOOD_DARK);
    books(b, -L / 2 + 0.25, -L / 2 + 0.8, H, 0.15, 0.2, 5, 0.22);
    bankerLamp(b, g, lamps, -L / 4, H, -0.2);
    // Date stamp and a little card file on the top.
    b.box(0.08, 0.08, 0.08, L / 2 - 0.9, H, 0.2, "#2a2235");
    b.box(0.3, 0.12, 0.16, L / 2 - 1.3, H, 0.15, WOOD_LIGHT);
  },
  storageBox(f, b) {
    const { L, D, H } = f;
    const kraft = "#c08a52";
    underShadow(b, L, D);
    b.box(L, H - 0.02, D, 0, 0, 0, kraft);
    b.box(L + 0.01, 0.07, D + 0.01, 0, H * 0.55, 0, "#e3cf9c");
    // Open flaps, folded outward, so "in the box" reads at a glance.
    b.add(new THREE.BoxGeometry(L, 0.015, D * 0.42), "#b07a44", [0, H + 0.08, D / 2 + 0.12], [1.05, 0, 0]);
    b.add(new THREE.BoxGeometry(L, 0.015, D * 0.42), "#b07a44", [0, H + 0.08, -D / 2 - 0.12], [-1.05, 0, 0]);
    b.box(L * 0.4, 0.002, D * 0.4, 0, H - 0.015, 0, "#3a2416");
  },
  storageBasket(f, b) {
    const { L, D, H } = f;
    const r = Math.min(L, D) / 2;
    underShadow(b, L, D);
    // A solid wicker tub with a dark opening just under the rim (reads as "in", never see-through).
    b.add(new THREE.CylinderGeometry(r, r * 0.86, H, 18), "#c99b5e", [0, H / 2, 0], [0, 0, 0], [1, 1, D / L]);
    b.add(new THREE.CircleGeometry(r * 0.92, 18), "#3a2416", [0, H + 0.004, 0], [-Math.PI / 2, 0, 0], [1, D / L, 1], { flatAo: true });
    for (const y of [0.15, 0.4, 0.65]) if (y < 0.95) b.torus(r * (0.88 + y * 0.12), 0.018, [0, H * y, 0], [Math.PI / 2, 0, 0], "#9a6a38");
    b.torus(r, 0.03, [0, H, 0], [Math.PI / 2, 0, 0], "#8a5a2e");
  },
  windowSeat(f, b) {
    const { L, D, H } = f;
    underShadow(b, L, D);
    b.box(L, H - 0.12, D, 0, 0, 0, WOOD);
    b.box(L - 0.06, 0.12, D - 0.06, 0, H - 0.12, 0.02, "#3f5f9c");
    for (let i = 0; i < 3; i++) b.sphere(0.16, -L / 2 + 0.4 + i * (L - 0.8) / 2, H + 0.1, -D / 2 + 0.2, i % 2 ? "#d8a63c" : "#8c2f45", [1.2, 0.8, 0.55], 10);
  },
  librarySteps(f, b) {
    const { L, D, H } = f;
    underShadow(b, L, D);
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const h = (H / steps) * (i + 1);
      const depth = D * (1 - i / steps);
      b.box(L, 0.05, depth / steps + 0.02, 0, h - 0.05, D / 2 - depth + depth / steps / 2, WOOD_LIGHT);
    }
    for (const sx of [-1, 1]) b.box(0.05, H, D, sx * (L / 2 - 0.025), 0, 0, WOOD);
  }
};

function fallback(f: PropFrame, b: PartBuilder) {
  b.box(f.L, f.H, f.D, 0, 0, 0, WOOD);
}

/** Local geometry for one obstacle, already turned and moved to its world position. */
export function buildProp(o: Obstacle, seed: number): PropBuild | null {
  if (ANIMATED_KINDS.has(o.kind)) return null;
  const turned = o.d > o.w * 1.2;
  const frame: PropFrame = { L: turned ? o.d : o.w, D: turned ? o.w : o.d, H: o.height, rotation: (turned ? Math.PI / 2 : 0) + o.rotY, seed };
  const b = new PartBuilder(0.5);
  const g = new PartBuilder(0);
  const lamps: [number, number, number][] = [];
  (BUILDERS[o.kind] ?? fallback)(frame, b, g, lamps);
  const m = new THREE.Matrix4().makeRotationY(frame.rotation).setPosition(o.x, 0, o.z);
  const solid = b.build().applyMatrix4(m);
  const glow = g.empty ? null : g.build().applyMatrix4(m);
  const v = new THREE.Vector3();
  return { solid, glow, lamps: lamps.map(([x, y, z]) => v.set(x, y, z).applyMatrix4(m).toArray() as [number, number, number]) };
}

/** Tall props get their own mesh so they can fade when they cover the ghost or a detective. */
export function isFadeable(o: Obstacle): boolean {
  return o.blocksSight && o.height > 1.2;
}
