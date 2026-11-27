// Every story hiding place's search close-up with its preposition labels, both floors.
// Checks each close-up's labels: overlapping each other, off screen, or under a HUD panel.
// Saves screenshots and report.json to .tmp/markers/<size>.
// Usage: node scripts/markers.mjs [baseUrl] [WxH] [--touch] [--gpu] [--room=bedroom]
//   (needs a dev or preview server; without a size: 1366x768 and 1024x600)
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith("--") && !/^\d+x\d+$/.test(a)) ?? "http://127.0.0.1:5199/";
const gpu = args.includes("--gpu");
const roomOnly = args.find((a) => a.startsWith("--room="))?.slice(7);
const one = args.find((a) => /^\d+x\d+$/.test(a));
const sizes = one ? [{ size: one, touch: args.includes("--touch") }] : [{ size: "1366x768" }, { size: "1024x600" }];
const STORY_ROOMS = ["bedroom", "dining", "storage", "library", "playroom", "bathroom", "music", "attic"];
const stubsSrc = fs.readFileSync(path.join(root, "tests", "e2e", "stubs.ts"), "utf8");
const stubs = stubsSrc.slice(stubsSrc.indexOf("`") + 1, stubsSrc.lastIndexOf("`"));

const browser = await chromium.launch({
  args: gpu ? ["--ignore-gpu-blocklist", "--enable-gpu"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
});
const errors = [];
let problems = 0;
for (const { size, touch } of sizes) {
  const [width, height] = size.split("x").map(Number);
  const outDir = path.join(root, ".tmp", "markers", size);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: Boolean(touch), isMobile: Boolean(touch) });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${size}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${size}: ${m.text()}`));
  await page.addInitScript(stubs);
  const hook = (name, ...a) => page.evaluate(([f, x]) => window.__hh[f](...x), [name, a]);
  const until = (fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout, polling: 50 });
  await page.goto(`${base}?e2e=1&fast=1&seed=11&mode=story&intro=0`);
  await page.getByTestId("start").click();
  await until(() => window.__hh.state().phase === "explore");
  await hook("setMic", false);

  const spots = (await hook("allSpots")).filter((s) => STORY_ROOMS.includes(s.room) && (!roomOnly || s.room === roomOnly));
  const objects = [...new Map(spots.map((s) => [s.objectId, s.room])).entries()];
  // The bedroom first: walking in plays the room-entry clue; wait it out once.
  objects.sort((a, b) => (a[1] === "bedroom" ? -1 : 0) - (b[1] === "bedroom" ? -1 : 0));
  // Walk into the bedroom first and wait out its room-entry clue (the controls are held meanwhile).
  await hook("teleport", -4, -4.6, 0);
  await until(() => window.__hh.state().held);
  await until(() => !window.__hh.state().held, null, 60000);
  const report = [];
  for (const [objectId, room] of objects) {
    await hook("goTo", objectId);
    try {
      await until(() => !window.__hh.state().held && window.__hh.state().phase === "explore", null, 60000);
      await until((id) => window.__hh.state().focusId === id, objectId, 10000);
    } catch {
      report.push({ objectId, room, problem: "could not open" });
      problems++;
      continue;
    }
    await page.keyboard.press("KeyE");
    try {
      await until(() => window.__hh.state().phase === "search", null, 10000);
    } catch {
      const s = await hook("state");
      report.push({ objectId, room, problem: `E did not open: phase ${s.phase} focus ${s.focusId} held ${s.held} busy ${s.busy}` });
      console.log(size, objectId, report[report.length - 1].problem);
      problems++;
      continue;
    }
    await page.waitForTimeout(1600);
    const labels = await hook("labels");
    if (!labels.length) {
      report.push({ objectId, room, problem: "no labels in the close-up" });
      console.log(size, objectId, "no labels in the close-up");
      problems++;
    }
    const ui = await page.evaluate(() =>
      [...document.querySelectorAll(".panel, .icon-button, .touch-action, .joystick")]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }))
    );
    const rect = (l) => ({ x0: l.x - l.w / 2, y0: l.y - l.h / 2, x1: l.x + l.w / 2, y1: l.y + l.h / 2 });
    const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    const issues = [];
    for (let i = 0; i < labels.length; i++) {
      const a = rect(labels[i]);
      if (a.x0 < 0 || a.y0 < 0 || a.x1 > width || a.y1 > height) issues.push(`${labels[i].id} off screen`);
      for (const u of ui) if (hit(a, u)) issues.push(`${labels[i].id} under UI`);
      for (let j = i + 1; j < labels.length; j++) if (hit(a, rect(labels[j]))) issues.push(`${labels[i].id} overlaps ${labels[j].id}`);
    }
    const file = `${room}-${objectId.split(".")[1]}.png`;
    await page.screenshot({ path: path.join(outDir, file) });
    report.push({ objectId, room, file, labels: labels.map((l) => ({ id: l.id, x: Math.round(l.x), y: Math.round(l.y), h: Math.round(l.h) })), issues: [...new Set(issues)] });
    if (issues.length) {
      problems++;
      console.log(size, objectId, issues.join("; "));
    }
    await page.keyboard.press("Escape");
    await until(() => window.__hh.state().phase === "explore");
  }
  // The clue after one empty search: the noun in Japanese under it.
  if (!roomOnly || roomOnly === "bedroom") {
    await hook("goTo", "bedroom.desk");
    await until(() => window.__hh.state().focusId === "bedroom.desk");
    await page.keyboard.press("KeyE");
    await until(() => window.__hh.state().phase === "search");
    await page.waitForTimeout(1300);
    const p = await hook("screenOf", "bedroom.desk.on");
    await page.mouse.click(p.x, p.y);
    await page.getByTestId("clue-ja").waitFor({ timeout: 20000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(outDir, "zz-clue-japanese.png") });
    console.log(size, "clue-ja:", await page.getByTestId("clue-ja").textContent());
  }
  fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify(report, null, 1));
  console.log(size, `${objects.length} close-ups`, `${report.filter((r) => r.issues?.length || r.problem).length} with issues`);
  await context.close();
}
await browser.close();
console.log(errors.length ? `errors:\n${errors.join("\n")}` : "no page errors");
process.exit(problems ? 1 : 0);
