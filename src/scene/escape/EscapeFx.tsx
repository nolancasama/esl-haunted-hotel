import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getEscape, onEscapeEvent } from "../../game/escape/session";
import type { Distraction, EscapeSection, Hide, Obstacle } from "../../game/escape/types";
import { PartBuilder } from "../partBuilder";
import { glowSpriteMaterial } from "../materials";
import { glowTexture, iconTexture, noteTexture, prepLabelTexture, PREP_LABEL_H } from "../textures";
import { badgeAspect, badgeTexture } from "./labels";
import { tapHaunt, tapHide } from "./input";

/** Seconds since the presentation clock value `at`. */
const since = (at: number) => getEscape().clock - at;

// ---------------------------------------------------------------- pops (one-shot badges)

interface Pop { text: string; x: number; y: number; z: number; at: number; fill?: string; ink?: string }
const pops: Pop[] = [];
interface Ripple { x: number; z: number; radius: number; at: number; color: string; duration: number }
const ripples: Ripple[] = [];

/** One-shot badges and floor ripples, fed by simulation events. */
function Pops() {
  const sprites = useRef<Array<THREE.Sprite | null>>([]);
  const rings = useRef<Array<THREE.Mesh | null>>([]);
  const mats = useMemo(() => Array.from({ length: 6 }, () => new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false })), []);
  const ringMats = useMemo(() => Array.from({ length: 6 }, () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })), []);
  useEffect(() => onEscapeEvent((event, run) => {
    const clock = getEscape().clock;
    const add = (p: Omit<Pop, "at">) => { pops.push({ ...p, at: clock }); if (pops.length > 6) pops.shift(); };
    const ring = (r: Omit<Ripple, "at">) => { ripples.push({ ...r, at: clock }); if (ripples.length > 6) ripples.shift(); };
    if (event.type === "flushedOut") add({ text: "Boo!", x: run.ghost.x, y: 1.5, z: run.ghost.z, fill: "#5b2a86" });
    if (event.type === "captured") {
      const d = run.detectives.find((x) => x.id === event.detectiveId);
      if (d) add({ text: "Gotcha!", x: d.x, y: 2.5, z: d.z, fill: "#b8262e", ink: "#fff4e0" });
      ring({ x: run.ghost.x, z: run.ghost.z, radius: 1.6, color: "#f2a3ec", duration: 0.7 });
    }
    if (event.type === "noise") ring({ x: event.x, z: event.z, radius: event.loudness, color: "#ffffff", duration: 0.55 });
    if (event.type === "distractionStart") {
      const def = run.section.distractions.find((d) => d.id === event.distractionId);
      const o = def && run.section.obstacles.find((x) => x.id === def.objectId);
      if (def && o) {
        ring({ x: o.x, z: o.z, radius: def.soundRadius, color: "#c9a8ff", duration: 1.1 });
        add({ text: def.kind === "bell" ? "DING!" : def.kind === "books" ? "THUD!" : def.kind === "radio" ? "♪♫" : "BANG!", x: o.x, y: o.height + 0.9, z: o.z, fill: "#3a2266" });
      }
    }
  }), []);
  useEffect(() => () => { pops.length = 0; ripples.length = 0; }, []);
  useFrame(() => {
    for (let i = 0; i < mats.length; i++) {
      const s = sprites.current[i];
      const p = pops[i];
      if (!s) continue;
      const age = p ? since(p.at) : 99;
      s.visible = Boolean(p) && age < 1.3;
      if (!p || !s.visible) continue;
      const tex = badgeTexture(p.text, p.fill, p.ink);
      if (mats[i].map !== tex) { mats[i].map = tex; mats[i].needsUpdate = true; }
      const grow = age < 0.2 ? 0.5 + age / 0.2 * 0.7 : 1.2 - Math.min(0.2, (age - 0.2) * 0.4);
      const size = 0.7 * grow;
      s.scale.set(size * badgeAspect(p.text), size, 1);
      s.position.set(p.x, p.y + age * 0.45, p.z);
      mats[i].opacity = Math.min(1, (1.3 - age) / 0.3);
    }
    for (let i = 0; i < ringMats.length; i++) {
      const m = rings.current[i];
      const r = ripples[i];
      if (!m) continue;
      const t = r ? since(r.at) / r.duration : 9;
      m.visible = Boolean(r) && t < 1;
      if (!r || !m.visible) continue;
      m.position.set(r.x, 0.04, r.z);
      m.scale.setScalar(Math.max(0.05, r.radius * (0.15 + 0.85 * Math.sqrt(t))));
      ringMats[i].color.set(r.color);
      ringMats[i].opacity = 0.55 * (1 - t);
    }
  });
  return <>
    {mats.map((m, i) => <sprite key={i} ref={(s) => void (sprites.current[i] = s)} material={m} renderOrder={40} visible={false} />)}
    {ringMats.map((m, i) => <mesh key={`r${i}`} ref={(x) => void (rings.current[i] = x)} material={m} rotation={[-Math.PI / 2, 0, 0]} renderOrder={7} visible={false}>
      <ringGeometry args={[0.94, 1, 48]} />
    </mesh>)}
  </>;
}

