import { expect, test, type Page } from "@playwright/test";
import { boot, clickMarker, hook, openCloseUp, setSpeech, waitAnswered, waitPhase } from "./helpers";

// The clue's noun in Japanese after the first empty search, and the preposition labels.

type S = Record<string, any>;
const st = (page: Page) => page.evaluate(() => (window as unknown as { __hh: { state(): S } }).__hh.state());
const INSIDE: Record<string, [number, number]> = { bedroom: [-4, -4.8], dining: [4, -4.8], storage: [4, 4.8], library: [-4, 4.8] };

/** Walk into a room through its door and wait out Boo's room-entry clue (controls held meanwhile). */
async function enter(page: Page, room: string) {
  const [x, z] = INSIDE[room];
  await hook(page, "teleport", x, z > 0 ? z - 1.2 : z + 1.2, 0);
  await page.waitForTimeout(250);
  await hook(page, "teleport", x, z, 0);
  await page.waitForFunction(() => (window as unknown as { __hh: { state(): S } }).__hh.state().held, null, { timeout: 30_000 });
  await page.waitForFunction(() => !(window as unknown as { __hh: { state(): S } }).__hh.state().held, null, { timeout: 60_000 });
}

/** Search one place and wait until the search is over (back in the close-up, or a reveal). */
async function search(page: Page, objectId: string, spotId: string) {
  await openCloseUp(page, objectId);
  const misses = (await st(page)).stats.wrongSearches;
  const at = await hook<{ x: number; y: number }>(page, "screenOf", spotId);
  await clickMarker(page, spotId);
  // Over when the miss is counted and things have settled (the ghost may have moved), or it is found.
  try {
    await page.waitForFunction(
      (n) => {
        const s = (window as unknown as { __hh: { state(): S } }).__hh.state();
        return (s.stats.wrongSearches > n && (s.phase === "search" || s.phase === "explore") && !s.busy) || s.phase === "answer";
      },
      misses,
      { timeout: 40_000 }
    );
  } catch (e) {
    const s = await st(page);
    console.log("SEARCH-STUCK", spotId, JSON.stringify(at), JSON.stringify({ phase: s.phase, busy: s.busy, sel: s.selectedSpot, held: s.held }), JSON.stringify(await hook(page, "labels")));
    throw e;
  }
}

async function leave(page: Page) {
  if ((await st(page)).phase === "search") {
    await page.keyboard.press("Escape");
    await waitPhase(page, "explore");
  }
}

/** Record whether the Japanese line ever appears, and when the clue card speaks. */
async function watchClue(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { jaSeen: string[]; spoke: number };
    w.jaSeen = [];
    w.spoke = 0;
    let speaking = false;
    new MutationObserver(() => {
      const ja = document.querySelector('[data-testid="clue-ja"]');
      if (ja && !w.jaSeen.includes(ja.textContent ?? "")) w.jaSeen.push(ja.textContent ?? "");
      const now = Boolean(document.querySelector(".clue-card.speaking"));
      if (now && !speaking) w.spoke++;
      speaking = now;
    }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
}
const watched = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { jaSeen: string[]; spoke: number };
    return { jaSeen: [...w.jaSeen], spoke: w.spoke };
  });

async function answer(page: Page) {
  const s = await st(page);
  await setSpeech(page, { say: `it's ${s.clue.prep} the ${s.clue.noun}` });
  await page.keyboard.press("Space");
  await waitAnswered(page, s.clue.prep);
}

async function startStory(page: Page, query = "&mode=story&intro=0&chapter=1") {
  const errors = await boot(page, query);
  await page.getByTestId("start").click();
  await waitPhase(page, "explore");
  return errors;
}

test("one empty search shows the noun in Japanese and replays the clue; a first-try find shows nothing", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await startStory(page);
  await enter(page, "bedroom");
  await expect(page.getByTestId("clue-text")).toHaveText("It's under the bed.");
  await expect(page.getByTestId("clue-ja")).toHaveCount(0);
  await watchClue(page);
  // A wrong place: the noun (only) appears at once, and Boo says the clue again.
  await search(page, "bedroom.desk", "bedroom.desk.on");
  await expect(page.getByTestId("clue-ja")).toHaveText("bed = ベッド");
  await expect.poll(async () => (await watched(page)).spoke, { timeout: 10_000 }).toBeGreaterThan(0);
  // Not a hint about where: no glow, no help level change from one miss.
  expect((await st(page)).helpLevel).toBeLessThanOrEqual(2);
  // It stays while the clue stands, then goes with the find.
  await leave(page);
  await search(page, "bedroom.bed", "bedroom.bed.under");
  await waitPhase(page, "answer");
  await expect(page.getByTestId("clue-ja")).toHaveCount(0);
  await answer(page);
  await waitPhase(page, "explore", 60_000);

  // The next ghost (dining) found on the first try: no Japanese at any point.
  await enter(page, "dining");
  await watchClue(page);
  const s = await st(page);
  await search(page, s.clue.objectId, s.clue.spotId);
  await waitPhase(page, "answer");
  expect((await watched(page)).jaSeen).toEqual([]);
  expect(errors).toEqual([]);
});

