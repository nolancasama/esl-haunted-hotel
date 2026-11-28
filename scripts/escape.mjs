// Controller-owned visual acceptance. Requires the dev server on port 5199.
// Usage: node scripts/escape.mjs [baseUrl] [WxH] [--touch] [--gpu]
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const base = (args.find((a) => /^https?:/.test(a)) ?? "http://localhost:5199/").replace(/\/$/, "");
const requested = args.find((a) => /^\d+x\d+$/.test(a));
const viewports = requested ? [{ size: requested, touch: args.includes("--touch") }] : [
  { size: "1366x768", touch: false }, { size: "1024x600", touch: false }, { size: "844x390", touch: true }
];
const source = fs.readFileSync(path.join(root, "tests/e2e/stubs.ts"), "utf8");
const stubs = source.slice(source.indexOf("`") + 1, source.lastIndexOf("`"));
const plans = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/escape-plans.json"), "utf8"));
const gpu = args.includes("--gpu");
const browser = await chromium.launch({ args: [
  ...gpu ? [] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"
] });

async function capture({ size, touch }) {
  const [width, height] = size.split("x").map(Number);
  const dir = path.join(root, ".tmp/escape", size);
  fs.mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [], frames = [], performanceBySection = [];
  let sequence = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(stubs);
  await page.addInitScript(() => {
    localStorage.setItem("hh.hideseek.v1", "1");
    localStorage.setItem("hh.settings.v1", JSON.stringify({ mic: false, japanese: true, englishLevel: "standard" }));
  });
  const state = () => page.evaluate(() => window.__escape());
  const speed = (n) => page.evaluate((n) => window.escTimeScale(n), n);
  const until = async (description, predicate, freeze = true) => {
    try {
      await page.waitForFunction(({ source, freeze }) => {
        const s = window.__escape?.();
        if (!s || !new Function("s", `return (${source})(s)`)(s)) return false;
        if (freeze) window.escTimeScale(0);
        return true;
      }, { source: predicate.toString(), freeze }, { timeout: 90_000 });
    } catch (e) { throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: ${description}: ${e.message}`); }
  };
  const command = async (name, ...params) => {
    const result = await page.evaluate(([name, params]) => window.escCommand(name, ...params), [name, params]);
    if (!result?.ok) throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: command ${name}: ${JSON.stringify(result)}`);
  };
  // Match the e2e walkthrough's fixed simulation ticks while the browser renders normally.
  async function advance(description, predicate) {
    const result = await page.evaluate((source) => {
      const reached = new Function("s", `return (${source})(s)`);
      let s = window.__escape();
      for (let tick = 0; tick < 600 && !reached(s) && s.run?.status === "playing" && !s.run.english; tick++) {
        window.escTick();
        s = window.__escape();
      }
      return { ok: reached(s), status: s.run?.status, time: s.run?.time };
    }, predicate.toString());
    if (!result.ok || result.status === "captured") {
      throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: ${description}: ${JSON.stringify(result)}`);
    }
    return result.status;
  }
  const renderFrames = (n = 6) => page.evaluate((n) => new Promise((resolve) => {
    let count = 0;
    function frame() { if (++count >= n) resolve(); else requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
  }), n);
  async function shot(label, valid) {
    await speed(0);
    await page.waitForFunction(() => {
      const overlay = document.querySelector(".fade");
      return !overlay || Number(getComputedStyle(overlay).opacity) === 0;
    });
    await renderFrames();
    if (!await valid(await state())) throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: ${label} missing before capture`);
    const measurements = await page.evaluate(() => {
      const ids = ["escape-entry", "escape-hud", "escape-english", "escape-subtitle", "escape-toast", "escape-captured", "escape-cleared", "escape-menu"];
      const boxes = {}, clipped = [], internalOverflow = [];
      for (const id of ids) {
        const node = document.querySelector(`[data-testid="${id}"]`);
        if (!node?.getClientRects().length) continue;
        const r = node.getBoundingClientRect();
        boxes[id] = { x: r.x, y: r.y, width: r.width, height: r.height };
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) clipped.push(id);
        if (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1) internalOverflow.push(id);
      }
      return { state: window.__escape(), renderer: window.__hh.stats(), boxes, clipped, internalOverflow,
        documentOverflow: { x: document.documentElement.scrollWidth > innerWidth, y: document.documentElement.scrollHeight > innerHeight } };
    });
    const file = `${String(++sequence).padStart(2, "0")}-${label}.png`;
    await page.screenshot({ path: path.join(dir, file) });
    if (!await valid(await state())) throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: ${label} missing after capture`);
    frames.push({ file, ...measurements });
    console.log("saved", path.relative(root, path.join(dir, file)));
  }
  async function open(section) {
    await page.goto(`${base}/?e2e=1&fast=1&mode=escape&section=${section}&seed=4`);
    await until("linked section is playing", (s) => s.run?.status === "playing");
    if ((await state()).run.sectionIndex !== section) throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: wrong linked section`);
    await command("restart");
    await renderFrames(12);
  }
  async function measureSection() {
    const measurement = await page.evaluate(() => new Promise((resolve) => {
      const times = []; let previous = null;
      function frame(now) {
        if (previous !== null) times.push(now - previous);
        previous = now;
        if (times.length < 60) { requestAnimationFrame(frame); return; }
        const sorted = [...times].sort((a, b) => a - b);
        resolve({ section: window.__escape().run.sectionIndex, title: window.__escape().run.section.title.en,
          msPerFrame: times.reduce((a, b) => a + b, 0) / times.length, p95MsPerFrame: sorted[Math.floor(sorted.length * 0.95)],
          sampleFrames: times.length, renderer: window.__hh.stats() });
      }
      requestAnimationFrame(frame);
    }));
    performanceBySection.push(measurement);
  }
  async function go(x, z, sprint = false) {
    await command("moveTo", { x, z }, sprint);
    const status = await advance(`waypoint ${x},${z} reached`, (s) => s.run?.status !== "playing" || s.run.ghost.path.length === 0);
    return status !== "sectionComplete" && status !== "areaComplete";
  }
  async function wait(seconds) {
    const elapsed = await page.evaluate((seconds) => {
      const start = window.__escape().run.time;
      let run = window.__escape().run;
      while (run.status === "playing" && run.time < start + seconds - 1e-7) {
        window.escTick();
        const next = window.__escape().run;
        if (next.time <= run.time) break;
        run = next;
      }
      return run.status === "playing" && run.time >= start + seconds - 1e-7;
    }, seconds);
    if (!elapsed) throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: stopped during a ${seconds}s wait`);
  }
  async function hide(id, hold = 0, capturePanel = false) {
    await command("hide", id);
    await advance("English panel opened", (s) => Boolean(s.run?.english));
    const s = await state(), h = s.run.section.hides.find((h) => h.id === id);
    if (s.run.english.hideId !== id) throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: wrong English hide`);
    if (capturePanel) await shot("english-panel", (s) => s.run?.english?.hideId === id);
    await page.getByTestId(`escape-word-${h.prep}`).click();
    await until("ghost concealed after tile answer", (s) => Boolean(s.run?.ghost.hidden) && !s.run?.english);
    const label = h.prep === "by" || h.prep === "on" ? `section-${s.run.sectionIndex}-hide-${id}` : `hide-${h.prep}`;
    await shot(label, (s) => s.run?.ghost.hidden === id);
    if (hold) await wait(hold);
  }
  async function haunt(id, captureMoment = false) {
    const before = (await state()).run.stats.hauntsUsed;
    await command("activate", id);
    if ((await state()).run.stats.hauntsUsed !== before + 1) {
      throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: haunt ${id} out of reach`);
    }
    if (captureMoment) await shot("haunt-moment", (s) => s.run?.distractions[id]?.remaining > 0);
  }
  async function playPlan(plan) {
    for (const action of plan) {
      if (action.wait !== undefined) await wait(action.wait);
      if (action.move && !await go(...action.move)) return;
      if (action.hide) {
        const { run } = await state();
        const spot = run.section.hides.find((h) => h.id === action.hide);
        if (!await go(spot.approach.x, spot.approach.z)) return;
        await hide(action.hide, action.seconds, run.sectionIndex === 1 && spot.prep === "in");
        await command("leave");
      }
      if (action.haunt) await haunt(action.haunt, action.haunt === "bell");
    }
    return true;
  }
  async function exit() {
    const { x, z } = (await state()).run.section.exit;
    await go(x, z);
  }
  try {
    await page.goto(`${base}/?e2e=1&fast=1`);
    await page.getByTestId("start").click();
    await page.getByTestId("choice-escape").click();
    await page.getByTestId("escape-entry").waitFor({ state: "visible" });
    await shot("entry", async (s) => !s.run && await page.getByTestId("escape-entry").isVisible());
    for (const section of [1, 2, 3]) {
      await open(section); await measureSection();
      await shot(`section-${section}-overview`, (s) => s.run?.sectionIndex === section && s.run.status === "playing");
    }
    await open(2);
    await command("moveTo", { x: -2.15, z: 0.7 }); await speed(1);
    await until("detective pursuing before capture", (s) => s.run?.status === "playing" && s.run.detectives.some((d) => d.mode === "pursue"));
    await command("stop");
    await shot("pursuit", (s) => s.run?.status === "playing" && s.run.detectives.some((d) => d.mode === "pursue"));
    await speed(1); await until("capture card visible", (s) => s.card === "captured");
    await shot("captured-card", (s) => s.card === "captured");

    await open(1);
    if (await playPlan(plans.reception)) await exit();
    await until("Reading Room entered through exit fade", (s) => s.run?.sectionIndex === 2 && s.run.status === "playing");
    if (await playPlan([...plans.reading, ...plans.readingPrimary])) await exit();
    await until("Bookshelf Maze entered through exit fade", (s) => s.run?.sectionIndex === 3 && s.run.status === "playing");
    if (await playPlan([...plans.maze, ...plans.mazeAlternative])) await exit();
    await until("area cleared card visible", (s) => s.card === "areaComplete");
    await shot("cleared-card", (s) => s.card === "areaComplete");

    // Separate visits keep the walkthrough timing intact and give each optional hide its own shot.
    for (const [section, route] of [
      [1, [...plans.reception.slice(0, 8), { hide: "by-cupboard" }]],
      [2, [...plans.reading.slice(0, -1), { hide: "by-cupboard" }]],
      [3, [...plans.maze.slice(0, 3), { hide: "by-bookshelf" }]],
      [3, [...plans.maze.slice(0, 3), { hide: "on-shelf" }]]
    ]) {
      await open(section);
      if (!await playPlan(route)) throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: section cleared before optional hide`);
    }
  } catch (e) {
    errors.push(e.message.startsWith("HARNESS_PRECONDITION_FAILED") ? e.message : `HARNESS_PRECONDITION_FAILED [${size}]: ${e.message}`);
    throw e;
  } finally {
    fs.writeFileSync(path.join(dir, "report.json"), JSON.stringify({ viewport: size, touch, gpu, performanceBySection, frames, errors }, null, 2));
    await context.close();
  }
  if (errors.length) throw new Error(`[${size}] browser errors: ${errors.join("; ")}`);
}
try {
  for (const viewport of viewports) await capture(viewport);
  console.log("Escape screenshots and report.json: .tmp/escape/<size>/");
} finally { await browser.close(); }