// ---------------------------------------------------------------- hiding places

/** Where the label floats: above the object, over the spot the ghost will be. */
function labelPoint(hide: Hide, objects: Map<string, Obstacle>): [number, number, number] {
  const o = objects.get(hide.objectId);
  const top = hide.prep === "on" ? hide.y + 0.75 : Math.max(0.9, (o?.height ?? 0.8) + 0.4);
  return [hide.x, Math.min(2.9, top), hide.z];
}

function HideMarker({ hide, objects }: { hide: Hide; objects: Map<string, Obstacle> }) {
  const label = useRef<THREE.Sprite>(null);
  const ring = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => new THREE.SpriteMaterial({ map: prepLabelTexture(hide.prep, false), transparent: true, depthTest: false, depthWrite: false }), [hide.prep]);
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#78eadb", transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), []);
  const at = useMemo(() => labelPoint(hide, objects), [hide, objects]);
  const aspect = useMemo(() => { const img = prepLabelTexture(hide.prep, false).image as HTMLCanvasElement; return img.width / PREP_LABEL_H; }, [hide.prep]);
  const fade = useRef(0);
  useFrame((_, dt) => {
    const run = getEscape().run;
    if (!run || !label.current || !ring.current) return;
    const g = run.ghost;
    const inside = g.hidden === hide.id;
    const asking = run.english?.hideId === hide.id;
    const near = Math.hypot(g.x - hide.approach.x, g.z - hide.approach.z) < 3.2;
    const want = inside || asking ? 1 : near ? 0.95 : 0;
    fade.current += (want - fade.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 8));
    const selected = inside || asking;
    const tex = prepLabelTexture(hide.prep, selected);
    if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
    mat.opacity = fade.current;
    label.current.visible = fade.current > 0.02;
    const h = 0.36;
    label.current.scale.set(h * aspect, h, 1);
    label.current.position.set(at[0], at[1] + Math.sin(getEscape().clock * 2 + hide.x) * 0.04, at[2]);
    // A soft ring where to stand, pulsing gently when close enough to hide.
    const close = Math.hypot(g.x - hide.approach.x, g.z - hide.approach.z) <= 1.4 && !g.hidden;
    ring.current.visible = fade.current > 0.02 && !inside;
    ringMat.opacity = (close ? 0.75 + Math.sin(getEscape().clock * 6) * 0.2 : 0.4) * fade.current;
  });
  return <group>
    <sprite ref={label} material={mat} renderOrder={24} visible={false}
      onClick={(e) => { e.stopPropagation(); tapHide(hide.id); }} />
    <mesh ref={ring} position={[hide.approach.x, 0.035, hide.approach.z]} rotation={[-Math.PI / 2, 0, 0]} material={ringMat} renderOrder={8}
      onClick={(e) => { e.stopPropagation(); tapHide(hide.id); }}>
      <ringGeometry args={[0.32, 0.42, 28]} />
    </mesh>
    {/* An invisible, generous tap target over the hiding place itself. */}
    <mesh position={[hide.x, 0.45, hide.z]} visible={false} onClick={(e) => { e.stopPropagation(); tapHide(hide.id); }}>
      <boxGeometry args={[0.9, 0.9, 0.9]} />
      <meshBasicMaterial />
    </mesh>
  </group>;
}

// ---------------------------------------------------------------- distraction objects

