// The first room's entrance (Boo's clue with the controls held, the look-around from the eyes)
// at each stage, plus the next room's held clue without the look-around. Saves to .tmp/entry/<size>.
// Usage: node scripts/entry.mjs [baseUrl] [WxH] [--touch] [--gpu]   (needs a dev or preview server)
// Without a size: 1366x768, 1024x600 and 844x390 touch.
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith("--") && !/^\d+x\d+$/.test(a)) ?? "http://127.0.0.1:5199/";
const gpu = args.includes("--gpu");
const one = args.find((a) => /^\d+x\d+$/.test(a));
const sizes = one ? [{ size: one, touch: args.includes("--touch") }] : [{ size: "1366x768" }, { size: "1024x600" }, { size: "844x390", touch: true }];
const stubsSrc = fs.readFileSync(path.join(root, "tests", "e2e", "stubs.ts"), "utf8");
const stubs = stubsSrc.slice(stubsSrc.indexOf("`") + 1, stubsSrc.lastIndexOf("`"));

const browser = await chromium.launch({
  args: gpu ? ["--ignore-gpu-blocklist", "--enable-gpu"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
});
const errors = [];
for (const { size, touch } of sizes) {
  const [width, height] = size.split("x").map(Number);
  const outDir = path.join(root, ".tmp", "entry", size);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: Boolean(touch), isMobile: Boolean(touch) });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${size}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${size}: ${m.text()}`));
  // Speech takes a realistic time (about a second a line), so the look-around and the lines line up as in class.
  await page.addInitScript(`${stubs};window.__ttsMs = 1300;`);
  const hook = (name, ...a) => page.evaluate(([f, x]) => window.__hh[f](...x), [name, a]);
  const st = () => page.evaluate(() => window.__hh.state());
  const until = (fn, arg, timeout = 60000) => page.waitForFunction(fn, arg, { timeout, polling: 30 });
  let n = 0;
  const shot = async (name) => {
    await page.screenshot({ path: path.join(outDir, `${String(++n).padStart(2, "0")}-${name}.png`) });
    const s = await st();
    console.log(size, n, name, JSON.stringify({ held: s.held, phase: s.phase, cam: s.cameraPos, opacity: +s.player.opacity.toFixed(2), line: s.line?.en ?? null }));
  };

  await page.goto(`${base}?e2e=1&seed=11&mode=story&intro=0&chapter=1`);
  await page.getByTestId("start").click();
  await until(() => window.__hh.state().phase === "explore");
  await page.waitForTimeout(1200);
  await hook("teleport", -4, -2.4, 0, Math.PI);
  await page.waitForTimeout(1500);
  await shot("lobby-before");
  await hook("teleport", -4, -3.4, 0, Math.PI);
  await page.waitForTimeout(300);
  await hook("teleport", -4, -4.45, 0, Math.PI);
  await until(() => window.__hh.state().held);
  await shot("held-entering");
  // Partway down to the eyes.
  await until(() => window.__hh.state().cameraPos.y < 3.4);
  await shot("blend-in");
  await until(() => {
    const s = window.__hh.state();
    return s.lookAround && s.cameraPos.y < 1.3 && s.time >= s.lookAround.t0;
  });
  await shot("look-left");
  await until(() => {
    const s = window.__hh.state();
    return s.lookAround && s.time >= s.lookAround.t0 + s.lookAround.dur * 0.5;
  });
  await shot("look-middle");
  await until(() => {
    const s = window.__hh.state();
    return s.lookAround && s.time >= s.lookAround.t0 + s.lookAround.dur * 0.97;
  });
  await shot("look-right");
  await until(() => !window.__hh.state().lookAround);
  await until(() => window.__hh.state().cameraPos.y > 2.2);
  await shot("rising");
  await until(() => window.__hh.state().cameraMode === "follow");
  await page.waitForTimeout(400);
  await shot("clue-held");
  await until(() => !window.__hh.state().held);
  await page.waitForTimeout(900);
  await shot("free");

  // The next room: held for the clue, normal camera.
  await hook("jump", 1);
  await until(() => window.__hh.state().phase === "explore" && window.__hh.state().ghost === "hungry");
  await hook("teleport", 4, -3.4, 0, Math.PI);
  await page.waitForTimeout(1500);
  await hook("teleport", 4, -4.45, 0, Math.PI);
  await until(() => window.__hh.state().held);
  await until(() => window.__hh.state().line?.en === "Where is the ghost?" || window.__hh.state().clueShown);
  await shot("dining-held");
  await until(() => !window.__hh.state().held);
  await page.waitForTimeout(600);
  await shot("dining-free");
  await context.close();
}
await browser.close();
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
