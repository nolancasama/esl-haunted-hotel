import { expect, test, type Page } from "@playwright/test";
import { boot, clickMarker, hook, openCloseUp, setSpeech, waitAnswered, waitPhase } from "./helpers";

// Room entry: the controls are held while Boo asks and answers; the first room also gets a
// look-around from the player's eyes (once per playthrough).

type V3 = { x: number; y: number; z: number };
interface Frame {
  t: number;
  raf: boolean;
  phase: string;
  held: boolean;
  look: { eye: V3; from: number; to: number } | null;
  mode: string;
  cam: V3;
  target: V3;
  player: { x: number; z: number; opacity: number; frozen: boolean; speed: number };
  line: string | null;
  clueShown: boolean;
  path: boolean;
}

/**
 * Sample the state once per rendered frame (`raf`: camera smoothness) and every 20 ms (short-lived
 * things such as a subtitle: software rendering draws only a few frames a second), until `stopRec`.
 */
async function record(page: Page) {
  await page.evaluate(() => {
    type Api = { __hh: { state(): Record<string, unknown> & { player: Record<string, unknown> } } };
    const w = window as unknown as Api & { frames: unknown[]; recording: boolean };
    w.frames = [];
    w.recording = true;
    const sample = (raf: boolean) => {
      const s = w.__hh.state() as Record<string, any>;
      w.frames.push({
        t: performance.now(),
        raf,
        phase: s.phase,
        held: s.held,
        look: s.lookAround,
        mode: s.cameraMode,
        cam: s.cameraPos,
        target: s.cameraTarget,
        player: { x: s.player.x, z: s.player.z, opacity: s.player.opacity, frozen: s.player.frozen, speed: s.player.speed },
        line: s.line?.en ?? null,
        clueShown: s.clueShown,
        path: Boolean(s.player.destination)
      });
    };
    const timer = window.setInterval(() => {
      if (!w.recording) window.clearInterval(timer);
      else sample(false);
    }, 20);
    const frame = () => {
      if (!w.recording) return;
      sample(true);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

async function stopRec(page: Page): Promise<Frame[]> {
  return page.evaluate(() => {
    const w = window as unknown as { frames: Frame[]; recording: boolean };
    w.recording = false;
    return w.frames;
  });
}

const st = (page: Page) => page.evaluate(() => (window as unknown as { __hh: { state(): Record<string, any> } }).__hh.state());

/** Only click the 3D scene itself (not a HUD button that happens to be over the projected point). */
const onCanvas = (page: Page, at: { x: number; y: number }) =>
  page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.tagName === "CANVAS", at);

const waitHeld = (page: Page, on: boolean, timeout = 30_000) =>
  page.waitForFunction((v) => (window as unknown as { __hh: { state(): { held: boolean } } }).__hh.state().held === v, on, { timeout });

/** Walk in through the bedroom door (from the lobby side). */
async function enterBedroom(page: Page) {
  await hook(page, "teleport", -4, -3.4, 0, Math.PI);
  await page.waitForTimeout(250);
  await hook(page, "teleport", -4, -4.45, 0, Math.PI);
}

async function catchCurrent(page: Page) {
  await waitPhase(page, "explore");
  const s = await st(page);
  await openCloseUp(page, s.clue.objectId);
  await clickMarker(page, s.clue.spotId);
  await waitPhase(page, "answer");
  await setSpeech(page, { say: `it's ${s.clue.prep} the ${s.clue.noun}` });
  await page.keyboard.press("Space");
  await waitAnswered(page, s.clue.prep);
  await page.waitForFunction(() => {
    const x = (window as unknown as { __hh: { state(): { phase: string; busy: boolean } } }).__hh.state();
    return x.phase === "explore" && !x.busy;
  }, null, { timeout: 40_000 });
}

test.describe.configure({ timeout: 240_000 });

test("the bedroom: held still, a left-to-right look from the eyes, then the normal view and free controls", async ({ page }) => {
  const errors = await boot(page, "&mode=story&intro=0&chapter=1");
  await page.getByTestId("start").click();
  await waitPhase(page, "explore");
  // Real pacing (the suite runs at 4x): the camera's blend into the eyes needs its full 1.2 s.
  await hook(page, "setPace", 1);
  await record(page);
  await enterBedroom(page);
  await waitHeld(page, true);

  // Try everything while it plays: keys (one held down), a floor tap, a furniture click, R.
  await page.keyboard.press("KeyW");
  await page.keyboard.press("KeyE");
  await page.keyboard.press("KeyR");
  await page.keyboard.down("KeyD");
  const bed = await hook<{ x: number; y: number } | null>(page, "project", -6, 0.5, -9.75);
  const floor = await hook<{ x: number; y: number } | null>(page, "project", -2, 0, -8);
  for (let i = 0; i < 4; i++) {
    for (const at of [bed, floor]) if (at && (await onCanvas(page, at))) await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(150);
  }
  await waitHeld(page, false, 40_000);
  const frames = await stopRec(page);

  const heldFrames = frames.filter((f) => f.held);
  expect(heldFrames.length).toBeGreaterThan(5);
  for (const f of heldFrames) expect(f.phase).toBe("busy");

  // The player stands still inside the door, clear of the open leaf (after a short step in).
  const stand = heldFrames[heldFrames.length - 1].player;
  expect(stand.z).toBeLessThan(-5.4);
  expect(stand.z).toBeGreaterThan(-6.0);
  const settled = heldFrames.filter((f) => f.t > heldFrames[0].t + 2500);
  for (const f of settled) expect(Math.hypot(f.player.x - stand.x, f.player.z - stand.z)).toBeLessThan(0.05);
  for (const f of heldFrames) expect(f.path).toBe(false);

  // At the eyes: the camera sits at the player's position and eye height, the body is not drawn,
  // and the view turns from the left (-x) to the right (+x) without moving the camera.
  const lookFrames = frames.filter((f) => f.look);
  expect(lookFrames.length).toBeGreaterThan(5);
  const eye = lookFrames[0].look!.eye;
  const atEye = lookFrames.filter((f) => Math.hypot(f.cam.x - eye.x, f.cam.y - eye.y, f.cam.z - eye.z) < 0.08);
  expect(atEye.length).toBeGreaterThan(3);
  for (const f of atEye) {
    expect(f.cam.y).toBeGreaterThan(1.0);
    expect(f.cam.y).toBeLessThan(1.3);
    expect(f.player.opacity).toBeLessThan(0.1);
  }
  const side = atEye.map((f) => f.target.x - f.cam.x);
  expect(Math.min(...side)).toBeLessThan(-1);
  expect(Math.max(...side)).toBeGreaterThan(1);
  expect(side.indexOf(Math.min(...side))).toBeLessThan(side.indexOf(Math.max(...side)));
  // No cut: the camera glides in and out. Software rendering draws only a few frames a second, and an
  // eased frame (0.1 s cap) closes about 30-40% of what is left; a cut would cover all of it in one frame.
  const scene = frames.slice(frames.indexOf(heldFrames[0]), frames.indexOf(heldFrames[heldFrames.length - 1]) + 1).filter((f) => f.raf);
  const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const travel = Math.min(dist(scene[0].cam, eye), dist(eye, scene[scene.length - 1].cam));
  expect(travel).toBeGreaterThan(3);
  for (let i = 1; i < scene.length; i++) expect(dist(scene[i].cam, scene[i - 1].cam)).toBeLessThan(travel * 0.5);

  // Boo asked and answered; the clue card is up.
  expect(heldFrames.some((f) => f.line === "Where is the ghost?")).toBe(true);
  const after = await st(page);
  expect(after.settingsOpen).toBe(false);
  expect(after.clueShown).toBe(true);
  expect(after.phase).toBe("explore");
  expect(after.cameraMode).toBe("follow");
  expect(after.lookAround).toBeNull();
  expect(after.searchId).toBeNull();
  expect(after.player.destination).toBeNull();
  // Back above and behind the player in the room's normal view, the player visible again.
  await page.waitForTimeout(800);
  const view = await st(page);
  expect(view.cameraPos.y).toBeGreaterThan(3);
  expect(view.player.opacity).toBeGreaterThan(0.9);

  // D was held through it (and still is): it does not walk the player from where the hold left them ...
  expect(Math.abs(after.player.x - stand.x)).toBeLessThan(0.05);
  expect(Math.abs(view.player.x - stand.x)).toBeLessThan(0.05);
  await page.waitForTimeout(600);
  expect(Math.abs((await st(page)).player.x - stand.x)).toBeLessThan(0.05);
  await page.keyboard.up("KeyD");
  // ... but a fresh press does (A: towards the open floor on the left).
  await page.keyboard.down("KeyA");
  await page.waitForFunction((x) => Math.abs((window as unknown as { __hh: { state(): { player: { x: number } } } }).__hh.state().player.x - x) > 0.3, after.player.x, { timeout: 10_000 });
  await page.keyboard.up("KeyA");

  // Out and back in: no hold, no look-around the second time.
  await record(page);
  await hook(page, "teleport", -4, -3.0, 0, 0);
  await page.waitForTimeout(400);
  await hook(page, "teleport", -4, -5.0, 0, Math.PI);
  await page.waitForTimeout(1500);
  const again = await stopRec(page);
  expect(again.some((f) => f.held || f.look)).toBe(false);
  expect(errors).toEqual([]);
});

test("the next room holds the controls for Boo's clue without the look-around", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await boot(page, "&mode=story&intro=0&chapter=1");
  await page.getByTestId("start").click();
  await waitPhase(page, "explore");
  await enterBedroom(page);
  await waitHeld(page, true);
  await waitHeld(page, false, 40_000);
  await catchCurrent(page); // Sleepy
  expect((await st(page)).ghost).toBe("hungry");
  await record(page);
  await hook(page, "teleport", 4, -3.4, 0, Math.PI);
  await page.waitForTimeout(250);
  await hook(page, "teleport", 4, -4.45, 0, Math.PI);
  await waitHeld(page, true);
  await page.keyboard.down("KeyA");
  await waitHeld(page, false, 40_000);
  const frames = await stopRec(page);
  const heldFrames = frames.filter((f) => f.held);
  expect(heldFrames.length).toBeGreaterThan(0);
  expect(frames.some((f) => f.look)).toBe(false);
  for (const f of heldFrames) {
    expect(f.mode).toBe("follow");
    expect(f.phase).toBe("busy");
  }
  expect(heldFrames.some((f) => f.line === "Where is the ghost?")).toBe(true);
  // Held A does not carry over.
  const s = await st(page);
  expect(s.phase).toBe("explore");
  await page.waitForTimeout(500);
  expect(Math.abs((await st(page)).player.x - s.player.x)).toBeLessThan(0.05);
  await page.keyboard.up("KeyA");
  expect(errors).toEqual([]);
});

test("without speech synthesis the hold still ends", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", { value: undefined, configurable: true });
  });
  const errors = await boot(page, "&mode=story&intro=0&chapter=1");
  await page.getByTestId("start").click();
  await waitPhase(page, "explore");
  await enterBedroom(page);
  await waitHeld(page, true);
  await waitHeld(page, false, 40_000);
  const s = await st(page);
  expect(s.phase).toBe("explore");
  expect(s.clueShown).toBe(true);
  expect(s.player.frozen).toBe(false);
  expect(errors).toEqual([]);
});