function bellGeometry() {
  const b = new PartBuilder(0);
  b.cyl(0.11, 0.12, 0.025, 0, 0, 0, "#3b2f4a", 16);
  b.add(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), "#e0b850", [0, 0.025, 0]);
  b.cyl(0.012, 0.012, 0.04, 0, 0.12, 0, "#c9a040", 6);
  b.sphere(0.022, 0, 0.165, 0, "#f2d070");
  return b.build();
}
function radioGeometry() {
  const b = new PartBuilder(0);
  b.add(new THREE.CapsuleGeometry(0.12, 0.16, 4, 10), "#8a4a2a", [0, 0.14, 0], [0, 0, Math.PI / 2], [1, 1, 0.7]);
  b.box(0.3, 0.02, 0.17, 0, 0.02, 0, "#5b3020");
  b.add(new THREE.CircleGeometry(0.07, 16), "#e8d2a0", [-0.06, 0.15, 0.085]);
  b.sphere(0.025, 0.1, 0.17, 0.08, "#d4ad55");
  b.sphere(0.025, 0.1, 0.1, 0.08, "#d4ad55");
  return b.build();
}
/** A book standing on a shelf face that runs along z: depth into the shelf along x, spine at +x. */
function bookGeometry(color: string) {
  const b = new PartBuilder(0);
  b.box(0.22, 0.3, 0.075, 0, 0, 0, color);
  b.box(0.005, 0.03, 0.07, 0.112, 0.22, 0, "#e8d27a");
  b.box(0.005, 0.03, 0.07, 0.112, 0.06, 0, "#e8d27a");
  return b.build();
}
const BOOK_COLORS = ["#a83e3e", "#3e6ea8", "#d8a63c", "#4f8a4a", "#7a4aa0", "#c46a2c"];

/** Books fall away from the shelf they stand on: +1 = toward +x. */
function shelfFace(object: Obstacle, obstacles: Obstacle[]): number {
  const shelf = obstacles.find((o) => o !== object && o.blocksSight &&
    Math.abs(o.x - object.x) <= o.w / 2 + 0.15 && Math.abs(o.z - object.z) <= o.d / 2 + 0.15);
  return shelf ? Math.sign(object.x - shelf.x) || 1 : 1;
}

/** Height of the furniture a small object stands on (a bell on the counter, a radio on a desk). */
function supportHeight(object: Obstacle, obstacles: Obstacle[]): number {
  let top = 0;
  for (const o of obstacles) {
    if (o === object || !o.blocksMove || o.kind === "looseBooks") continue;
    if (Math.abs(o.x - object.x) <= o.w / 2 && Math.abs(o.z - object.z) <= o.d / 2) top = Math.max(top, o.height);
  }
  return top;
}

