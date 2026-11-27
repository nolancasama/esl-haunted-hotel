import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { getEscape } from "../../game/escape/session";
import { rt } from "../../game/runtime";
import { fitDistance, followTarget, poseFor } from "./framing";

/**
 * Fixed elevated three-quarter view per section: the whole room is framed (patrols, cover and
 * the exit always on screen) and the look-at point leans gently toward the ghost. No manual
 * camera controls. A new section snaps the camera (the fade hides the cut).
 */
export function EscapeCamera() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const state = useRef({ section: "", target: new THREE.Vector3(), distance: 0, aspect: 0 });
  useFrame((_, dt) => {
    const run = getEscape().run;
    if (!run) return;
    const s = state.current;
    const aspect = size.width / Math.max(1, size.height);
    const fresh = s.section !== run.section.id;
    // Short screens (phones in landscape) frame ~70% of the room and follow the ghost instead.
    const zoomed = size.height < 500;
    if (fresh || Math.abs(aspect - s.aspect) > 1e-3) {
      s.distance = fitDistance(run.section, aspect, camera.fov) * (zoomed ? 0.7 : 1);
      s.aspect = aspect;
    }
    const goal = followTarget(run.section, run.ghost, zoomed);
    const k = fresh ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 2.2);
    s.target.x += (goal.x - s.target.x) * k;
    s.target.z += (goal.z - s.target.z) * k;
    s.section = run.section.id;
    const pose = poseFor(run.section, s.distance, { x: s.target.x, z: s.target.z });
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.near = 0.5;
    camera.far = s.distance * 2.5 + 20;
    camera.updateProjectionMatrix();
    // Shared camera pose (footstep panning, wall fading helpers elsewhere read this).
    rt.camera.pos.x = camera.position.x; rt.camera.pos.y = camera.position.y; rt.camera.pos.z = camera.position.z;
    rt.camera.target.x = pose.target.x; rt.camera.target.y = 0; rt.camera.target.z = pose.target.z;
  }, -5);
  return null;
}
