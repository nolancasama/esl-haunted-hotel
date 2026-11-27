import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GHOSTS } from "../../game/ghosts";
import { getEscape, onEscapeEvent } from "../../game/escape/session";
import type { Prep } from "../../game/escape/types";
import { rt } from "../../game/runtime";
import { GhostMesh, HAT_FLAT, newRig, setExpression, setOpacity, type GhostLook } from "../Ghosts";
import { ghostBody } from "../ghostModel";

/** The student's ghost in Escape (Sneaky: the masked one fits a stealth game). */
export const ESCAPE_GHOST = "sneaky" as const;

/** How the ghost sits in each kind of hiding place: [scale x, y, z], opacity, bob. */
const POSE: Record<Prep, { scale: [number, number, number]; opacity: number; bob: number }> = {
  // Shrunk into the box, eyes just over the rim.
  in: { scale: [0.62, 0.62, 0.62], opacity: 0.92, bob: 0.012 },
  // Squashed low under the table top.
  under: { scale: [0.72, 0.5, 0.72], opacity: 0.9, bob: 0 },
  // Curled up on top of the shelf.
  on: { scale: [0.66, 0.6, 0.66], opacity: 0.92, bob: 0.02 },
  // Tucked beside it, see-through (only "by" is partly visible to the detectives too).
  by: { scale: [0.72, 0.72, 0.72], opacity: 0.55, bob: 0.015 }
};

const BASE_Y = 0.12;

export function EscapeGhost() {
  const def = GHOSTS[ESCAPE_GHOST];
  const look = useMemo<GhostLook>(() => ({ color: def.color, glow: def.glow, accessory: def.accessory, mask: def.accessory === "mask", glowEyes: def.glowEyes }), [def]);
  const rig = useRef(newRig());
  const outline = useRef<THREE.Mesh>(null);
  const outlineGeo = useMemo(ghostBody, []);
  const anim = useRef({ x: 0, y: BASE_Y, z: 0, sx: 0.8, sy: 0.8, sz: 0.8, opacity: 0.9, yaw: 0, lean: 0, section: "", popAt: -10, caughtAt: -10 });
  useEffect(() => onEscapeEvent((event) => {
    const clock = getEscape().clock;
    if (event.type === "flushedOut") anim.current.popAt = clock;
    if (event.type === "captured") anim.current.caughtAt = clock;
  }), []);
  useFrame((_, rawDt) => {
    const s = getEscape();
    const run = s.run;
    const r = rig.current;
    if (!run || !r.root || !r.squash || !r.mats) return;
    const a = anim.current;
    const dt = Math.min(rawDt, 0.1);
    const g = run.ghost;
    const hide = g.hidden ? run.section.hides.find((h) => h.id === g.hidden) ?? null : null;
    const fresh = a.section !== run.section.id || run.time < 0.06;
    a.section = run.section.id;
    // Targets: in a hiding place, its pose; otherwise floating at the sim position.
    const pose = hide ? POSE[hide.prep] : null;
    const tx = g.x, tz = g.z;
    const ty = hide ? hide.y + (hide.prep === "under" ? 0.02 : hide.prep === "in" ? 0.02 : 0) : BASE_Y;
    const scale = pose?.scale ?? [0.8, 0.8, 0.8];
    const k = fresh ? 1 : 1 - Math.exp(-dt * (hide ? 9 : 18));
    a.x += (tx - a.x) * k; a.z += (tz - a.z) * k; a.y += (ty - a.y) * (fresh ? 1 : 1 - Math.exp(-dt * 9));
    const ks = fresh ? 1 : 1 - Math.exp(-dt * 10);
    a.sx += (scale[0] - a.sx) * ks; a.sy += (scale[1] - a.sy) * ks; a.sz += (scale[2] - a.sz) * ks;
    a.opacity += ((pose?.opacity ?? 0.9) - a.opacity) * ks;
    // Face where it floats; turn back toward the camera when still.
    const moving = g.moving && !hide;
    const dirX = g.path[0] ? g.path[0].x - g.x : g.input.x;
    const dirZ = g.path[0] ? g.path[0].z - g.z : g.input.z;
    const cam = rt.camera.pos;
    const wantYaw = moving && Math.hypot(dirX, dirZ) > 1e-3 ? Math.atan2(dirX, dirZ) : Math.atan2(cam.x - a.x, cam.z - a.z);
    let dy = wantYaw - a.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    a.yaw += dy * (1 - Math.exp(-dt * (moving ? 12 : 4)));
    const leanGoal = moving ? (g.sprint ? 0.32 : 0.16) : 0;
    a.lean += (leanGoal - a.lean) * (1 - Math.exp(-dt * 8));
    const t = s.clock;
    const popT = t - a.popAt;
    const pop = popT >= 0 && popT < 0.6 ? Math.sin(popT / 0.6 * Math.PI) * 0.45 : 0;
    const caughtT = t - a.caughtAt;
    const caught = run.status === "captured";
    const bob = hide ? Math.sin(t * 2.4) * (pose?.bob ?? 0) : Math.sin(t * 3.1) * 0.05 + (moving ? Math.abs(Math.sin(t * (g.sprint ? 13 : 9))) * 0.04 : 0);
    r.root.visible = true;
    r.root.position.set(a.x, a.y + bob + pop + (caught ? Math.min(0.5, caughtT * 0.8) : 0), a.z);
    r.root.rotation.set(0, a.yaw, 0);
    r.squash.rotation.x = a.lean;
    const dizzy = caught ? Math.sin(caughtT * 9) * 0.25 : 0;
    r.squash.rotation.z = dizzy;
    const squash = 1 + pop * 0.4;
    r.squash.scale.set(a.sx * squash, a.sy / squash * (1 + pop * 0.6), a.sz * squash);
    if (r.acc) r.acc.scale.y = hide?.prep === "under" ? HAT_FLAT : 1;
    const watched = run.detectives.some((d) => d.mode === "pursue") ? 2 : run.detectives.some((d) => d.meter >= 0.35) ? 1 : 0;
    if (r.armL) r.armL.rotation.z = pop > 0 ? -1.6 : watched === 2 ? -0.9 : moving ? -0.35 : 0;
    if (r.armR) r.armR.rotation.z = pop > 0 ? 1.6 : watched === 2 ? 0.9 : moving ? 0.35 : 0;
    setExpression(r.mats, caught ? "dizzy" : pop > 0 ? "giggle" : watched ? "surprised" : hide ? "smile" : "happy", look);
    setOpacity(r.mats, a.opacity * (caught ? Math.max(0.2, 1 - caughtT * 0.5) : 1));
    // Player-only silhouette, drawn through furniture so the student never loses the ghost.
    if (outline.current) {
      outline.current.visible = true;
      outline.current.position.copy(r.root.position);
      outline.current.rotation.copy(r.root.rotation);
      outline.current.scale.set(a.sx * 1.08, a.sy * 1.06, a.sz * 1.08);
      (outline.current.material as THREE.MeshBasicMaterial).opacity = hide ? 0.34 : 0.16;
    }
  });
  return <>
    <GhostMesh look={look} rig={rig.current} />
    <mesh ref={outline} geometry={outlineGeo} renderOrder={18}>
      <meshBasicMaterial color={def.glow} transparent opacity={0.2} depthTest={false} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  </>;
}
