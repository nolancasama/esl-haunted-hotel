import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { EscapeSection, Point, Side } from "../../game/escape/types";
import { getEscape } from "../../game/escape/session";
import { floorTexture, nightWindowTexture, wallTexture, type FloorStyle, type WallStyle } from "../textures";
import { glowSpriteMaterial } from "../materials";
import { PartBuilder } from "../partBuilder";
import { buildProp, isFadeable } from "./props";
import { covers, coversDetective, NEAR_WALL_H, WALL_H } from "./framing";
import { escapeTap } from "./input";

/** Each section's own palette: the Library is warmer and greener than the hotel. */
const STYLES: Record<string, { wall: WallStyle; floor: FloorStyle; light: string }> = {
  "library-reception": {
    wall: { paper: "#2f5246", pattern: "#3a6355", kind: "damask", wainscot: "#4a2f22", trim: "#26170f" },
    floor: { base: "#83573a", seam: "#3b2516", seed: 41 }, light: "#ffd59a"
  },
  "library-reading-room": {
    wall: { paper: "#2b3d63", pattern: "#344a75", kind: "stripes", wainscot: "#4a2f22", trim: "#26170f" },
    floor: { base: "#6e4a32", seam: "#33200f", seed: 43 }, light: "#ffd08a"
  },
  "library-bookshelf-maze": {
    wall: { paper: "#4a2e44", pattern: "#573652", kind: "planks", wainscot: "#3a2418", trim: "#20130c" },
    floor: { base: "#5c3e2b", seam: "#2a1a10", seed: 47 }, light: "#ffc97c"
  }
};
const FALLBACK = STYLES["library-reception"];

/** Presentation-only fade per tall prop (1 = solid). Written here, read by the ghost outline. */
export const propFade = new Map<string, number>();

function Floor({ section }: { section: EscapeSection }) {
  const style = STYLES[section.id] ?? FALLBACK;
  const material = useMemo(() => {
    const tex = floorTexture(style.floor).clone();
    tex.needsUpdate = true;
    tex.repeat.set(section.size.w / 2.2, section.size.d / 2.2);
    return new THREE.MeshLambertMaterial({ map: tex });
  }, [section, style]);
  // A runner rug down the middle gives the room a "path" to read.
  return <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} material={material} receiveShadow={false}
      onClick={(e) => { e.stopPropagation(); escapeTap({ x: e.point.x, z: e.point.z }); }}>
      <planeGeometry args={[section.size.w + 0.4, section.size.d + 0.4]} />
    </mesh>
  </>;
}

function sideOf(b: { x: number; z: number; w: number; d: number }): Side {
  if (b.d > b.w) return b.x < 0 ? "left" : "right";
  return b.z < 0 ? "top" : "bottom";
}

/** Side walls slope down from full height at the far wall to the near cut-away height. */
function wallHeightAt(section: EscapeSection, z: number): number {
  const t = THREE.MathUtils.clamp((z + section.size.d / 2) / section.size.d, 0, 1);
  return THREE.MathUtils.lerp(WALL_H, NEAR_WALL_H + 0.3, THREE.MathUtils.smoothstep(t, 0.15, 1));
}

/** A wall piece: a (possibly sloped) slab built from its outline, papered inside, trim on top. */
function wallGeometry(section: EscapeSection, b: { x: number; z: number; w: number; d: number }, side: Side): THREE.BufferGeometry {
  const vertical = side === "left" || side === "right";
  const a0 = vertical ? b.z - b.d / 2 : b.x - b.w / 2;
  const a1 = vertical ? b.z + b.d / 2 : b.x + b.w / 2;
  const height = (a: number) => side === "bottom" ? NEAR_WALL_H : side === "top" ? WALL_H : wallHeightAt(section, a);
  const shape = new THREE.Shape();
  const steps = vertical ? Math.max(1, Math.ceil((a1 - a0) / 0.5)) : 1;
  shape.moveTo(a0, 0);
  shape.lineTo(a1, 0);
  for (let i = steps; i >= 0; i--) { const a = a0 + (a1 - a0) * i / steps; shape.lineTo(a, height(a)); }
  const thickness = vertical ? b.w : b.d;
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  // Shape x runs along the wall; extrusion (local z) is the wall's thickness.
  // rotateY(-90deg) maps shape x -> world z and the extrusion [0, t] -> world x [-t, 0].
  if (vertical) g.rotateY(-Math.PI / 2).translate(b.x + thickness / 2, 0, 0);
  else g.translate(0, 0, b.z - thickness / 2);
  return g;
}

