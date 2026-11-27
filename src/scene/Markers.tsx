import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useGame, setGame } from "../game/store";
import { WORLD } from "../game/world/world";
import { rt } from "../game/runtime";
import { director } from "../game/director";
import { prepLabelTexture } from "./textures";
import { separateLabels, type LabelBox, type Obstacle } from "./markerLayout";

/** Where each label is drawn right now (CSS px in the canvas, after separation): for tests and tools. */
export const markerScreen = new Map<string, { x: number; y: number; w: number; h: number }>();

/**
 * Close-up search markers: each hiding place shows its own preposition ("in", "on", "under", "by")
 * where that hiding place is. All four look the same apart from the word. Labels keep a fixed size
 * on screen (readable and tappable on a 1024x600 Chromebook, however far the close-up camera is),
 * and labels of one piece of furniture are kept apart (`separateLabels`).
 */
export function Markers() {
  const searchId = useGame((s) => s.searchId);
  const selected = useGame((s) => s.selectedSpot);
  const active = useGame((s) => s.phase === "search");
  // Hard Story remembers places already found empty for this clue: they fade.
  const searched = useGame((s) => (s.hard ? s.hunt?.searchedThisClue : undefined));
  const spots = useMemo(() => (searchId ? WORLD.spots.filter((s) => s.objectId === searchId) : []), [searchId]);
  const mats = useMemo(
    () =>
      new Map(
        spots.map((s) => [
          s.id,
          new THREE.SpriteMaterial({
            map: prepLabelTexture(s.prep, false),
            transparent: true,
            depthTest: false,
            depthWrite: false,
            toneMapped: false,
            sizeAttenuation: false
          })
        ])
      ),
    [spots]
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  const refs = useRef(new Map<string, THREE.Sprite>());
  const phases = useMemo(() => new Map(spots.map((s) => [s.id, Math.random() * 6])), [spots]);
  const v = useMemo(() => new THREE.Vector3(), []);
  // HUD panels labels must not hide under (the clue card over a tall shelf, the hint bar), re-read
  // four times a second rather than every frame.
  const hud = useRef<{ t: number; rects: Obstacle[] }>({ t: -1, rects: [] });

  useFrame(({ camera, size, gl }) => {
    markerScreen.clear();
    if (!spots.length) return;
    const now = performance.now();
    if (now - hud.current.t > 250) {
      const c = gl.domElement.getBoundingClientRect();
      hud.current = {
        t: now,
        rects: [...document.querySelectorAll(".panel, .icon-button, .touch-action, .joystick")]
          .map((e) => e.getBoundingClientRect())
          .filter((r) => r.width > 0 && r.height > 0 && r.width < c.width * 0.9)
          .map((r) => ({ x0: r.left - c.left, y0: r.top - c.top, x1: r.right - c.left, y1: r.bottom - c.top }))
      };
    }
    // A unit sprite without size attenuation is `p11 * H / 2` pixels tall.
    const p11 = camera.projectionMatrix.elements[5];
    const perPx = 2 / (p11 * size.height);
    const base = Math.min(56, Math.max(42, size.height * 0.072));
    const boxes: LabelBox[] = [];
    for (const spot of spots) {
      const sprite = refs.current.get(spot.id);
      const mat = mats.get(spot.id);
      if (!sprite || !mat) continue;
      const isSel = selected === spot.id;
      const help = rt.helpSpot === spot.id;
      const done = Boolean(searched?.includes(spot.id));
      const tex = prepLabelTexture(spot.prep, isSel || help);
      mat.map = tex;
      const pulse = help ? 1 + Math.sin(rt.time * 8) * 0.12 : 1;
      const h = base * (isSel ? 1.15 : 1) * pulse;
      const w = h * (tex.userData.aspect as number);
      sprite.scale.set(w * perPx, h * perPx, 1);
      sprite.renderOrder = isSel ? 21 : 20;
      sprite.position.set(spot.marker.x, spot.marker.y + Math.sin(rt.time * 2.5 + (phases.get(spot.id) ?? 0)) * 0.03, spot.marker.z);
      mat.opacity = active ? (done && !isSel ? 0.4 : 1) : 0;
      sprite.visible = active;
      v.copy(sprite.position).project(camera);
      boxes.push({ id: spot.id, x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height, w, h, worldY: spot.marker.y });
    }
    const offsets = separateLabels(boxes, { obstacles: hud.current.rects, width: size.width, height: size.height });
    for (const b of boxes) {
      const o = offsets.get(b.id)!;
      // `center` moves the quad in screen units: +x left, +y down (see three's sprite shader).
      refs.current.get(b.id)?.center.set(0.5 - o.dx / b.w, 0.5 + o.dy / b.h);
      markerScreen.set(b.id, { x: b.x + o.dx, y: b.y + o.dy, w: b.w, h: b.h });
    }
  });

  if (!searchId) return null;
  return (
    <group>
      {spots.map((spot) => (
        <sprite
          key={spot.id}
          ref={(s) => {
            if (s) refs.current.set(spot.id, s);
            else refs.current.delete(spot.id);
          }}
          material={mats.get(spot.id)}
          renderOrder={20}
          onClick={(e) => {
            if (!active) return;
            e.stopPropagation();
            director.chooseSpot(spot.id);
          }}
          onPointerOver={(e) => {
            if (!active) return;
            e.stopPropagation();
            setGame({ selectedSpot: spot.id });
          }}
        />
      ))}
    </group>
  );
}
