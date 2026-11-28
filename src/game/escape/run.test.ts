import { describe, expect, it } from "vitest";
import { activate, answerEnglish, cancelHide, createRun, leaveHide, moveTo, nextSection,
  requestHide, restartSection, setMoveInput, step, stop, takeEvents } from "./index";
import { concealment } from "./hiding";
import type { Hide, RunState } from "./types";

const make = (sectionIndex = 1) => createRun({ sectionIndex, seed: 42, level: "standard" });
function open(run: RunState, id = "in-box") {
  const hide = run.section.hides.find(h => h.id === id)!;
  run.ghost.x = hide.approach.x; run.ghost.z = hide.approach.z;
  expect(requestHide(run, hide.id)).toEqual({ ok: true });
  expect(run.english?.hideId).toBe(hide.id);
  return hide;
}

describe("Escape English and hiding", () => {
  it.each(["under", "under the table", "I'm under the table", "I am under the table"])("accepts %s", answer => {
    const run = make(2); open(run, "under-table-west");
    expect(answerEnglish(run, [answer])).toEqual({ ok: true });
    expect(run.ghost.hidden).not.toBeNull();
    expect(run.stats.firstTryAccuracy).toBe(1);
  });
  it("keeps ranked alternatives and first-wrong noun help, with unlimited free attempts", () => {
    const run = make(2); open(run, "under-table-west");
    expect(answerEnglish(run, ["on", "under"])).toEqual({ ok: false, reason: "try again" });
    expect(run.english?.showJapaneseNoun).toBe(true);
    expect(answerEnglish(run, ["in on under by"]).ok).toBe(false);
    expect(answerEnglish(run, ["under"]).ok).toBe(true);
    expect(run.stats).toMatchObject({ hidesUsed: 1, firstTryAccuracy: 0, wrongAnswers: 2 });
  });
  it("freezes every field while the panel is open", () => {
    const run = make(); open(run);
    const snapshot = JSON.stringify(run);
    expect(step(run, 100)).toEqual([]);
    expect(JSON.stringify(run)).toBe(snapshot);
    expect(cancelHide(run).ok).toBe(true);
    expect(run.stats.hidesUsed).toBe(0);
  });
  it("refuses hiding only in pursuit and walks to an approach first", () => {
    const run = make(); run.detectives[0].mode = "pursue";
    expect(requestHide(run, run.section.hides[0].id).ok).toBe(false);
    run.detectives[0].mode = "patrol";
    const h = run.section.hides.find(h => h.prep === "in")!;
    expect(requestHide(run, h.id).ok).toBe(true);
    expect(run.english).toBeNull();
    for (let i = 0; i < 300 && !run.english; i++) step(run, 0.05);
    expect(run.english?.hideId).toBe(h.id);
  });
  it("leaves with movement or leave command and no English", () => {
    const run = make(); const hide = open(run); answerEnglish(run, [hide.prep]);
    expect(setMoveInput(run, { x: 1, z: 0 }).ok).toBe(true);
    expect(run.ghost.hidden).toBeNull(); expect(run.english).toBeNull();
    stop(run); open(run); answerEnglish(run, [hide.prep]); leaveHide(run);
    expect(run.ghost).toMatchObject({ x: hide.approach.x, z: hide.approach.z, hidden: null });
  });
  it("can reserve a different hide or walk to a haunt while inside solid furniture", () => {
    const run = make(2); const first = open(run, "under-table-west"); answerEnglish(run, [first.prep]);
    const target = run.section.hides.find(h => h.prep === "in")!;
    expect(requestHide(run, target.id).ok).toBe(true);
    expect(run.ghost.hidden).toBeNull();
    expect(run.ghost.pendingHide).toBe(target.id);
    cancelHide(run);
    const second = open(run, "under-table-west"); answerEnglish(run, [second.prep]);
    expect(activate(run, run.section.distractions[0].id).ok).toBe(true);
    expect(run.ghost.hidden).toBeNull();
    expect(run.ghost.pendingActivation).not.toBeNull();
  });
  it("implements each preposition, including the strict elevated threshold", () => {
    const base: Hide = { id: "h", objectId: "o", prep: "under", noun: "table", x: 0, z: 0, y: 0, approach: { x: 0, z: 1 } };
    for (const prep of ["in", "under"] as const) expect(concealment({ ...base, prep }, 0.2)).toBe(0);
    expect(concealment({ ...base, prep: "on", y: 1.4 }, 1)).toBe(1);
    expect(concealment({ ...base, prep: "on", y: 1.5 }, 1)).toBe(0);
    expect(concealment({ ...base, prep: "by" }, 2)).toBe(0.5);
    expect(concealment({ ...base, prep: "by" }, 2.01)).toBe(0);
  });
  it("drains hidden meters within .5s and flushes a seen entry with a 1.5s stun", () => {
    const run = make(); const hide = open(run);
    const d = run.detectives[0];
    d.meter = 0.9; d.mode = "suspicious";
    d.x = hide.approach.x; d.z = hide.approach.z;
    answerEnglish(run, [hide.prep]);
    step(run, 0.05);
    expect(run.ghost.hidden).toBeNull();
    expect(d.stunned).toBe(1.5);
    expect(run.status).toBe("playing");
    expect(takeEvents(run).some(e => e.type === "flushedOut")).toBe(true);
    step(run, 1.45); expect(run.status).toBe("playing");
    step(run, 0.05); expect(d.mode).toBe("pursue");
    const other = make(); const otherHide = open(other); other.detectives[0].meter = 0.3;
    answerEnglish(other, [otherHide.prep]); step(other, 0.5);
    expect(other.detectives[0].meter).toBe(0);
  });
});

