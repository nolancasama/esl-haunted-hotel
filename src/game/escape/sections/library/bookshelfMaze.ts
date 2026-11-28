import type { EscapeSection } from "../../types";
import { camera, detection, prop, roomWalls } from "./common";

const entrance = { x: -11.9, z: 5.75, side: "bottom" as const };
const exit = { x: 13, z: 1.5, side: "right" as const, width: 1.8, leadsTo: "Research Library" };

export const bookshelfMaze: EscapeSection = {
  id: "library-bookshelf-maze", area: "public-library", index: 3,
  title: { en: "Bookshelf Maze", ja: "本棚の迷路（ほんだなのめいろ）" }, size: { w: 26, d: 11.5 },
  entrance, exit, walls: roomWalls(26, 11.5, [entrance, exit]), theme: "library",
  camera: camera(26, 62), detection: detection(7.5, 1.1),
  obstacles: [
    // The entrance turns behind this screen into the west stacks. The south
    // shelves back onto the wall, leaving the public aisle on the patrol side.
    prop("entry-stack", "bookshelf", -11.05, 3.45, 2.1, 1.2, 2.5, true),
    ...[-7.1, -1.4, 4.3, 10.1].map((x, i) => prop(`south-stack-${i}`, "bookshelf", x, 4.225, 5.55, 3.05, 2.5, true)),
    prop("west-stack", "bookshelf", -9.45, 0.2, 4.3, 1.1, 2.5, true),
    prop("west-north-stack", "bookshelf", -9.4, -2.55, 4.25, 0.8, 2.5, true),
    prop("west-upper-stack", "bookshelf", -12.3, -4.325, 1.4, 2.85, 2.5, true),
    prop("west-box", "storageBox", -7.45, -1.7, 0.85, 0.8),
    prop("short-shelf", "lowBookshelf", -6.78, -3, 0.9, 0.6, 1.55),
    prop("shelf-steps", "librarySteps", -6.78, -3.72, 0.8, 0.84, 1.17),
    prop("middle-stack", "bookshelf", -1.45, -0.2, 4, 0.95, 2.5, true),
    prop("middle-north-stack", "bookshelf", -2.3, -2.75, 4.8, 0.85, 2.5, true),
    prop("middle-desk", "readingDesk", 0.9, -0.9, 1.15, 0.8),
    prop("east-stack", "bookshelf", 7, 0.15, 3.75, 1, 2.5, true),
    prop("east-north-stack", "bookshelf", 7.4, -2.35, 4.5, 0.8, 2.5, true),
    prop("east-box", "storageBox", 4.75, -2.05, 0.8, 0.9),
    prop("east-endcap", "bookshelf", 3.28, -2.2, 0.6, 2.4, 2.5, true),
    prop("end-cabinet", "cabinet", 11.45, -1.5, 1.25, 1.15, 2.1, true),
    prop("books-middle", "looseBooks", -1.45, 2.66, 0.7, 0.1, 1.4, false, false),
    prop("books-east", "looseBooks", 8.2, 2.66, 0.7, 0.1, 1.4, false, false)
  ],
  hides: [
    { id: "in-box", prep: "in", noun: "box", objectId: "west-box", x: -7.45, z: -1.7, y: 0.3,
      approach: { x: -7.45, z: -0.85 } },
    { id: "under-desk", prep: "under", noun: "desk", objectId: "middle-desk", x: 0.9, z: -0.9, y: 0,
      approach: { x: 0.9, z: 0 } },
    { id: "in-east-box", prep: "in", noun: "box", objectId: "east-box", x: 4.75, z: -2.05, y: 0.3,
      approach: { x: 4.45, z: -1.15 } },
    { id: "on-shelf", prep: "on", noun: "shelf", objectId: "short-shelf", x: -6.78, z: -3, y: 1.55,
      approach: { x: -6.78, z: -4.48 } },
    { id: "by-bookshelf", prep: "by", noun: "bookshelf", objectId: "west-stack", x: -8.4, z: -1.25, y: 0,
      approach: { x: -8.4, z: -1.25 } }
  ],
  distractions: [
    { id: "books-middle", objectId: "books-middle", kind: "books", activationRange: 7,
      soundRadius: 4.45, duration: 4, priority: 3, cooldown: 8, uses: 3,
      response: "investigate", stand: { x: -1.45, z: 2.1 } },
    { id: "books-east", objectId: "books-east", kind: "books", activationRange: 7,
      soundRadius: 5.55, duration: 4, priority: 3, cooldown: 8, uses: 3,
      response: "investigate", stand: { x: 8.2, z: 2.1 } }
  ],
  patrols: [
    { detectiveId: "maze-a", loop: [
      { x: -4.65, z: 1.5, pause: 4.4, look: [-Math.PI / 2] },
      { x: -6.55, z: 1.5 },
      { x: -6.55, z: -0.85, pause: 1.8, look: [-Math.PI / 2] }
    ] },
    { detectiveId: "maze-b", loop: [
      { x: 2.55, z: 1.5, pause: 11, look: [-Math.PI / 2] },
      { x: -0.25, z: 1.5 },
      { x: -4.4, z: 1.5 },
      { x: -4.4, z: -1.65 },
      { x: 2.55, z: -1.65 },
      { x: 2.55, z: 0.35, pause: 1.8, look: [-Math.PI / 2] }
    ] },
    { detectiveId: "maze-c", loop: [
      { x: 9.6, z: 1.5, pause: 5.75, look: [-Math.PI / 2] },
      { x: 4.55, z: 1.5 },
      { x: 4.55, z: -1.15, pause: 1.8, look: [Math.PI] },
      { x: 9.6, z: -1.15 }
    ] }
  ],
  tutorials: [
    { id: "maze-routes", trigger: "vision", line: "Move from shelf to shelf. Hide before the detective turns." },
    { id: "maze-books", trigger: "distraction", line: "Haunt glowing books from here. Cross while the detective checks them." }
  ]
};
