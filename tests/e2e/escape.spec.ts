import { expect, test, type Page } from "@playwright/test";
import type { CommandResult, RunState } from "../../src/game/escape/types";
import plans from "../fixtures/escape-plans.json" with { type: "json" };
import { BROWSER_STUBS } from "./stubs";

type Snapshot = { run: RunState | null; card: "captured" | "areaComplete" | null; message: string };
type EscapeWindow = Window & {
  __escape(): Snapshot;
  escCommand(name: string, ...args: unknown[]): CommandResult;
  escTimeScale(value: number): void;
  escTick(): void;
};
const snapshot = (page: Page) => page.evaluate(() => (window as unknown as EscapeWindow).__escape());
const speed = (page: Page, n: number) => page.evaluate((value) => (window as unknown as EscapeWindow).escTimeScale(value), n);
async function until(page: Page, description: string, predicate: (s: Snapshot) => boolean, freeze = false) {
  // Check on render frames so a short pursuit/transition cannot disappear between Node polls.
  try {
    await page.waitForFunction(({ source, freeze }) => {
      const api = window as unknown as EscapeWindow;
      const s = api.__escape?.();
      if (!s || !new Function("s", `return (${source})(s)`)(s)) return false;
      if (freeze) api.escTimeScale(0);
      return true;
    }, { source: predicate.toString(), freeze }, { timeout: 90_000 });
  } catch (error) { throw new Error(`HARNESS_PRECONDITION_FAILED: ${description}: ${String(error)}`); }
}
async function command(page: Page, name: string, ...args: unknown[]) {
  const result = await page.evaluate(({ name, args }) => (window as unknown as EscapeWindow).escCommand(name, ...args), { name, args });
  expect(result, `HARNESS_PRECONDITION_FAILED: command ${name}`).toEqual({ ok: true });
}
async function advanceUntil(page: Page, description: string, predicate: (s: Snapshot) => boolean) {
  const result = await page.evaluate(source => {
    const api = window as unknown as EscapeWindow;
    const reached = new Function("s", `return (${source})(s)`) as (s: Snapshot) => boolean;
    let state = api.__escape();
    for (let tick = 0; tick < 600 && !reached(state) && state.run?.status === "playing" && !state.run.english; tick++) {
      api.escTick();
      state = api.__escape();
    }
    return { ok: reached(state), time: state.run?.time, status: state.run?.status };
  }, predicate.toString());
  expect(result, `HARNESS_PRECONDITION_FAILED: ${description}`).toMatchObject({ ok: true });
  return result.status;
}
async function open(page: Page, section = 1) {
  await page.addInitScript(BROWSER_STUBS);
  await page.addInitScript(() => localStorage.setItem("hh.settings.v1", JSON.stringify({ mic: false, japanese: true, englishLevel: "standard" })));
  await page.goto(`/?e2e=1&fast=1&mode=escape&section=${section}&seed=4`);
  await until(page, "linked section is playing", (s) => s.run?.status === "playing", true);
  expect((await snapshot(page)).run?.sectionIndex).toBe(section);
  await command(page, "restart");
}
async function go(page: Page, x: number, z: number, sprint = false) {
  await command(page, "moveTo", { x, z }, sprint);
  const status = await advanceUntil(page, `waypoint ${x},${z} reached`, (s) => Boolean(s.run && (s.run.status !== "playing" || s.run.ghost.path.length === 0)));
  expect(status).not.toBe("captured");
  return status !== "sectionComplete" && status !== "areaComplete";
}
async function waitSimulation(page: Page, seconds: number) {
  await page.evaluate(seconds => {
    const api = window as unknown as EscapeWindow;
    const target = api.__escape().run!.time + seconds;
    let run = api.__escape().run!;
    while (run.time < target - 1e-7) {
      api.escTick();
      const next = api.__escape().run!;
      if (next.status !== "playing" || next.time <= run.time) throw new Error(`Simulation stopped at ${next.time}s during a ${seconds}s wait`);
      run = next;
    }
  }, seconds);
}
async function hide(page: Page, id: string, seconds = 0) {
  await command(page, "hide", id);
  await advanceUntil(page, "English panel opened", (s) => Boolean(s.run?.english));
  const run = (await snapshot(page)).run!;
  expect(run.english?.hideId).toBe(id);
  const spot = run.section.hides.find((h) => h.id === id)!;
  await page.getByTestId(`escape-word-${spot.prep}`).click();
  await until(page, "tile answer concealed the ghost", (s) => Boolean(s.run?.ghost.hidden) && !s.run?.english, true);
  if (seconds) await waitSimulation(page, seconds);
}
async function haunt(page: Page, id: string) {
  const before = (await snapshot(page)).run!.stats.hauntsUsed;
  await command(page, "activate", id);
  expect((await snapshot(page)).run!.stats.hauntsUsed, `Haunt ${id} activates from the route waypoint`).toBe(before + 1);
}
async function playPlan(page: Page, route: typeof plans[keyof typeof plans]) {
  for (const action of route) {
    if ("wait" in action && action.wait !== undefined) await waitSimulation(page, action.wait);
    else if ("move" in action && action.move) {
      if (!await go(page, action.move[0], action.move[1])) return;
    }
    else if ("haunt" in action && action.haunt) await haunt(page, action.haunt);
    else if ("hide" in action && action.hide) {
      const spot = (await snapshot(page)).run!.section.hides.find(h => h.id === action.hide)!;
      if (!await go(page, spot.approach.x, spot.approach.z)) return;
      await hide(page, action.hide, action.seconds);
      expect((await snapshot(page)).run!.ghost.hidden).toBe(action.hide);
      await command(page, "leave");
    }
  }
  return true;
}
async function exit(page: Page) {
  const { x, z } = (await snapshot(page)).run!.section.exit;
  await go(page, x, z);
}
async function pursue(page: Page) {
  const run = (await snapshot(page)).run!;
  // Stand in a patrol's sight line rather than walking onto its feet: pursuit must
  // exist before capture so refusal and pursuit screenshots have a real precondition.
  await command(page, "moveTo", run.sectionIndex === 1 ? { x: 2.1, z: 2.85 } : { x: -2.15, z: 0.7 });
  await advanceUntil(page, "detective entered pursuit before capture", (s) => s.run?.status === "playing" && s.run.detectives.some((d) => d.mode === "pursue"));
  await command(page, "stop");
}

