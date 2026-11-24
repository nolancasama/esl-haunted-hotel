import type { Vec3 } from "../types";

/**
 * The first room's look-around: the camera stands at the player's eyes and turns slowly from
 * left to right, like a child taking in the room from the doorway. It only turns on the spot
 * (never orbits or travels), and the pitch stays a little down so the top of the view stays
 * below the far walls (the cutaway hotel has no ceiling).
 */
export interface LookAround {
  eye: Vec3;
  /** Heading at the start and the end of the turn (yaw = atan2(dx, dz), as the player's). */
  from: number;
  to: number;
  /** Radians, negative = looking down. */
  pitch: number;
  /** rt.time the turn starts (the camera holds `from` until then) and its length in seconds. */
  t0: number;
  dur: number;
}

/** Eye height above the floor for the look-around (the player figure's eyes are about 1.06 m). */
export const EYE_HEIGHT = 1.15;
/** Half the turn, either side of straight into the room. */
export const LOOK_SPREAD = 0.85;
export const LOOK_PITCH = -0.24;

/** Ease in and out: no jolt at either end of the turn. */
export function easeInOut(k: number): number {
  const t = Math.min(1, Math.max(0, k));
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

export function lookYaw(look: LookAround, time: number): number {
  const k = look.dur > 0 ? (time - look.t0) / look.dur : 1;
  return look.from + (look.to - look.from) * easeInOut(k);
}

/** Where the camera is and the point it looks at, at `time`. */
export function lookAroundPose(look: LookAround, time: number, reach = 4): { pos: Vec3; target: Vec3 } {
  const yaw = lookYaw(look, time);
  const flat = Math.cos(look.pitch) * reach;
  return {
    pos: { ...look.eye },
    target: { x: look.eye.x + Math.sin(yaw) * flat, y: look.eye.y + Math.sin(look.pitch) * reach, z: look.eye.z + Math.cos(yaw) * flat }
  };
}

/** A look-around from `eye`, facing `into` (the heading straight into the room): left first, then right. */
export function makeLookAround(eye: Vec3, into: number, t0: number, dur: number): LookAround {
  // Facing `into`, the player's left is a larger yaw (yaw π faces -z; π + a looks towards -x).
  return { eye, from: into + LOOK_SPREAD, to: into - LOOK_SPREAD, pitch: LOOK_PITCH, t0, dur };
}
