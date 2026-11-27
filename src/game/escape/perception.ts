import { random } from "../hideSeek/random";
import { distance } from "./geometry";
import { concealment } from "./hiding";
import type { Point, RunState, Stimulus } from "./types";
import { hasLineOfSight, inVisionCone, sightRange } from "./vision";

/** Uniform disk blur; sound never tells a detective an exact hidden position. */
function blurredNoise(run: RunState, position: Point): Point {
  const angle = random(run) * Math.PI * 2;
  const radius = Math.sqrt(random(run));
  return { x: position.x + Math.sin(angle) * radius, z: position.z + Math.cos(angle) * radius };
}

/** The sole observation boundary for ghost truth. A zero-strength sight is a
 * pursuit LOS update outside the cone; it cannot fill the detection meter. */
export function perceive(run: RunState, dt: number): { stimuli: Record<string, Stimulus[]>; capturedBy: string | null } {
  const stimuli: Record<string, Stimulus[]> = Object.fromEntries(run.detectives.map((detective) => [detective.id, []]));
  let capturedBy: string | null = null;
  if (run.english || run.status !== "playing" || !(dt > 0) || !Number.isFinite(dt)) return { stimuli, capturedBy };
  const { ghost, section } = run;
  const hide = section.hides.find((entry) => entry.id === ghost.hidden);
  let noise: Point | null = null;
  if (ghost.moving && ghost.sprint && !ghost.hidden) {
    run.noiseTimer += dt;
    if (run.noiseTimer >= 0.5 - 1e-9) {
      run.noiseTimer = Math.max(0, run.noiseTimer - 0.5);
      noise = blurredNoise(run, ghost);
      run.events.push({ type: "noise", x: ghost.x, z: ghost.z, loudness: 3.5 });
    }
  } else run.noiseTimer = 0;
  for (const detective of run.detectives) {
    const gap = distance(detective, ghost);
    const exposure = hide ? concealment(hide, gap) : 1;
    const lineOfSight = exposure > 0 && hasLineOfSight(section, detective, ghost);
    const cone = inVisionCone(detective, ghost, sightRange(section, detective), section.detection.halfAngle);
    if (lineOfSight && (cone || detective.mode === "pursue")) stimuli[detective.id].push({
      kind: "sight", x: ghost.x, z: ghost.z,
      strength: cone ? exposure * (ghost.sprint && ghost.moving ? 1.5 : 1) : 0
    });
    if (noise && gap <= 3.5) stimuli[detective.id].push({ kind: "noise", ...noise, loudness: 3.5 });
    if (capturedBy === null && detective.mode === "pursue" && detective.stunned <= 0 &&
      !detective.resumePursue && lineOfSight && gap <= 0.7 + 1e-9) capturedBy = detective.id;
  }
  return { stimuli, capturedBy };
}