test("Escape shares the Hide & Seek lock, and both unlock flags open its entry", async ({ page }) => {
  await page.addInitScript(BROWSER_STUBS);
  await page.goto("/?e2e=1&fast=1");
  await page.getByTestId("start").click();
  await expect(page.getByTestId("choice-escape"), "HARNESS_PRECONDITION_FAILED: Escape card rendered").toBeVisible();
  await expect(page.getByTestId("choice-escape")).toBeDisabled();
  await expect(page.getByTestId("choice-escape")).toContainText("Complete Chapter 1 to unlock!");
  for (const key of ["hh.ch2.v1", "hh.hideseek.v1"]) {
    await page.evaluate((key) => { localStorage.removeItem("hh.ch2.v1"); localStorage.removeItem("hh.hideseek.v1"); localStorage.setItem(key, "1"); }, key);
    await page.reload();
    await page.getByTestId("start").click();
    await expect(page.getByTestId("choice-escape")).toBeEnabled();
    await page.getByTestId("choice-escape").click();
    await expect(page.getByTestId("escape-entry")).toBeVisible();
    expect((await snapshot(page)).run).toBeNull();
  }
});

test("a direct link bypasses the lock and real keyboard walking moves the ghost", async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => localStorage.getItem("hh.hideseek.v1"))).toBeNull();
  const from = (await snapshot(page)).run!.ghost;
  await speed(page, 1);
  await page.keyboard.down("KeyD");
  try {
    await expect.poll(async () => { const g = (await snapshot(page)).run!.ghost; return Math.hypot(g.x - from.x, g.z - from.z); }, { timeout: 30_000 }).toBeGreaterThan(0.2);
  } finally { await page.keyboard.up("KeyD"); }
});

test("entry Start resets to section 1; Continue uses saved progress", async ({ page }) => {
  await page.addInitScript(BROWSER_STUBS);
  await page.addInitScript(() => { localStorage.setItem("hh.hideseek.v1", "1"); if (!localStorage.getItem("hh.escape.v1")) localStorage.setItem("hh.escape.v1", JSON.stringify({ section: 2, cleared: false })); });
  await page.goto("/?e2e=1&fast=1");
  await page.getByTestId("start").click();
  await page.getByTestId("choice-escape").click();
  await expect(page.getByTestId("escape-continue")).toContainText("Continue (Section 2)");
  await page.getByTestId("escape-continue").click();
  await until(page, "Continue started section 2", (s) => s.run?.sectionIndex === 2, true);
  await page.getByTestId("escape-pause").click();
  await page.getByTestId("escape-title").click();
  await page.getByTestId("start").click();
  await page.getByTestId("choice-escape").click();
  await page.getByTestId("escape-start").click();
  await until(page, "Start started section 1", (s) => s.run?.sectionIndex === 1, true);
});

