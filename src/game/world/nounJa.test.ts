import { describe, expect, it } from "vitest";
import { WORLD } from "./world";
import { NOUN_JA, nounJa } from "./nounJa";
import { LIBRARY_SECTIONS } from "../escape/sections/library";

describe("Japanese for hiding-place nouns", () => {
  it("covers every noun a clue can name", () => {
    const missing = [...new Set(WORLD.spots.map((s) => s.noun))].filter((n) => !nounJa(n));
    expect(missing).toEqual([]);
  });

  it("covers every Library Escape hiding noun", () => {
    const missing = LIBRARY_SECTIONS.flatMap(section => section.hides)
      .map(hide => hide.noun).filter(noun => !nounJa(noun));
    expect(missing).toEqual([]);
  });

  it("is the noun only: no English, no prepositions", () => {
    for (const ja of Object.values(NOUN_JA)) {
      expect(ja).not.toMatch(/[a-z]/i);
      expect(ja).not.toMatch(/の(なか|うえ|した|そば|よこ)/);
    }
  });
});
