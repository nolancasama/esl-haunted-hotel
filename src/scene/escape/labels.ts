import * as THREE from "three";

const cache = new Map<string, THREE.CanvasTexture>();

/** A storybook speech-bubble badge ("?", "!", "Boo!", "in"): dark pill, gold rim, bright word. */
export function badgeTexture(text: string, fill = "#291b3e", ink = "#fff2c8", rim = "#f4d58b"): THREE.CanvasTexture {
  const key = `${text}|${fill}|${ink}|${rim}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  const wide = text.length > 2;
  canvas.width = wide ? 256 : 128; canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(6, 6, canvas.width - 12, 116, 52); ctx.fill();
  ctx.strokeStyle = rim; ctx.lineWidth = 7; ctx.stroke();
  ctx.fillStyle = ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `900 ${wide ? 62 : 84}px system-ui, 'Segoe UI', sans-serif`;
  ctx.fillText(text, canvas.width / 2, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

/** Aspect (width / height) of a badge texture, for sprite scaling. */
export const badgeAspect = (text: string) => (text.length > 2 ? 2 : 1);
