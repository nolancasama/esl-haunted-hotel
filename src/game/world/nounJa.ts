/**
 * Japanese for every hiding-place noun (the clue's "the ___"), shown under the English clue after
 * the first empty search for that clue. Simple words children know, in hiragana/katakana where
 * that is how they would write them; harder kanji carry their reading in brackets.
 * `nounJa.test.ts` checks that every searchable noun in the world has an entry.
 */
export const NOUN_JA: Record<string, string> = {
  basket: "かご",
  bathtub: "おふろ（よくそう）",
  bed: "ベッド",
  "blue bed": "あおい ベッド",
  "blue box": "あおい はこ",
  bookshelf: "本棚（ほんだな）",
  box: "はこ",
  chair: "いす",
  clock: "とけい",
  cupboard: "戸棚（とだな）",
  desk: "つくえ",
  drum: "たいこ",
  horse: "もくば（おもちゃの うま）",
  piano: "ピアノ",
  "red bed": "あかい ベッド",
  "red box": "あかい はこ",
  "rocking chair": "ゆりいす",
  shelf: "たな",
  sink: "洗面台（せんめんだい）",
  sofa: "ソファー",
  table: "テーブル",
  "toy box": "おもちゃばこ",
  train: "おもちゃの きしゃ",
  trunk: "トランク（大きな はこ）",
  window: "窓（まど）",
  "yellow box": "きいろい はこ",
  // Guest Wing (Hide & Seek hiding places).
  suitcase: "スーツケース"
};

export function nounJa(noun: string): string | null {
  return NOUN_JA[noun] ?? null;
}
