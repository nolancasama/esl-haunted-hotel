import type { EscapeSection } from "../../types";
import { camera, detection, prop, roomWalls } from "./common";

const entrance = { x: -6, z: 8, side: "bottom" as const };
const exit = { x: 10, z: -5, side: "right" as const, width: 1.8, leadsTo: "Research Library" };

export const bookshelfMaze: EscapeSection = {
  id: "library-bookshelf-maze", area: "public-library", index: 3,
  title: { en: "Bookshelf Maze", ja: "本棚の迷路（ほんだなのめいろ）" }, size: { w: 20, d: 16 },
  entrance, exit, walls: roomWalls(20, 16, [entrance, exit]), theme: "library",
  camera: camera(20, 62), detection: detection(7.5, 1.2),
  obstacles: [
    ...[-6, -3, 0, 3, 6].flatMap((x, row) => [
      prop(`shelf-${row}-north`, "bookshelf", x, -4.5, 0.8, 3, 2.5, true),
      prop(`shelf-${row}-middle`, "bookshelf", x, 0, 0.8, 2, 2.5, true),
      prop(`shelf-${row}-south`, "bookshelf", x, 4.5, 0.8, 3, 2.5, true)
    ]),
    prop("box", "storageBox", -8, 5.9, 1, 1, 0.8),
    prop("desk", "readingDesk", 8, 3.2, 1.1, 0.8, 0.8),
    prop("desk-west", "readingDesk", -4.5, -4.5, 1.1, 1, 0.8),
    prop("short-shelf", "lowBookshelf", 8, 4.5, 1.1, 1.6, 1.55),
    prop("steps", "librarySteps", 8, 6, 0.7, 0.8, 0.55),
    ...[[-6, -4.5], [-3, 0], [0, 4.5], [3, -4.5], [6, 0]].map(([x, z], i) =>
      prop(`books-${i}`, "looseBooks", x - 0.41, z, 0.1, 0.7, 1.4, false, false))
  ],
  hides: [
    { id: "in-box", prep: "in", noun: "box", objectId: "box", x: -8, z: 5.9, y: 0.3, approach: { x: -8, z: 6.85 } },
    { id: "under-desk", prep: "under", noun: "desk", objectId: "desk", x: 8, z: 3.2, y: 0, approach: { x: 8, z: 2.4 } },
    { id: "under-west-desk", prep: "under", noun: "desk", objectId: "desk-west", x: -4.5, z: -4.5, y: 0, approach: { x: -4.5, z: -3.6 } },
    { id: "by-bookshelf", prep: "by", noun: "bookshelf", objectId: "shelf-1-south", x: -4, z: 5.6, y: 0, approach: { x: -4, z: 5.6 } },
    { id: "on-shelf", prep: "on", noun: "shelf", objectId: "short-shelf", x: 8, z: 4.5, y: 1.55, approach: { x: 7, z: 4.5 } }
  ],
  distractions: [0, 1, 2, 3, 4].map((i) => {
    const [x, z] = [[-6, -4.5], [-3, 0], [0, 4.5], [3, -4.5], [6, 0]][i];
    return { id: `books-${i}`, objectId: `books-${i}`, kind: "books" as const,
      activationRange: 7, soundRadius: 9, duration: 4, priority: 3, cooldown: 8, uses: 3,
      response: "investigate" as const, stand: { x: x - 1, z } };
  }),
  patrols: [
    { detectiveId: "maze-a", loop: [
      { x: 1.5, z: -4.8, pause: 4, look: [0] },
      { x: 1.5, z: 4.8, pause: 1, look: [Math.PI / 2] },
      { x: 4.5, z: 4.8 }, { x: 4.5, z: -4.8 }, { x: 1.5, z: -4.8 }
    ] },
    { detectiveId: "maze-b", loop: [
      { x: 7.5, z: -2, pause: 4, look: [-Math.PI / 2] },
      { x: -7.5, z: -2 }, { x: -7.5, z: 2 }, { x: 7.5, z: 2 }
    ] }
  ],
  tutorials: [
    { id: "maze-books", trigger: "distraction", line: "Click glowing books to knock them down from far away!" },
    { id: "maze-routes", trigger: "vision", line: "Find your own way through the shelves." }
  ]
};