test("speech that never reports an end does not leave the player stuck", async ({ page }) => {
  test.setTimeout(120_000);
  // The stubbed voice never finishes (like a Chromebook that drops onend): the watchdogs end each line.
  await page.addInitScript(() => {
    (window as unknown as { __ttsMs: number }).__ttsMs = 1e9;
  });
  const errors = await boot(page, "&mode=story&intro=0&chapter=1");
  await page.getByTestId("start").click();
  await waitPhase(page, "explore", 60_000);
  await enterBedroom(page);
  await waitHeld(page, true);
  await waitHeld(page, false, 60_000);
  const s = await st(page);
  expect(s.phase).toBe("explore");
  expect(s.cameraMode).toBe("follow");
  expect(errors).toEqual([]);
});

test("leaving for the title mid-look leaves nothing behind, and a new game plays the look again", async ({ page }) => {
  const errors = await boot(page, "&mode=story&intro=0&chapter=1");
  await page.getByTestId("start").click();
  await waitPhase(page, "explore");
  await enterBedroom(page);
  await page.waitForFunction(() => Boolean((window as unknown as { __hh: { state(): { lookAround: unknown } } }).__hh.state().lookAround), null, { timeout: 30_000 });
  await page.getByTestId("settings").click();
  await page.getByRole("button", { name: /^Title/ }).click();
  await expect(page.getByTestId("start")).toBeVisible();
  const title = await st(page);
  expect(title.held).toBe(false);
  expect(title.lookAround).toBeNull();
  expect(title.cameraMode).toBe("follow");
  // A new game: free to move, and the first room's look-around plays again in this playthrough.
  await page.getByTestId("start").click();
  await waitPhase(page, "explore");
  const fresh = await st(page);
  expect(fresh.held).toBe(false);
  expect(fresh.roomLookShown).toBe(false);
  await enterBedroom(page);
  await page.waitForFunction(() => Boolean((window as unknown as { __hh: { state(): { lookAround: unknown } } }).__hh.state().lookAround), null, { timeout: 30_000 });
  await waitHeld(page, false, 40_000);
  expect((await st(page)).phase).toBe("explore");
  expect(errors).toEqual([]);
});
