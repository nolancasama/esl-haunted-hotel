import { expect, test, type Page } from "@playwright/test";
import type { CommandResult, RunState } from "../../src/game/escape/types";
import { BROWSER_STUBS } from "./stubs";

type Snapshot = { run: RunState | null; card: "captured" | "areaComplete" | null; message: string };
type EscapeWindow = Window & {
  __escape(): Snapshot;
  escCommand(name: string, ...args: unknown[]): CommandResult;
  escTimeScale(value: number): void;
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
async function open(page: Page, section = 1) {
  await page.addInitScript(BROWSER_STUBS);
  await page.addInitScript(() => localStorage.setItem("hh.settings.v1", JSON.stringify({ mic: false, japanese: true, englishLevel: "standard" })));
  await page.goto(`/?e2e=1&fast=1&mode=escape&section=${section}&seed=4`);
  await until(page, "linked section is playing", (s) => s.run?.status === "playing", true);
  expect((await snapshot(page)).run?.sectionIndex).toBe(section);
}
async function go(page: Page, x: number, z: number, sprint = false) {
  await command(page, "moveTo", { x, z }, sprint);
  await speed(page, 1);
  await until(page, "waypoint path completed without capture", (s) => s.run?.status !== "playing" || s.run.ghost.path.length === 0, true);
  expect((await snapshot(page)).run?.status).not.toBe("captured");
}
async function waitSimulation(page: Page, seconds: number) {
  const target = (await snapshot(page)).run!.time + seconds;
  await speed(page, 1);
  // Pass the target through the browser rather than closing over it in a serialized predicate.
  try {
    await page.waitForFunction((target) => {
      const api = window as unknown as EscapeWindow;
      if ((api.__escape().run?.time ?? 0) < target) return false;
      api.escTimeScale(0); return true;
    }, target, { timeout: 90_000 });
  } catch (error) { throw new Error(`HARNESS_PRECONDITION_FAILED: simulation clock reached ${target}: ${String(error)}`); }
}
async function hide(page: Page, id: string, seconds = 0) {
  await command(page, "hide", id);
  await speed(page, 1);
  await until(page, "English panel opened", (s) => Boolean(s.run?.english), true);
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
  await speed(page, 1);
  try {
    await page.waitForFunction((before) => {
      const api = window as unknown as EscapeWindow;
      if ((api.__escape().run?.stats.hauntsUsed ?? 0) <= before) return false;
      api.escTimeScale(0); return true;
    }, before, { timeout: 90_000 });
  } catch (error) { throw new Error(`HARNESS_PRECONDITION_FAILED: haunt activated: ${String(error)}`); }
}
async function pursue(page: Page) {
  const run = (await snapshot(page)).run!;
  // Stand in a patrol's sight line rather than walking onto its feet: pursuit must
  // exist before capture so refusal and pursuit screenshots have a real precondition.
  await command(page, "moveTo", run.sectionIndex === 1 ? { x: -1, z: -2 } : { x: -2.5, z: -3 });
  await speed(page, 1);
  await until(page, "detective entered pursuit before capture", (s) => s.run?.status === "playing" && s.run.detectives.some((d) => d.mode === "pursue"), true);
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
  await speed(page, 1);
  await until(page, "box English panel opened", (s) => s.run?.english?.hideId === "in-box", true);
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
  await hide(page, "in-box", 1); await command(page, "leave");
  await go(page, -3, -2.8); await go(page, 1.7, -1.5); await haunt(page, "bell");
  await speed(page, 1);
  await until(page, "bell detective investigates", (s) => Boolean(s.run?.detectives.some((d) => d.mode === "investigate" && d.distractionId === "bell")), true);
  expect((await snapshot(page)).run!.stats.hauntsUsed).toBe(1);
});

test("capture card Try again restarts only the current section", async ({ page }) => {
  await open(page, 2);
  await pursue(page); await speed(page, 1);
  await until(page, "captured card appeared", (s) => s.card === "captured", true);
  await expect(page.getByTestId("escape-captured")).toContainText("Caught! Try again");
  const before = (await snapshot(page)).run!;
  await page.getByTestId("escape-retry").click();
  await until(page, "current section restarted", (s) => s.run?.status === "playing" && s.card === null, true);
  const after = (await snapshot(page)).run!;
  expect(after.sectionIndex).toBe(before.sectionIndex);
  expect(after.stats.timesCaught).toBe(before.stats.timesCaught);
  expect(after.time).toBeLessThan(before.time);
});

test("safe routes cross the section fade, save progress, and clear the Public Library", async ({ page }) => {
  test.setTimeout(600_000);
  await open(page);
  await hide(page, "in-box", 1); await command(page, "leave");
  await go(page, -3, -2.8); await go(page, 1.7, -1.5); await haunt(page, "bell");
  await go(page, 5, -3.5, true); await go(page, 8, -3.5, true); await go(page, 8.8, -2, true);
  await until(page, "section 1 exit began transition", (s) => s.run?.status === "sectionComplete");
  await expect.poll(() => page.locator(".fade").evaluate((el) => Number(getComputedStyle(el).opacity)), { timeout: 10_000 }).toBeGreaterThan(0);
  await until(page, "section 2 entered", (s) => s.run?.sectionIndex === 2 && s.run.status === "playing", true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hh.escape.v1") ?? "{}").section)).toBe(2);
  await hide(page, "in-basket", 0.5); await command(page, "leave");
  for (const [x, z] of [[-7.8, 5.7], [8.6, 5.7], [8.6, 2.4], [4.8, 2.4], [4.8, 0.7]]) await go(page, x, z);
  await haunt(page, "radio");
  for (const [x, z] of [[7.2, -2.5], [7.2, -4.8], [4, -6.8]]) await go(page, x, z, true);
  await until(page, "section 3 entered", (s) => s.run?.sectionIndex === 3 && s.run.status === "playing", true);
  await hide(page, "in-box", 1); await command(page, "leave");
  await go(page, -4.5, 6.8); await go(page, -4.5, 2); await go(page, -4.5, 0);
  await waitSimulation(page, 0.5); await haunt(page, "books-2"); await waitSimulation(page, 2.5);
  for (const [x, z] of [[-4.5, -2], [7.5, -2], [8.5, -5], [9.8, -5]]) await go(page, x, z, true);
  await until(page, "area cleared card appeared", (s) => s.card === "areaComplete", true);
  await expect(page.getByTestId("escape-cleared")).toContainText("Public Library cleared!");
  expect((await snapshot(page)).run!.stats.timesCaught).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hh.escape.v1") ?? "{}").cleared)).toBe(true);
});
