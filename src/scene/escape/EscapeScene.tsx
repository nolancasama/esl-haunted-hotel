import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { getEscape, startEscape, tickEscape, useEscape } from "../../game/escape/session";
import type { Point } from "../../game/escape/types";
import { getGame, setGame, useGame } from "../../game/store";
import { Room } from "./Room";
import { EscapeCamera } from "./EscapeCamera";
import { EscapeDetectives } from "./EscapeDetectives";
import { EscapeGhost } from "./EscapeGhost";
import { EscapeFx } from "./EscapeFx";

/**
 * Escape mode's whole 3D view. Section geometry rebuilds when the section changes (behind the
 * session's fade); everything that moves reads the run every frame without React re-renders.
 */
export function EscapeScene() {
  const sectionId = useEscape((s) => s.run?.section.id ?? null);
  const cones = useMemo<Point[][]>(() => [], [sectionId]);
  const scene = useThree((s) => s.scene);
  useFrame((_, dt) => tickEscape(dt), -10);
  // A `?mode=escape` link starts straight away; the entry screen starts every other run.
  useEffect(() => {
    const link = getGame().escapeLink;
    if (link && !getEscape().run) {
      startEscape(link);
      setGame({ escapeLink: null });
    }
  }, []);
  // Library fog: a little warmer and further than the hotel's, so the far wall stays readable.
  useEffect(() => {
    const before = scene.fog;
    scene.fog = new THREE.Fog("#140c20", 26, 60);
    return () => { scene.fog = before; };
  }, [scene]);
  const settingsOpen = useGame((s) => s.settingsOpen);
  void settingsOpen;
  const run = getEscape().run;
  if (!run || !sectionId) return null;
  return <>
    <Room key={sectionId} section={run.section} cones={cones} />
    <EscapeDetectives count={run.detectives.length} sectionId={sectionId} cones={cones} />
    <EscapeGhost />
    <EscapeFx section={run.section} />
    <EscapeCamera />
  </>;
}