function Walls({ section }: { section: EscapeSection }) {
  const style = STYLES[section.id] ?? FALLBACK;
  const material = useMemo(() => {
    const tex = wallTexture(style.wall).clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    // Extrude UVs are in metres: one paper repeat per 2.4 m, full height once.
    tex.repeat.set(1 / 2.4, 1 / WALL_H);
    tex.needsUpdate = true;
    return [new THREE.MeshLambertMaterial({ map: tex }), new THREE.MeshLambertMaterial({ color: style.wall.trim })];
  }, [style]);
  // ExtrudeGeometry groups: 0 = the two big faces (papered), 1 = the edges (trim colour).
  const pieces = useMemo(() => section.walls.map((b) => wallGeometry(section, b, sideOf(b))), [section]);
  useEffect(() => () => pieces.forEach((g) => g.dispose()), [pieces]);
  return <group>{pieces.map((g, i) => <mesh key={i} geometry={g} material={material} />)}</group>;
}

/**
 * Door frames at the entrance and exit. The entrance stands closed behind the ghost; the exit is
 * an open doorway with warm light from the next room, so "the glowing door" is the goal.
 */
function Doors({ section }: { section: EscapeSection }) {
  const geometry = useMemo(() => {
    const b = new PartBuilder(0);
    const frames: { x: number; z: number; side: Side; width: number; exit: boolean }[] = [
      { ...section.entrance, width: 1.8, exit: false },
      { ...section.exit, exit: true }
    ];
    for (const door of frames) {
      const vertical = door.side === "left" || door.side === "right";
      const along = (offset: number): [number, number] => vertical ? [door.x, door.z + offset] : [door.x + offset, door.z];
      const h = door.side === "bottom" ? NEAR_WALL_H + 0.25 : 2.4;
      for (const s of [-1, 1]) {
        const [x, z] = along(s * (door.width / 2 + 0.07));
        b.box(vertical ? 0.34 : 0.14, h, vertical ? 0.14 : 0.34, x, 0, z, "#3b2416");
      }
      if (door.side !== "bottom") {
        const [x, z] = along(0);
        b.box(vertical ? 0.34 : door.width + 0.42, 0.18, vertical ? door.width + 0.42 : 0.34, x, h, z, "#3b2416");
      }
      if (!door.exit && door.side !== "bottom") {
        const [x, z] = along(0);
        b.box(vertical ? 0.07 : door.width, h - 0.02, vertical ? door.width : 0.07, x, 0, z, "#5b3826");
        for (const s of [-1, 1]) {
          const [px, pz] = along(s * door.width / 4);
          b.box(vertical ? 0.09 : door.width / 2 - 0.2, h * 0.36, vertical ? door.width / 2 - 0.2 : 0.09, px, h * 0.5, pz, "#6e4530");
        }
      }
    }
    return b.build();
  }, [section]);
  const material = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true }), []);
  return <mesh geometry={geometry} material={material} />;
}

/** Night windows on the far wall: behind window seats, and in free spans of an otherwise bare wall. */
function windowSpots(section: EscapeSection): { x: number; w: number }[] {
  const D = section.size.d / 2;
  const seats = section.obstacles.filter((o) => o.kind === "windowSeat" && o.z < -D + 1.2).map((o) => ({ x: o.x, w: Math.min(2.4, o.w) }));
  if (seats.length) return seats;
  const free: { x: number; w: number }[] = [];
  const blocked = (x: number) => section.obstacles.some((o) => o.height > 1.4 && Math.abs(o.x - x) < o.w / 2 + 0.9 && o.z < -D + 1.4) ||
    (section.exit.side === "top" && Math.abs(section.exit.x - x) < 2.2);
  for (let x = -section.size.w / 2 + 2; x <= section.size.w / 2 - 2; x += 0.5) {
    if (!blocked(x) && free.every((f) => Math.abs(f.x - x) > 3)) free.push({ x, w: 1.6 });
  }
  return free.slice(0, 3);
}

