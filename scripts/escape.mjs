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
  const renderFrames = (n = 6) => page.evaluate((n) => new Promise((resolve) => {
    let count = 0;
    function frame() { if (++count >= n) resolve(); else requestAnimationFrame(frame); }
    requestAnimationFrame(frame);
  }), n);
  async function shot(label, valid) {
    await speed(0); await renderFrames();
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
    await command("moveTo", { x, z }, sprint); await speed(1);
    await until("waypoint reached without capture", (s) => s.run?.status !== "playing" || s.run.ghost.path.length === 0);
    if ((await state()).run.status === "captured") throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: captured during safe route`);
  }
  async function wait(seconds) {
    const target = (await state()).run.time + seconds;
    await speed(1);
    try {
      await page.waitForFunction((target) => {
        if (window.__escape().run.time < target) return false;
        window.escTimeScale(0); return true;
      }, target, { timeout: 90_000 });
    } catch (e) { throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: simulation time ${target}: ${e.message}`); }
  }
  async function hide(id, hold = 0, capturePanel = false, captureHidden = false) {
    await command("hide", id); await speed(1);
    await until("English panel opened", (s) => Boolean(s.run?.english));
    const s = await state(), h = s.run.section.hides.find((h) => h.id === id);
    if (s.run.english.hideId !== id) throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: wrong English hide`);
    if (capturePanel) await shot("english-panel", (s) => s.run?.english?.hideId === id);
    await page.getByTestId(`escape-word-${h.prep}`).click();
    await until("ghost concealed after tile answer", (s) => Boolean(s.run?.ghost.hidden) && !s.run?.english);
    if (captureHidden) await shot(`hide-${h.prep}`, (s) => s.run?.ghost.hidden === id);
    if (hold) await wait(hold);
  }
  async function haunt(id, captureMoment = false) {
    const before = (await state()).run.stats.hauntsUsed;
    await command("activate", id); await speed(1);
    try {
      await page.waitForFunction((before) => {
        if (window.__escape().run.stats.hauntsUsed <= before) return false;
        window.escTimeScale(0); return true;
      }, before, { timeout: 90_000 });
    } catch (e) { throw new Error(`HARNESS_PRECONDITION_FAILED [${size}]: haunt activated: ${e.message}`); }
    if (captureMoment) await shot("haunt-moment", (s) => s.run?.distractions[id]?.remaining > 0);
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
    // Separate representative hides keep the route timing identical to the unit-tested plan.
    for (const id of ["in-box", "under-table", "by-chair"]) {
      await open(1); await hide(id, 0, id === "in-box", true);
    }
    await open(3);
    await go(-4.5, 6.8, true); await go(7, 6.8, true); await go(7, 4.5, true);
    await hide("on-shelf", 0, false, true);
    await open(2);
    await command("moveTo", { x: -2.5, z: -3 }); await speed(1);
    await until("detective pursuing before capture", (s) => s.run?.status === "playing" && s.run.detectives.some((d) => d.mode === "pursue"));
    await command("stop");
    await shot("pursuit", (s) => s.run?.status === "playing" && s.run.detectives.some((d) => d.mode === "pursue"));
    await speed(1); await until("capture card visible", (s) => s.card === "captured");
    await shot("captured-card", (s) => s.card === "captured");

    await open(1);
    await hide("in-box", 1); await command("leave");
    await go(-3, -2.8); await go(1.7, -1.5); await haunt("bell", true);
    await go(5, -3.5, true); await go(8, -3.5, true); await go(8.8, -2, true);
    await until("Reading Room entered through exit fade", (s) => s.run?.sectionIndex === 2 && s.run.status === "playing");
    await hide("in-basket", 0.5); await command("leave");
    for (const [x, z] of [[-7.8, 5.7], [8.6, 5.7], [8.6, 2.4], [4.8, 2.4], [4.8, 0.7]]) await go(x, z);
    await haunt("radio");
    for (const [x, z] of [[7.2, -2.5], [7.2, -4.8], [4, -6.8]]) await go(x, z, true);
    await until("Bookshelf Maze entered through exit fade", (s) => s.run?.sectionIndex === 3 && s.run.status === "playing");
    await hide("in-box", 1); await command("leave");
    await go(-4.5, 6.8); await go(-4.5, 2); await go(-4.5, 0);
    await wait(0.5); await haunt("books-2"); await wait(2.5);
    for (const [x, z] of [[-4.5, -2], [7.5, -2], [8.5, -5], [9.8, -5]]) await go(x, z, true);
    await until("area cleared card visible", (s) => s.card === "areaComplete");
    await shot("cleared-card", (s) => s.card === "areaComplete");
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