function HauntObject({ def, object, sectionWidth, face, base }: { def: Distraction; object: Obstacle; sectionWidth: number; face: number; base: number }) {
  const group = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Sprite>(null);
  const gauge = useRef<THREE.Mesh>(null);
  const notes = useRef<Array<THREE.Sprite | null>>([]);
  const books = useRef<Array<THREE.Mesh | null>>([]);
  const glowMat = useMemo(() => glowSpriteMaterial("#b98cff", 0.6), []);
  const gaugeMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#c9a8ff", transparent: true, opacity: 0.8, depthTest: false, side: THREE.DoubleSide, toneMapped: false }), []);
  const material = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true }), []);
  const geometry = useMemo(() => def.kind === "bell" ? bellGeometry() : def.kind === "radio" ? radioGeometry() : null, [def.kind]);
  const bookGeos = useMemo(() => def.kind === "books" ? BOOK_COLORS.map(bookGeometry) : [], [def.kind]);
  const noteMats = useMemo(() => Array.from({ length: 4 }, (_, i) => new THREE.SpriteMaterial({ map: noteTexture(), color: i % 2 ? "#ffd36b" : "#f5b5ff", transparent: true, depthWrite: false, toneMapped: false })), []);
  const started = useRef(-10);
  const serial = useRef(-1);
  const gaugeStep = useRef(-1);
  void sectionWidth;
  // Bells and radios stand on their furniture; books sit on a shelf at ~1.1 m.
  const top = def.kind === "books" ? 1.45 : base + 0.2;
  useFrame(() => {
    const run = getEscape().run;
    const state = run?.distractions[def.id];
    if (!run || !state || !group.current) return;
    if (state.serial !== serial.current) { if (serial.current >= 0 || state.serial > 0) started.current = getEscape().clock; serial.current = state.serial; }
    const age = state.serial > 0 ? since(started.current) : 99;
    const active = state.remaining > 0;
    const ready = state.cooldown <= 0 && state.usesLeft !== 0;
    const g = run.ghost;
    const inRange = Math.hypot(g.x - object.x, g.z - object.z) <= def.activationRange;
    const t = getEscape().clock;
    // A haunt-able object always shimmers purple, brighter when the ghost is close enough.
    if (glow.current) {
      glow.current.visible = ready && !g.hidden;
      glowMat.opacity = inRange ? 0.6 + Math.sin(t * 5) * 0.2 : 0.3 + Math.sin(t * 2) * 0.08;
      glow.current.position.set(object.x, top - 0.05, object.z);
      glow.current.scale.setScalar(inRange ? 1.2 : 0.95);
    }
    if (gauge.current) {
      gauge.current.visible = state.cooldown > 0 && state.usesLeft !== 0;
      const frac = def.cooldown > 0 ? state.cooldown / def.cooldown : 0;
      gauge.current.position.set(object.x, top + 0.35, object.z);
      // Rebuilt only when the arc visibly changes (48 steps), not every frame.
      const stepIndex = Math.ceil(frac * 48);
      if (stepIndex !== gaugeStep.current && stepIndex > 0) {
        gaugeStep.current = stepIndex;
        gauge.current.geometry.dispose();
        gauge.current.geometry = new THREE.RingGeometry(0.1, 0.15, 24, 1, Math.PI / 2, Math.PI * 2 * stepIndex / 48);
      }
      gauge.current.quaternion.copy(rtCameraQuat);
    }
    if (def.kind === "bell") {
      const shake = age < 0.8 ? Math.sin(age * 55) * 0.25 * (1 - age / 0.8) : 0;
      group.current.rotation.set(0, 0, shake);
      group.current.position.set(object.x, base + (age < 0.15 ? Math.sin(age / 0.15 * Math.PI) * 0.06 : 0), object.z);
    } else if (def.kind === "radio") {
      group.current.position.set(object.x, base, object.z);
      const buzz = active ? Math.sin(t * 40) * 0.012 : 0;
      group.current.rotation.set(0, 0, buzz);
      for (let i = 0; i < noteMats.length; i++) {
        const s = notes.current[i];
        if (!s) continue;
        s.visible = active;
        const phase = (t * 0.8 + i / noteMats.length) % 1;
        s.position.set(Math.cos(i * 2.4) * (0.15 + phase * 0.3), 0.3 + phase * 0.9, Math.sin(i * 2.4) * 0.15);
        s.scale.setScalar(0.18 + phase * 0.1);
        noteMats[i].opacity = Math.sin(phase * Math.PI) * 0.9;
      }
    } else if (def.kind === "books") {
      group.current.position.set(object.x, 0, object.z);
      // Local +x points out of the shelf face, so the falling maths is the same on both sides.
      group.current.rotation.set(0, face > 0 ? 0 : Math.PI, 0);
      // Wobble, then three books tip out and drop; they float back when the haunt can be used again.
      const fallen = state.serial > 0 && (state.cooldown > 0.6 || state.usesLeft === 0);
      const back = state.serial > 0 && state.cooldown > 0 && state.cooldown <= 0.6 && state.usesLeft !== 0 ? 1 - state.cooldown / 0.6 : 0;
      for (let i = 0; i < bookGeos.length; i++) {
        const m = books.current[i];
        if (!m) continue;
        const z = -0.28 + i * 0.11;
        const falls = i % 2 === 0;
        const wobble = age < 0.5 ? Math.sin(age * 40 + i) * 0.12 * (1 - age / 0.5) : 0;
        const shelfPos = new THREE.Vector3(0, 1.12, z);
        if (falls && fallen) {
          const f = Math.min(1, Math.max(0, (age - 0.35) / 0.4));
          const floor = new THREE.Vector3((0.55 + i * 0.08), 0.03, z * 1.4);
          const p = shelfPos.clone().lerp(floor, f);
          p.y = THREE.MathUtils.lerp(1.12, 0.03, f * f);
          m.position.copy(p);
          m.rotation.set(f * (i - 2) * 0.6, 0, -f * Math.PI / 2);
        } else if (falls && back > 0) {
          const floor = new THREE.Vector3((0.55 + i * 0.08), 0.03, z * 1.4);
          m.position.copy(floor.lerp(shelfPos, back)); m.position.y += Math.sin(back * Math.PI) * 0.3;
          m.rotation.set(0, 0, -(1 - back) * Math.PI / 2);
        } else {
          m.position.copy(shelfPos);
          m.rotation.set(0, 0, wobble);
        }
      }
    }
  });
  const tap = (e: { stopPropagation: () => void }) => { e.stopPropagation(); tapHaunt(def.id); };
  return <>
    <group ref={group} onClick={tap}>
      {geometry && <mesh geometry={geometry} material={material} />}
      {def.kind === "radio" && noteMats.map((m, i) => <sprite key={i} ref={(s) => void (notes.current[i] = s)} material={m} visible={false} />)}
      {bookGeos.map((g, i) => <mesh key={i} ref={(m) => void (books.current[i] = m)} geometry={g} material={material} />)}
      {/* A generous tap target. */}
      <mesh visible={false} position={[0, def.kind === "books" ? 1.2 : 0.15, 0]}><boxGeometry args={[0.8, 0.8, 0.8]} /><meshBasicMaterial /></mesh>
    </group>
    <sprite ref={glow} material={glowMat} renderOrder={9} />
    <mesh ref={gauge} material={gaugeMat} renderOrder={32} visible={false} />
  </>;
}

