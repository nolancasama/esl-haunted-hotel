import { describe, expect, it } from "vitest";
import {
  EYE_HEIGHT,
  easeInOut,
  lookAroundPose,
  lookYaw,
  makeLookAround,
} from "./lookAround";
import { ROOMS, WALL_H } from "../world/rooms";

// The bedroom look-around as the director plays it: 0.4 m to the latch side of the door, 1.7 m in, facing north (-z).
const EYE = { x: -3.6, y: EYE_HEIGHT, z: -5.7 };
const look = makeLookAround(EYE, Math.PI, 10, 3.8);

describe("first-room look-around", () => {
  it("turns on the spot: the camera never leaves the player's eyes", () => {
    for (let t = 9; t <= 15; t += 0.25)
      expect(lookAroundPose(look, t).pos).toEqual(EYE);
  });

  it("looks left first, then sweeps steadily right, with gentle ends", () => {
    // Facing -z, the player's left is -x.
    expect(lookAroundPose(look, 10).target.x).toBeLessThan(EYE.x - 2);
    expect(lookAroundPose(look, 13.8).target.x).toBeGreaterThan(EYE.x + 2);
    let last = Infinity;
    for (let t = 10; t <= 13.8; t += 0.1) {
      const yaw = lookYaw(look, t);
      expect(yaw).toBeLessThanOrEqual(last + 1e-9);
      last = yaw;
    }
    // Holds still before and after, and starts/ends without a jolt.
    expect(lookYaw(look, 5)).toBe(look.from);
    expect(lookYaw(look, 20)).toBe(look.to);
    expect(easeInOut(0.02) - easeInOut(0)).toBeLessThan(0.002);
    expect(easeInOut(1) - easeInOut(0.98)).toBeLessThan(0.002);
    // Peak speed stays calm (under 1 rad/s).
    let peak = 0;
    for (let t = 10; t < 13.8; t += 0.05)
      peak = Math.max(
        peak,
        Math.abs(lookYaw(look, t + 0.05) - lookYaw(look, t)) / 0.05,
      );
    expect(peak).toBeLessThan(1);
  });

  it("keeps the open door leaf out of the picture", () => {
    // The bedroom door hangs at x = -4.8 on the wall z = -4 and opens 1.75 rad into the room: its leaf
    // (1.6 m) ends near (-5.08, -5.58). The widest screen (844x390) sees about 45 degrees either side.
    const hHalf = Math.atan(Math.tan((25 * Math.PI) / 180) * 2.2);
    const leaf = [0, 0.25, 0.5, 0.75, 1].map((k) => ({ x: -4.8 + Math.cos(-1.75) * 1.6 * k, z: -4 + Math.sin(-1.75) * 1.6 * k }));
    for (const p of leaf) {
      const yaw = Math.atan2(p.x - EYE.x, p.z - EYE.z);
      const off = Math.abs(Math.atan2(Math.sin(yaw - look.from), Math.cos(yaw - look.from)));
      expect(off).toBeGreaterThan(hHalf);
    }
  });

  it("keeps the top of the picture below the bedroom walls (there is no ceiling)", () => {
    const b = ROOMS.bedroom.bounds;
    const vHalf = (50 / 2) * (Math.PI / 180);
    // 1366x768 / 1024x600 (about 16:9) and the widest phone landscape (844x390).
    for (const aspect of [16 / 9, 2.2]) {
      const hHalf = Math.atan(Math.tan(vHalf) * aspect);
      for (let t = 10; t <= 13.8; t += 0.2) {
        const yaw = lookYaw(look, t);
        for (let s = -1; s <= 1; s += 0.1) {
          // A ray through the top edge of the screen at horizontal offset s, in camera space
          // (right, up, forward), tilted by the pitch.
          const p = look.pitch;
          const r = s * Math.tan(hHalf);
          const u = Math.tan(vHalf) * Math.cos(p) + Math.sin(p);
          const f = -Math.tan(vHalf) * Math.sin(p) + Math.cos(p);
          const off = Math.atan2(r, f);
          const up = Math.atan2(u, Math.hypot(r, f));
          // Screen-right is the turning direction (a smaller yaw).
          const dirYaw = yaw - off;
          const dx = Math.sin(dirYaw);
          const dz = Math.cos(dirYaw);
          const tx =
            dx > 0
              ? (b.x1 - EYE.x) / dx
              : dx < 0
                ? (b.x0 - EYE.x) / dx
                : Infinity;
          const tz =
            dz > 0
              ? (b.z1 - EYE.z) / dz
              : dz < 0
                ? (b.z0 - EYE.z) / dz
                : Infinity;
          const dist = Math.min(tx, tz);
          expect(EYE.y + Math.tan(up) * dist).toBeLessThan(WALL_H - 0.05);
        }
      }
    }
  });
});
