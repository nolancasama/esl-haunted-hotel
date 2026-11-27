import type { EscapeSection } from "../../types";
import { camera, detection, prop, roomWalls } from "./common";

const entrance = { x: -10, z: 2, side: "left" as const };
const exit = { x: 4, z: -7, side: "top" as const, width: 1.8 };

export const readingRoom: EscapeSection = {
  id: "library-reading-room", area: "public-library", index: 2,
  title: { en: "Reading Room", ja: "読書室（どくしょしつ）" }, size: { w: 20, d: 14 },
  entrance, exit, walls: roomWalls(20, 14, [entrance, exit]), theme: "library",
  camera: camera(20), detection: detection(7.5, 1.4),
  obstacles: [
    ...[-3.7, 0, 3.7].flatMap((z, row) => [-5.5, 0.5].flatMap((x, column) => [
      prop(`table-${row}-${column}`, "readingTable", x, z + (row === 1 && column === 0 ? 0.5 : 0), 2.6, 1.1),
      prop(`bench-${row}-${column}`, "bench", x, z + 1.5, 2.3, 0.4, 0.45),
      prop(`chair-${row}-${column}`, "chair", x - 1.9, z + (row === 1 ? 1.5 : 0), 0.6, 0.6)
    ])),
    prop("shelf-island-west", "bookshelf", -7, -4.5, 0.8, 2.2, 2.3, true),
    prop("shelf-island-east", "bookshelf", 6, 0.1, 0.8, 3.4, 2.3, true),
    prop("low-shelf-west", "lowBookshelf", -8.5, -2.8, 0.8, 2.4),
    prop("low-shelf-east", "lowBookshelf", 7.5, 3.5, 2, 0.7),
    prop("window-west", "windowSeat", -3.5, -6.35, 3, 0.7, 0.5),
    prop("window-east", "windowSeat", 7.3, -6.35, 2.2, 0.7, 0.5),
    prop("basket", "storageBasket", -8, 4.7, 0.8, 0.8, 0.7),
    prop("radio-desk", "desk", 3.6, 0.7, 1.1, 0.8),
    prop("radio", "deskRadio", 3.6, 0.7, 0.4, 0.2, 1.1, false, false)
  ],
  hides: [
    { id: "under-table-west", prep: "under", noun: "table", objectId: "table-1-0", x: -5.5, z: 0.5, y: 0, approach: { x: -5.5, z: -0.5 } },
    { id: "under-table-east", prep: "under", noun: "table", objectId: "table-1-1", x: 0.5, z: 0, y: 0, approach: { x: 0.5, z: -1 } },
    { id: "by-chair", prep: "by", noun: "chair", objectId: "chair-2-0", x: -8, z: 3.7, y: 0, approach: { x: -8, z: 3.7 } },
    { id: "in-basket", prep: "in", noun: "basket", objectId: "basket", x: -8, z: 4.7, y: 0.2, approach: { x: -8, z: 5.5 } },
    { id: "by-window", prep: "by", noun: "window", objectId: "window-east", x: 7.3, z: -5.5, y: 0, approach: { x: 7.3, z: -5.5 } }
  ],
  distractions: [{ id: "radio", objectId: "radio", kind: "radio", activationRange: 1.5,
    soundRadius: 7, duration: 5, priority: 2, cooldown: 8, uses: null,
    response: "investigate", stand: { x: 3.6, z: -0.25 } }],
  patrols: [
    { detectiveId: "reading-a", loop: [
      { x: -2.5, z: -1.3, pause: 4, look: [Math.PI] },
      { x: 3, z: -1.3, pause: 0.7, look: [Math.PI / 2] },
      { x: 3, z: 2.2, pause: 0.7, look: [-Math.PI / 2] },
      { x: -2.5, z: 2.2, pause: 0.7, look: [Math.PI] }
    ] },
    { detectiveId: "reading-b", loop: [
      { x: 3, z: -5.4, pause: 4, look: [-Math.PI / 2, -Math.PI / 2, Math.PI] },
      { x: -3, z: -5.4, pause: 1, look: [-Math.PI / 2] },
      { x: 3, z: -5.4, pause: 1, look: [Math.PI] }
    ] }
  ],
  tutorials: [
    { id: "reading-two", trigger: "vision", line: "Two detectives! Watch where they look." },
    { id: "reading-hide", trigger: "hide", line: "Hide under a table and let them walk by." }
  ]
};
