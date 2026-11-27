import * as THREE from "three";
import type { EscapeSection, Obstacle, Point } from "../../game/escape/types";

/**
 * Escape camera geometry, renderer-free so it can be unit tested.
 * The camera looks along -z (the top wall is the far wall), tilted down by the section's pitch.
 */

/** Wall height for the far and side walls; the camera-side (bottom) wall is a low cut-away. */
export const WALL_H = 3.0;
export const NEAR_WALL_H = 0.5;
/** Screen space the HUD may cover: the room is framed inside these NDC bounds. */
export const FRAME = { left: -0.96, right: 0.96, bottom: -0.92, top: 0.8 };

export interface CameraPose { position: THREE.Vector3; target: THREE.Vector3 }

export function poseFor(section: EscapeSection, distance: number, target: Point): CameraPose {
  const pitch = THREE.MathUtils.degToRad(section.camera.pitch);
  const t = new THREE.Vector3(target.x, 0, target.z);
  return { target: t, position: new THREE.Vector3(t.x, Math.sin(pitch) * distance, t.z + Math.cos(pitch) * distance) };
}

/** Points that must be on screen: the floor corners and the tops of the far wall's corners. */
function framePoints(section: EscapeSection): THREE.Vector3[] {
  const w = section.size.w / 2, d = section.size.d / 2;
  return [
    new THREE.Vector3(-w, 0, d), new THREE.Vector3(w, 0, d),
    new THREE.Vector3(-w, NEAR_WALL_H, d + 0.2), new THREE.Vector3(w, NEAR_WALL_H, d + 0.2),
    new THREE.Vector3(-w, WALL_H * 0.8, -d), new THREE.Vector3(w, WALL_H * 0.8, -d)
  ];
}

/** Room centre framed at this aspect: the shortest distance that fits every frame point. */
export function fitDistance(section: EscapeSection, aspect: number, fov = 50): number {
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 100);
  const points = framePoints(section);
  const fits = (distance: number) => {
    const pose = poseFor(section, distance, centreTarget(section));
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.updateMatrixWorld();
    return points.every((p) => {
      const v = p.clone().project(camera);
      return v.z < 1 && v.x >= FRAME.left && v.x <= FRAME.right && v.y >= FRAME.bottom && v.y <= FRAME.top;
    });
  };
  let lo = 4, hi = 60;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid; else lo = mid;
  }
  return hi;
}

/** The look-at point that centres the room on screen (the far wall's height pulls it back a little). */
export function centreTarget(section: EscapeSection): Point {
  return { x: section.camera.target.x, z: section.camera.target.z + 0.4 };
}

/** Gentle follow: the look-at point leans toward the ghost, clamped by the section's follow box. */
export function followTarget(section: EscapeSection, ghost: Point, zoomedIn: boolean): Point {
  const c = centreTarget(section);
  // Zoomed in (short screens), the view may travel across most of the room to keep up.
  const f = zoomedIn ? { x: section.size.w * 0.32, z: section.size.d * 0.3 } : section.camera.follow;
  const k = zoomedIn ? 0.85 : 0.25;
  return {
    x: c.x + THREE.MathUtils.clamp((ghost.x - c.x) * k, -f.x, f.x),
    z: c.z + THREE.MathUtils.clamp((ghost.z - c.z) * k, -f.z, f.z)
  };
}

const ray = new THREE.Ray();
const box = new THREE.Box3();
const hit = new THREE.Vector3();

/**
 * Does this obstacle cover `point` (at height y) as seen from the camera? A 3D ray-box test
 * against the obstacle's bounding box (turned boxes use their footprint as stored: rotY is 0
 * for every Library prop; a rotated prop would use its axis-aligned bound).
 */
export function covers(camera: THREE.Vector3, o: Obstacle, point: Point, y: number): boolean {
  const target = new THREE.Vector3(point.x, y, point.z);
  const dir = target.clone().sub(camera);
  const length = dir.length();
  ray.set(camera, dir.divideScalar(length));
  box.min.set(o.x - o.w / 2, 0, o.z - o.d / 2);
  box.max.set(o.x + o.w / 2, o.height, o.z + o.d / 2);
  if (box.containsPoint(target)) return false;
  const at = ray.intersectBox(box, hit);
  return Boolean(at) && camera.distanceTo(hit) < length - 0.05;
}