test("a ghost that moves brings a new clue without Japanese, and its own noun after a miss", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await startStory(page);
  await hook(page, "jump", 1);
  await waitPhase(page, "explore", 30_000);
  await enter(page, "dining");
  const first = (await st(page)).clue;
  expect(first.spotId).toBe("dining.table.on");
  const spots = (await hook<Array<{ id: string; objectId: string; room: string }>>(page, "allSpots")).filter((x) => x.room === "dining" && x.objectId !== first.objectId);
  const d1 = spots[0];
  const d2 = spots.find((x) => x.objectId !== d1.objectId)!;
  await search(page, d1.objectId, d1.id);
  await expect(page.getByTestId("clue-ja")).toHaveText("table = テーブル");
  await leave(page);
  // The second miss: Hungry slips away to a new place, a new clue, Japanese reset.
  await search(page, d2.objectId, d2.id);
  await page.waitForFunction((id) => (window as unknown as { __hh: { state(): S } }).__hh.state().clue?.spotId !== id, first.spotId, { timeout: 40_000 });
  await waitPhase(page, ["explore", "search"], 40_000);
  const moved = (await st(page)).clue;
  await expect(page.getByTestId("clue-text")).toHaveText(moved.text);
  await expect(page.getByTestId("clue-ja")).toHaveCount(0);
  await leave(page);
  const miss = (await hook<Array<{ id: string; objectId: string; room: string }>>(page, "allSpots")).find((x) => x.room === "dining" && x.objectId !== moved.objectId)!;
  await search(page, miss.objectId, miss.id);
  await expect(page.getByTestId("clue-ja")).toContainText(`${moved.noun} = `);
  expect(errors).toEqual([]);
});

test("each of Mischief's rounds starts without Japanese", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await startStory(page);
  await hook(page, "jump", 3);
  await waitPhase(page, "explore", 30_000);
  await enter(page, "library");
  const r0 = (await st(page)).clue;
  const other = (await hook<Array<{ id: string; objectId: string; room: string }>>(page, "allSpots")).find((x) => x.room === "library" && x.objectId !== r0.objectId)!;
  await search(page, other.objectId, other.id);
  await expect(page.getByTestId("clue-ja")).toBeVisible();
  await leave(page);
  await search(page, r0.objectId, r0.spotId);
  await waitPhase(page, "answer");
  await answer(page);
  // Mischief escapes; the next round's clue has no Japanese.
  await page.waitForFunction((r) => (window as unknown as { __hh: { state(): S } }).__hh.state().round === r, 1, { timeout: 60_000 });
  await page.waitForFunction(() => {
    const s = (window as unknown as { __hh: { state(): S } }).__hh.state();
    return s.phase === "explore" && !s.busy && s.clueShown;
  }, null, { timeout: 60_000 });
  await expect(page.getByTestId("clue-ja")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("with Japanese switched off in Settings, no translation appears", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await startStory(page);
  await page.getByTestId("settings").click();
  await page.getByTestId("toggle-ja").click();
  await page.getByTestId("settings-close").click();
  expect((await st(page)).settingsOpen).toBe(false);
  await enter(page, "bedroom");
  await search(page, "bedroom.desk", "bedroom.desk.on");
  await page.waitForTimeout(800);
  await expect(page.getByTestId("clue-ja")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Hard Story: one empty search shows the noun in Japanese", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => localStorage.setItem("hh.hardstory.v1", "1"));
  const errors = await boot(page, "&intro=0");
  await page.getByTestId("start").click();
  await page.getByTestId("choice-hard").click();
  await page.waitForFunction(() => {
    const s = (window as unknown as { __hh: { state(): S } }).__hh.state();
    return s.clueShown && (s.phase === "explore" || s.phase === "search");
  }, null, { timeout: 60_000 });
  const clue = (await st(page)).clue;
  await expect(page.getByTestId("clue-ja")).toHaveCount(0);
  const miss = (await hook<Array<{ id: string; objectId: string; room: string }>>(page, "allSpots")).find(
    (x) => ["bedroom", "dining", "storage", "library"].includes(x.room) && x.objectId !== clue.objectId && x.room !== "lobby"
  )!;
  await search(page, miss.objectId, miss.id);
  await expect(page.getByTestId("clue-ja")).toContainText(`${clue.noun} = `);
  expect(errors).toEqual([]);
});

test("every hiding place on a piece of furniture has its own label, each selectable", async ({ page }) => {
  const errors = await startStory(page);
  await enter(page, "bedroom");
  await openCloseUp(page, "bedroom.bed");
  const spots = await hook<Array<{ id: string; prep: string }>>(page, "spotsOf", "bedroom.bed");
  const labels = await hook<Array<{ id: string; x: number; y: number; w: number; h: number }>>(page, "labels");
  expect(labels.map((l) => l.id).sort()).toEqual(spots.map((s) => s.id).sort());
  // Readable size on this 1366x768 screen, and apart from each other.
  for (const l of labels) expect(l.h).toBeGreaterThanOrEqual(42);
  for (let i = 0; i < labels.length; i++)
    for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i];
      const b = labels[j];
      expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2).toBe(true);
    }
  // The pointer selects each one where it is drawn; the arrow keys move between them too.
  for (const s of spots) {
    const p = await hook<{ x: number; y: number }>(page, "screenOf", s.id);
    await page.mouse.move(p.x, p.y);
    await expect.poll(async () => (await st(page)).selectedSpot).toBe(s.id);
  }
  const before = (await st(page)).selectedSpot;
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(async () => (await st(page)).selectedSpot).not.toBe(before);
  expect(errors).toEqual([]);
});
