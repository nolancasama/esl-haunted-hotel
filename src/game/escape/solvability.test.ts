import { expect, it } from "vitest";
import { createRun, nextSection } from "./run";
import { Bot, playLibraryRoute } from "./strategyBot";

it("carries the route through all three checkpoints with one run", () => {
  const run = createRun({ sectionIndex: 1, seed: 4, level: "beginner" });
  const hides = [1, 3, 6];
  const haunts = [1, 2, 4];

  for (const index of [1, 2, 3]) {
    expect(run.sectionIndex).toBe(index);
    expect(run.time).toBe(0);
    const bot = new Bot(run);
    playLibraryRoute(bot, index === 3);
    expect(run.status, bot.context("checkpoint exit")).toBe(index === 3 ? "areaComplete" : "sectionComplete");
    expect(run.stats.hidesUsed).toBe(hides[index - 1]);
    expect(run.stats.hauntsUsed).toBe(haunts[index - 1]);
    expect(run.stats.timesCaught).toBe(0);
    if (index === 1) expect(run.tutorialsShown).toEqual(["watch", "cover", "hide", "bell", "exit"]);
    if (index < 3) expect(nextSection(run)).toEqual({ ok: true });
  }
});
