import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { audio } from "../../audio/audio";
import { sightRange, visibilityPolygon } from "../../game/escape/vision";
import { getEscape } from "../../game/escape/session";
import type { DetectiveMode, DetectiveState, Point } from "../../game/escape/types";
import { rt } from "../../game/runtime";
import { HumanFigure, useHumanFigure } from "../HumanFigure";
import { badgeAspect, badgeTexture } from "./labels";

/** Each detective has its own coat so students can tell patrols apart. */
const PALETTES = [
  { coat: "#f2c230", dark: "#d9a21b" },
  { coat: "#e8734a", dark: "#c95a34" },
  { coat: "#5fa8e8", dark: "#3f86c6" }
];

/** Floor cone colour and strength by mode: calm yellow, wary orange, chasing red. */
export function coneStyle(mode: DetectiveMode): { color: string; opacity: number } {
  if (mode === "pursue") return { color: "#ff5a4f", opacity: 0.3 };
  if (mode === "suspicious" || mode === "investigate" || mode === "search") return { color: "#ffa23e", opacity: 0.24 };
  return { color: "#ffe9a0", opacity: 0.17 };
}

function footstep(x: number, z: number, loud: boolean) {
  const run = getEscape().run;
  if (!run) return;
  const distance = Math.hypot(x - run.ghost.x, z - run.ghost.z);
  const gain = Math.max(0.12, Math.min(1.1, 1.5 / (1 + distance * 0.55))) * (loud ? 1.25 : 1);
  const c = rt.camera;
  const pan = Math.max(-0.7, Math.min(0.7, (x - c.target.x) / 9));
  audio.play("step", { gain, pan });
}

function Cone({ index, cones }: { index: number; cones: Point[][] }) {
  const mesh = useRef<THREE.Mesh>(null);
  const edge = useRef<THREE.LineLoop>(null);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffe9a0", transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), []);
  const edgeMat = useMemo(() => new THREE.LineBasicMaterial({ color: "#ffe9a0", transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }), []);
  const refresh = useRef(1);
  useEffect(() => () => { material.dispose(); edgeMat.dispose(); }, [material, edgeMat]);
  useFrame((_, dt) => {
    const run = getEscape().run;
    const d = run?.detectives[index];
    if (!run || !d || !mesh.current || !edge.current) return;
    const style = coneStyle(d.mode);
    material.color.set(style.color);
    edgeMat.color.set(style.color);
    const pulse = d.mode === "pursue" ? 0.06 * Math.sin(getEscape().clock * 10) : 0;
    material.opacity = (d.stunned > 0 ? 0.06 : style.opacity) + pulse;
    edgeMat.opacity = d.stunned > 0 ? 0.15 : 0.6;
    // The same public geometry the simulation's sight uses, recomputed ~15 times a second.
    refresh.current += Math.min(dt, 0.1);
    if (refresh.current < 0.066) return;
    refresh.current = 0;
    const polygon = visibilityPolygon(run.section, d, sightRange(run.section, d));
    cones[index] = polygon;
    const shape = new THREE.Shape(polygon.map((p) => new THREE.Vector2(p.x, -p.z)));
    const old = mesh.current.geometry;
    mesh.current.geometry = new THREE.ShapeGeometry(shape);
    old.dispose();
    const oldEdge = edge.current.geometry;
    edge.current.geometry = new THREE.BufferGeometry().setFromPoints(polygon.map((p) => new THREE.Vector3(p.x, 0.03, p.z)));
    oldEdge.dispose();
  }, -1);
  return <>
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, 0]} material={material} renderOrder={5} />
    <lineLoop ref={edge} material={edgeMat} renderOrder={6} />
  </>;
}

/** Over-the-head badge ("?" wary, "!" chasing) and the detection meter that fills before it. */
function Overhead({ index }: { index: number }) {
  const group = useRef<THREE.Group>(null);
  const badge = useRef<THREE.Sprite>(null);
  const barBg = useRef<THREE.Sprite>(null);
  const barFill = useRef<THREE.Sprite>(null);
  const stars = useRef<THREE.Group>(null);
  const badgeMat = useMemo(() => new THREE.SpriteMaterial({ map: badgeTexture("?"), transparent: true, depthTest: false, depthWrite: false }), []);
  const bgMat = useMemo(() => new THREE.SpriteMaterial({ color: "#1d1430", transparent: true, opacity: 0.8, depthTest: false }), []);
  const fillMat = useMemo(() => new THREE.SpriteMaterial({ color: "#ffd25e", transparent: true, depthTest: false }), []);
  const shown = useRef("");
  const pop = useRef({ text: "", at: -10 });
  useFrame(() => {
    const s = getEscape();
    const d = s.run?.detectives[index];
    if (!d || !group.current || !badge.current || !barBg.current || !barFill.current) return;
    group.current.position.set(d.x, 2.05, d.z);
    const text = d.stunned > 0 ? "!?" : d.mode === "pursue" ? "!" : d.mode === "suspicious" || d.mode === "investigate" || d.mode === "search" ? "?" : "";
    if (text !== shown.current) {
      shown.current = text;
      if (text) {
        badgeMat.map = text === "!" ? badgeTexture("!", "#b8262e", "#fff4e0", "#ffd0a0") : badgeTexture(text);
        badgeMat.needsUpdate = true;
        pop.current = { text, at: s.clock };
      }
    }
    const age = s.clock - pop.current.at;
    const grow = age < 0.25 ? 0.6 + Math.sin(age / 0.25 * Math.PI / 2) * 0.55 : 1 + Math.sin(s.clock * 6) * 0.04;
    badge.current.visible = Boolean(text);
    const size = 0.62 * grow;
    badge.current.scale.set(size * badgeAspect(text), size, 1);
    badge.current.position.y = 0.32;
    // The meter shows while sight is building but before the chase.
    const showBar = d.meter > 0.02 && d.mode !== "pursue" && d.stunned <= 0;
    barBg.current.visible = barFill.current.visible = showBar;
    const W = 0.8;
    barBg.current.scale.set(W + 0.06, 0.13, 1);
    barFill.current.scale.set(Math.max(0.001, W * d.meter), 0.08, 1);
    barFill.current.position.x = -W / 2 + (W * d.meter) / 2;
    fillMat.color.set(d.meter >= 0.35 ? "#ff8f3a" : "#ffd25e");
    if (stars.current) {
      stars.current.visible = d.stunned > 0;
      stars.current.rotation.y = s.clock * 5;
    }
  });
  return <group ref={group}>
    <sprite ref={badge} material={badgeMat} renderOrder={30} visible={false} />
    <sprite ref={barBg} material={bgMat} renderOrder={30} visible={false} />
    <sprite ref={barFill} material={fillMat} renderOrder={31} visible={false} />
    <group ref={stars} position={[0, -0.75, 0]} visible={false}>
      {[0, 1, 2].map((i) => <mesh key={i} position={[Math.cos(i * 2.1) * 0.32, 0, Math.sin(i * 2.1) * 0.32]}>
        <octahedronGeometry args={[0.07]} /><meshBasicMaterial color="#ffe27a" toneMapped={false} />
      </mesh>)}
    </group>
  </group>;
}