function Windows({ section }: { section: EscapeSection }) {
  const spots = useMemo(() => windowSpots(section), [section]);
  const night = useMemo(() => new THREE.MeshBasicMaterial({ map: nightWindowTexture(), toneMapped: false }), []);
  const frame = useMemo(() => {
    const b = new PartBuilder(0);
    const z = -section.size.d / 2 + 0.02;
    for (const s of spots) {
      b.box(s.w + 0.2, 0.1, 0.12, s.x, 0.95, z, "#3b2416");
      b.box(s.w + 0.2, 0.1, 0.12, s.x, 2.55, z, "#3b2416");
      for (const sx of [-1, 0, 1]) b.box(sx ? 0.1 : 0.05, 1.6, 0.1, s.x + sx * (s.w / 2 + 0.05), 1.0, z, "#3b2416");
      b.box(s.w, 0.05, 0.08, s.x, 1.78, z, "#3b2416");
    }
    return b.build();
  }, [section, spots]);
  const frameMat = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true }), []);
  const moon = useMemo(() => new THREE.MeshBasicMaterial({ color: "#7d8cff", transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  const z = -section.size.d / 2;
  return <group>
    {spots.map((s, i) => <group key={i}>
      <mesh position={[s.x, 1.78, z + 0.015]} material={night}><planeGeometry args={[s.w, 1.6]} /></mesh>
      {/* Moonlight falling on the floor in front of the window. */}
      <mesh position={[s.x, 0.01, z + 1.3]} rotation={[-Math.PI / 2, 0, 0]} material={moon}><planeGeometry args={[s.w * 1.1, 2.2]} /></mesh>
    </group>)}
    {spots.length > 0 && <mesh geometry={frame} material={frameMat} />}
  </group>;
}

/** All props: low ones merged into one draw, tall sight-blockers one mesh each (they fade). */
function Props({ section, cones }: { section: EscapeSection; cones: readonly Point[][] }) {
  const built = useMemo(() => {
    const low: THREE.BufferGeometry[] = [];
    const glow: THREE.BufferGeometry[] = [];
    const tall: { id: string; bounds: THREE.Box3; geometry: THREE.BufferGeometry; material: THREE.MeshLambertMaterial }[] = [];
    const lamps: [number, number, number][] = [];
    section.obstacles.forEach((o, i) => {
      const p = buildProp(o, i + 1);
      if (!p) return;
      if (p.glow) glow.push(p.glow);
      lamps.push(...p.lamps);
      if (isFadeable(o)) {
        p.solid.computeBoundingBox();
        tall.push({ id: o.id, bounds: p.solid.boundingBox!, geometry: p.solid,
          material: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true }) });
      } else low.push(p.solid);
    });
    return {
      low: low.length ? mergeGeometries(low) : null,
      glow: glow.length ? mergeGeometries(glow) : null,
      tall, lamps
    };
  }, [section]);
  useEffect(() => () => {
    built.low?.dispose(); built.glow?.dispose();
    for (const t of built.tall) { t.geometry.dispose(); t.material.dispose(); }
    propFade.clear();
  }, [built]);
  const lowMat = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true }), []);
  // Depth-only pre-pass for faded shelves: only their front faces blend, so the books inside
  // do not show through each other as a smear. Drawn after cones/rings (renderOrder 5-9).
  // Transparent so three.js queues it with the cones (an opaque one would draw before them).
  const depthMat = useMemo(() => new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }), []);
  const depthMeshes = useRef<(THREE.Mesh | null)[]>([]);
  const glowMat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  const lampMat = useMemo(() => glowSpriteMaterial("#ffd98a", 0.5), []);
  const camera = useThree((s) => s.camera);
  useFrame((_, dt) => {
    const run = getEscape().run;
    if (!run || run.section.id !== section.id) return;
    const { ghost, detectives } = run;
    const ghostHeight = Math.max(0.45, ghost.y + 0.4);
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 8);
    for (let ti = 0; ti < built.tall.length; ti++) {
      const t = built.tall[ti];
      let covering = covers(camera.position, t.bounds, ghost, ghostHeight);
      for (let i = 0; i < detectives.length && !covering; i++) {
        covering = coversDetective(camera.position, t.bounds, detectives[i], cones[i]);
      }
      const current = propFade.get(t.id) ?? 1;
      const next = current + ((covering ? 0.22 : 1) - current) * k;
      propFade.set(t.id, next);
      t.material.opacity = next;
      t.material.depthWrite = next > 0.98;
      const depth = depthMeshes.current[ti];
      if (depth) depth.visible = next <= 0.98;
    }
  });
  return <group>
    {built.low && <mesh geometry={built.low} material={lowMat} />}
    {built.tall.map((t, i) => <mesh key={`${t.id}-depth`} ref={(m) => void (depthMeshes.current[i] = m)}
      geometry={t.geometry} material={depthMat} renderOrder={10} visible={false} />)}
    {built.tall.map((t) => <mesh key={t.id} geometry={t.geometry} material={t.material} renderOrder={11} />)}
    {built.glow && <mesh geometry={built.glow} material={glowMat} />}
    {built.lamps.map((p, i) => <sprite key={i} material={lampMat} position={p} scale={[0.7, 0.7, 1]} />)}
  </group>;
}

function Lights({ section }: { section: EscapeSection }) {
  const style = STYLES[section.id] ?? FALLBACK;
  const { w, d } = section.size;
  return <>
    <hemisphereLight args={["#c8b7ff", "#3a2a3e", 1.35]} />
    <ambientLight color="#b39dcc" intensity={0.55} />
    <directionalLight color="#c5d4ff" intensity={0.9} position={[-6, 12, -10]} />
    {/* Two warm room lights (the Chromebook budget): one each side of the room. */}
    <pointLight color={style.light} intensity={11} distance={w * 0.75} decay={1.4} position={[-w / 4, 3.2, -d / 6]} />
    <pointLight color={style.light} intensity={11} distance={w * 0.75} decay={1.4} position={[w / 4, 3.2, d / 6]} />
  </>;
}

export function Room({ section, cones }: { section: EscapeSection; cones: readonly Point[][] }) {
  return <group>
    <Lights section={section} />
    <Floor section={section} />
    <Walls section={section} />
    <Windows section={section} />
    <Doors section={section} />
    <Props section={section} cones={cones} />
  </group>;
}