test("mic-free tiles hide, one wrong answer reveals only the Japanese noun, and moving leaves", async ({ page }) => {
  await open(page);
  await command(page, "hide", "in-box");
  await advanceUntil(page, "box English panel opened", (s) => s.run?.english?.hideId === "in-box");
  await expect(page.getByTestId("escape-english")).toContainText("Where are you?");
  await expect(page.getByTestId("escape-noun-ja")).toHaveCount(0);
  await page.getByTestId("escape-word-under").click();
  await until(page, "wrong answer recorded", (s) => s.run?.english?.showJapaneseNoun === true);
  await expect(page.getByTestId("escape-noun-ja")).toHaveText("box = はこ");
  await page.getByTestId("escape-word-in").click();
  await until(page, "correct tile answer hid ghost", (s) => s.run?.ghost.hidden === "in-box" && !s.run.english, true);
  await command(page, "move", { x: 1, z: 0 });
  expect((await snapshot(page)).run!.ghost.hidden).toBeNull();
  expect((await snapshot(page)).run!.english).toBeNull();
});

test("pursuit refuses hiding with the friendly toast", async ({ page }) => {
  await open(page);
  await pursue(page);
  const result = await page.evaluate(() => (window as unknown as EscapeWindow).escCommand("hide", "in-box"));
  expect(result).toEqual({ ok: false, reason: "Run first! Get out of sight!" });
  await expect(page.getByTestId("escape-toast")).toContainText("Run first! Get out of sight!");
  expect((await snapshot(page)).run!.english).toBeNull();
});

test("the Reception bell diverts its detective into investigate", async ({ page }) => {
  await open(page);
  await playPlan(page, plans.reception.slice(0, plans.reception.findIndex(action => action.haunt === "bell") + 1));
  await advanceUntil(page, "bell detective investigates", (s) => Boolean(s.run?.detectives.some((d) => d.mode === "investigate" && d.distractionId === "bell")));
  expect((await snapshot(page)).run!.stats.hauntsUsed).toBe(1);
});

test("capture card Try again restarts only the current section", async ({ page }) => {
  await open(page, 2);
  await pursue(page);
  await advanceUntil(page, "detective caught the ghost", (s) => s.run?.status === "captured");
  await until(page, "captured card appeared", (s) => s.card === "captured", true);
  await expect(page.getByTestId("escape-captured")).toContainText("Caught! Try again");
  const before = (await snapshot(page)).run!;
  await page.getByTestId("escape-retry").click();
  await until(page, "current section restarted", (s) => s.run?.status === "playing" && s.card === null, true);
  const after = (await snapshot(page)).run!;
  expect(after.sectionIndex).toBe(before.sectionIndex);
  expect(after.stats.timesCaught).toBe(before.stats.timesCaught);
  expect(after.time).toBeLessThan(before.time);
  // Unload the SwiftShader scene before Playwright closes the context.
  await page.goto("about:blank");
});

test("safe routes cross the section fade, save progress, and clear the Public Library", async ({ page }) => {
  test.setTimeout(600_000);
  await open(page);
  if (await playPlan(page, plans.reception)) await exit(page);
  await until(page, "section 1 exit began transition", (s) => s.run?.status === "sectionComplete");
  await expect.poll(() => page.locator(".fade").evaluate((el) => Number(getComputedStyle(el).opacity)), { timeout: 10_000 }).toBeGreaterThan(0);
  await until(page, "section 2 entered", (s) => s.run?.sectionIndex === 2 && s.run.status === "playing", true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hh.escape.v1") ?? "{}").section)).toBe(2);
  if (await playPlan(page, [...plans.reading, ...plans.readingPrimary])) await exit(page);
  await until(page, "section 3 entered", (s) => s.run?.sectionIndex === 3 && s.run.status === "playing", true);
  if (await playPlan(page, [...plans.maze, ...plans.mazeAlternative])) await exit(page);
  await until(page, "area cleared card appeared", (s) => s.card === "areaComplete", true);
  await expect(page.getByTestId("escape-cleared")).toContainText("Public Library cleared!");
  expect((await snapshot(page)).run!.stats.timesCaught).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hh.escape.v1") ?? "{}").cleared)).toBe(true);
});