function DetectiveFigure({ index }: { index: number }) {
  const rig = useHumanFigure(PALETTES[index % PALETTES.length]);
  const gait = useRef({ phase: 0, x: NaN, z: NaN, speed: 0, inspect: 0, startle: 0 });
  useFrame((_, rawDt) => {
    const s = getEscape();
    const run = s.run;
    const d: DetectiveState | undefined = run?.detectives[index];
    if (!run || !d || !rig.root.current) return;
    const dt = Math.min(rawDt, 0.1);
    const g = gait.current;
    const frozen = Boolean(run.english) || run.status !== "playing" || s.paused;
    const moved = Number.isNaN(g.x) ? 0 : Math.hypot(d.x - g.x, d.z - g.z);
    g.x = d.x; g.z = d.z;
    const speed = frozen || dt <= 0 ? 0 : moved / dt;
    g.speed += (speed - g.speed) * (1 - Math.exp(-dt * 10));
    const walking = g.speed > 0.25;
    const running = g.speed > 2.4;
    const before = g.phase;
    if (!frozen) g.phase += dt * (walking ? 4.2 * Math.min(2.2, Math.max(0.8, g.speed / 1.5)) : 1.5);
    if (walking && Math.floor(before / Math.PI) !== Math.floor(g.phase / Math.PI)) footstep(d.x, d.z, running);
    const swing = walking ? Math.sin(g.phase) * (running ? 0.7 : 0.45) : 0;
    const inspecting = !walking && (d.mode === "investigate" || d.mode === "search");
    g.inspect += ((inspecting ? 1 : 0) - g.inspect) * (1 - Math.exp(-dt * 6));
    g.startle += ((d.stunned > 0 ? 1 : 0) - g.startle) * (1 - Math.exp(-dt * 14));
    rig.root.current.position.set(d.x, 0, d.z);
    rig.root.current.rotation.y = d.yaw;
    if (rig.legL.current) rig.legL.current.rotation.x = swing;
    if (rig.legR.current) rig.legR.current.rotation.x = -swing;
    if (rig.kneeL.current) rig.kneeL.current.rotation.x = Math.max(0, -swing) * 0.9;
    if (rig.kneeR.current) rig.kneeR.current.rotation.x = Math.max(0, swing) * 0.9;
    if (rig.bob.current) {
      const hop = g.startle > 0.05 ? Math.abs(Math.sin(s.clock * 12)) * 0.12 * g.startle : 0;
      rig.bob.current.position.y = (walking ? Math.abs(Math.cos(g.phase)) * (running ? 0.06 : 0.035) : 0) + hop;
    }
    // Leaning into a run; leaning in to look while inspecting; head turning while wary.
    if (rig.torso.current) rig.torso.current.rotation.x = (running ? 0.22 : 0) + g.inspect * 0.35;
    const wary = d.mode === "suspicious" || d.mode === "search";
    if (rig.neck.current) {
      rig.neck.current.rotation.y = wary ? Math.sin(s.clock * 2.6) * 0.35 : d.mode === "pause" ? Math.sin(s.clock * 1.3) * 0.25 : 0;
      rig.neck.current.rotation.x = g.inspect * 0.25;
    }
    if (rig.armL.current) {
      rig.armL.current.rotation.x = -swing * 0.8 - g.inspect * 0.4;
      rig.armL.current.rotation.z = -0.15 - g.startle * 2.1;
    }
    if (rig.armR.current) {
      // The lantern hand: held forward while chasing or inspecting.
      rig.armR.current.rotation.x = 0.35 + swing * 0.3 - (running ? 0.5 : 0) - g.inspect * 0.9;
      rig.armR.current.rotation.z = 0.15 + g.startle * 2.1;
      if (rig.lanternRef.current && rig.torso.current) {
        rig.lanternRef.current.quaternion.copy(rig.torso.current.quaternion).multiply(rig.armR.current.quaternion).invert();
      }
    }
  });
  return <HumanFigure rig={rig} />;
}

export function EscapeDetectives({ count, sectionId, cones }: { count: number; sectionId: string; cones: Point[][] }) {
  return <group key={sectionId}>
    {Array.from({ length: count }, (_, i) => <group key={i}>
      <DetectiveFigure index={i} />
      <Cone index={i} cones={cones} />
      <Overhead index={i} />
    </group>)}
  </group>;
}