describe("Escape run checkpoints and replay", () => {
  it("walks at 2.6m/s and sprints at 4.2m/s without diagonal speed gain", () => {
    for (const sprint of [false, true]) {
      const run = make(); run.section.obstacles = []; run.detectives = [];
      run.ghost.x = 0; run.ghost.z = 0;
      setMoveInput(run, { x: 1, z: 1 }, sprint);
      step(run, 1);
      expect(Math.hypot(run.ghost.x, run.ghost.z)).toBeCloseTo(sprint ? 4.2 : 2.6);
    }
  });
  it("keeps detectives separated when an earlier mover approaches a later stationary one", () => {
    const run = make(2); run.section.obstacles = [];
    const [a, b] = run.detectives;
    Object.assign(a, { x: 0, z: 0, mode: "patrol", target: { x: 3, z: 0 }, patrolIndex: 1, path: [] });
    Object.assign(b, { x: 1, z: 0, mode: "pause", pauseDuration: 100, elapsed: 0 });
    step(run, 0.5);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(0.8);
    expect(b.x).toBe(1);
  });
  it("captures then explicitly restarts only the current section with stats preserved", () => {
    const run = make(2); const d = run.detectives[0];
    run.ghost.x = -8; run.ghost.z = 5;
    d.x = -8; d.z = 4.6; d.yaw = 0; d.mode = "pursue"; d.stunned = 0;
    step(run, 0.05);
    expect(run.status).toBe("captured");
    expect(run.stats.timesCaught).toBe(1);
    expect(takeEvents(run).some(e => e.type === "captured")).toBe(true);
    step(run, 5); expect(run.status).toBe("captured");
    expect(restartSection(run).ok).toBe(true);
    expect(run.sectionIndex).toBe(2);
    expect(run.ghost).toEqual(make(2).ghost);
    expect(run.detectives).toEqual(make(2).detectives);
    expect(run.stats.timesCaught).toBe(1);
  });
  it("transitions 1 -> 2 -> 3 -> area complete, even while pursued", () => {
    const run = make();
    for (let index = 1; index <= 3; index++) {
      expect(run.sectionIndex).toBe(index);
      expect(nextSection(run).ok).toBe(false);
      run.ghost.x = run.section.exit.x; run.ghost.z = run.section.exit.z;
      run.detectives[0].mode = "pursue";
      step(run, 0.05);
      expect(takeEvents(run).some(e => e.type === "sectionComplete")).toBe(true);
      if (index < 3) expect(nextSection(run).ok).toBe(true);
    }
    expect(run.status).toBe("areaComplete");
  });
  it("round-trips JSON mid-path, hidden, with an open panel, and with an active distraction", () => {
    const run = make();
    const replay = (state: RunState) => {
      const clone: RunState = JSON.parse(JSON.stringify(state));
      expect(clone).toEqual(state);
      for (let i = 0; i < 50; i++) { step(state, 0.07); step(clone, 0.07); }
      expect(clone).toEqual(state);
    };
    expect(moveTo(run, { x: -6, z: -2 }).ok).toBe(true); step(run, 0.1); replay(run);
    const hide = open(run); replay(run); answerEnglish(run, [hide.prep]); replay(run);
    leaveHide(run);
    const def = run.section.distractions[0]; const obj = run.section.obstacles.find(o => o.id === def.objectId)!;
    run.ghost.x = obj.x; run.ghost.z = obj.z;
    expect(activate(run, def.id).ok).toBe(true); replay(run);
  });
  it("is independent of render dt chunking and drains command events exactly once", () => {
    const a = make(), b = make();
    for (const run of [a, b]) {
      const hide = open(run);
      answerEnglish(run, [hide.prep]);
    }
    setMoveInput(a, { x: 1, z: 0 }); setMoveInput(b, { x: 1, z: 0 });
    step(a, 0.5); for (let i = 0; i < 10; i++) step(b, 0.05);
    expect(a).toEqual(b);
    expect(takeEvents(a).length).toBeGreaterThan(0);
    expect(takeEvents(a)).toEqual([]);
  });
});

describe("detective separation", () => {
  it("two detectives meeting head-on wait briefly, then pass instead of freezing", () => {
    const run = make(2);
    run.section.obstacles = [];
    const hide = run.section.hides.find(h => h.prep === "in")!;
    run.ghost.hidden = hide.id; run.ghost.x = hide.x; run.ghost.z = hide.z;
    const [a, b] = run.detectives;
    Object.assign(a, { x: -1.5, z: 0, mode: "return", target: { x: 1.5, z: 0 }, path: [] });
    Object.assign(b, { x: 1.5, z: 0, mode: "return", target: { x: -1.5, z: 0 }, path: [] });
    step(run, 1);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(0.79);
    step(run, 3);
    expect(a.x).toBeGreaterThan(0.5);
    expect(b.x).toBeLessThan(-0.5);
  });
});
