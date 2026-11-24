/** Held keys (by physical code, so WASD works on JIS keyboards and with the IME on). */
export const keys = new Set<string>();

/** Keys held through a moment when the controls were held (Boo's room-entry clue): ignored until released. */
const stale = new Set<string>();

/** Everything held right now stops counting for movement until it is let go and pressed again. */
export function ignoreHeldKeys() {
  for (const k of keys) stale.add(k);
}

export function keyboardMove(): { x: number; y: number } {
  let x = 0;
  let y = 0;
  const on = (code: string) => keys.has(code) && !stale.has(code);
  if (on("KeyW") || on("ArrowUp")) y += 1;
  if (on("KeyS") || on("ArrowDown")) y -= 1;
  if (on("KeyA") || on("ArrowLeft")) x -= 1;
  if (on("KeyD") || on("ArrowRight")) x += 1;
  return { x, y };
}

function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return Boolean(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable));
}

/** Install listeners. `onPress` receives fresh presses only (no auto-repeat). */
export function installKeyboard(onPress: (code: string, e: KeyboardEvent) => void): () => void {
  const down = (e: KeyboardEvent) => {
    if (isTyping(e)) return;
    const fresh = !keys.has(e.code) && !e.repeat;
    keys.add(e.code);
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    if (fresh) onPress(e.code, e);
  };
  const up = (e: KeyboardEvent) => {
    keys.delete(e.code);
    stale.delete(e.code);
  };
  const blur = () => {
    keys.clear();
    stale.clear();
  };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", blur);
  };
}