/** The camera's orientation, copied each frame so flat gauges face the viewer. */
const rtCameraQuat = new THREE.Quaternion();
function CameraQuat() {
  useFrame(({ camera }) => { rtCameraQuat.copy(camera.quaternion); });
  return null;
}

// ---------------------------------------------------------------- the exit

function Exit({ section }: { section: EscapeSection }) {
  const arrow = useRef<THREE.Sprite>(null);
  const spill = useRef<THREE.Mesh>(null);
  const arrowMat = useMemo(() => new THREE.SpriteMaterial({ map: iconTexture("arrow"), transparent: true, depthWrite: false, toneMapped: false }), []);
  const spillMat = useMemo(() => new THREE.MeshBasicMaterial({ map: glowTexture(), color: "#ffcf7a", transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), []);
  const doorMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffd98f", transparent: true, opacity: 0.85, toneMapped: false }), []);
  const e = section.exit;
  const vertical = e.side === "left" || e.side === "right";
  const inward = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] }[e.side];
  useFrame(() => {
    const t = getEscape().clock;
    if (arrow.current) {
      arrow.current.position.set(e.x + inward[0] * 0.9, 2.2 + Math.sin(t * 3) * 0.12, e.z + inward[1] * 0.9);
      arrow.current.scale.setScalar(0.7);
    }
    spillMat.opacity = 0.7 + Math.sin(t * 2) * 0.12;
  });
  return <group>
    {/* The warm, lit doorway itself, facing into the room. */}
    <mesh position={[e.x - inward[0] * 0.12, 1.2, e.z - inward[1] * 0.12]} rotation={[0, Math.atan2(inward[0], inward[1]), 0]} material={doorMat}>
      <planeGeometry args={[e.width, 2.4]} />
    </mesh>
    <mesh ref={spill} position={[e.x + inward[0] * 1.2, 0.03, e.z + inward[1] * 1.2]} rotation={[-Math.PI / 2, 0, 0]} material={spillMat} renderOrder={4}>
      <planeGeometry args={[vertical ? 3.2 : e.width + 2.2, vertical ? e.width + 2.2 : 3.2]} />
    </mesh>
    <sprite ref={arrow} material={arrowMat} renderOrder={26} />
  </group>;
}

export function EscapeFx({ section }: { section: EscapeSection }) {
  const objects = useMemo(() => new Map(section.obstacles.map((o) => [o.id, o])), [section]);
  return <group key={section.id}>
    <CameraQuat />
    {section.hides.map((h) => <HideMarker key={h.id} hide={h} objects={objects} />)}
    {section.distractions.map((d) => {
      const o = objects.get(d.objectId);
      return o ? <HauntObject key={d.id} def={d} object={o} sectionWidth={section.size.w}
        face={shelfFace(o, section.obstacles)} base={supportHeight(o, section.obstacles)} /> : null;
    })}
    <Exit section={section} />
    <Pops />
  </group>;
}
