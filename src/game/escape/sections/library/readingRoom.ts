import type { EscapeSection } from "../../types";
import { camera, detection, prop, roomWalls } from "./common";

const entrance = { x: -10, z: 2.5, side: "left" as const };
const exit = { x: 5, z: -7, side: "top" as const, width: 1.8 };

export const readingRoom: EscapeSection = {
  id: "library-reading-room", area: "public-library", index: 2,
  title: { en: "Reading Room", ja: "読書室（どくしょしつ）" }, size: { w: 20, d: 14 },
  entrance, exit, walls: roomWalls(20, 14, [entrance, exit]), theme: "library",
  camera: camera(20), detection: detection(7.5, 1.27),
  obstacles: [
    prop("entry-cabinet", "cabinet", -8.1, 2.35, 0.75, 1.9, 2.1, true),
    prop("west-shelves", "bookshelf", -5.8, 2, 4.8, 1.1, 2.3, true),
    prop("west-table", "readingTable", -4.4, 4, 1.8, 1.1),
    prop("west-bench", "bench", -4.4, 5.15, 1.7, 0.45, 0.45),
    prop("west-chair", "chair", -6.5, 4.45, 0.65, 0.65),
    prop("west-cabinets", "cabinet", -8, -1.8, 4, 1.2, 2.1, true),
    prop("centre-cabinets", "cabinet", -1.95, -1.8, 8.1, 1.2, 2.1, true),
    prop("reference-shelf", "bookshelf", 4.9, -2.7, 1, 3.7, 2.3, true),
    prop("centre-table", "readingTable", -0.8, 4.7, 2.45, 1.1),
    prop("centre-bench", "bench", -0.8, 5.85, 2.2, 0.45, 0.45),
    prop("radio-screen", "bookshelf", 1.27, 1.55, 0.65, 3.2, 2.3, true),
    prop("radio-divider", "bookshelf", 2.78, 1.5, 0.3, 1.8, 2.3, true),
    prop("radio-desk", "desk", 3.35, 1.4, 0.8, 0.65),
    prop("radio", "deskRadio", 3.35, 1.4, 0.4, 0.2, 1.1, false, false),
    prop("basket", "storageBasket", 2.6, -1.5, 0.8, 0.8, 0.7),
    prop("east-table", "readingTable", 7.85, -0.4, 2.3, 1.1),
    prop("east-bench", "bench", 7.85, 0.7, 2.1, 0.45, 0.45),
    prop("east-chair", "chair", 7.25, -1.55, 0.65, 0.65),
    prop("low-shelf", "lowBookshelf", 6.2, 4.5, 2, 0.7),
    prop("window-west", "windowSeat", -3.5, -6.35, 3, 0.7, 0.5),
    prop("window-east", "windowSeat", 7.5, -6.35, 2.1, 0.7, 0.5)
  ],
  hides: [
    { id: "under-table-west", prep: "under", noun: "table", objectId: "west-table", x: -4.4, z: 4, y: 0,
      approach: { x: -4.4, z: 2.92 } },
    { id: "in-basket", prep: "in", noun: "basket", objectId: "basket", x: 2.6, z: -1.5, y: 0.2,
      approach: { x: 3.4, z: -1.5 } },
    { id: "by-cupboard", prep: "by", noun: "cupboard", objectId: "centre-cabinets", x: 1.1, z: -0.65, y: 0,
      approach: { x: 1.1, z: -0.65 } },
    { id: "under-table-east", prep: "under", noun: "table", objectId: "east-table", x: 7.85, z: -0.4, y: 0,
      approach: { x: 8.1, z: -1.35 } }
  ],
  distractions: [{ id: "radio", objectId: "radio", kind: "radio", activationRange: 1.5,
    soundRadius: 6.42, duration: 5, priority: 2, cooldown: 8, uses: null,
    response: "investigate", stand: { x: 3.55, z: 0.55 } }],
  patrols: [
    { detectiveId: "reading-a", loop: [
      { x: 0.5, z: 0.7, pause: 14, look: [-Math.PI / 2] },
      { x: -2.95, z: 0.7 },
      { x: -2.95, z: 3.02 },
      { x: -4.75, z: 3.02, pause: 3.4, look: [-Math.PI / 2] },
      { x: 0.5, z: 3.02 }
    ] },
    { detectiveId: "reading-b", speed: 1.85, loop: [
      { x: 2.15, z: -0.15, pause: 9.25, look: [-Math.PI / 2] },
      { x: 6.15, z: 0.65 },
      { x: 6.15, z: -4.95 },
      { x: 3.45, z: -4.95, pause: 18, look: [0] },
      { x: 3.45, z: 0.65, pause: 2.9, look: [Math.PI] }
    ] }
  ],
  tutorials: [
    { id: "reading-two", trigger: "vision", line: "Two detectives share the middle aisle. Watch both lights." },
    { id: "reading-hide", trigger: "hide", line: "Hide at each stop and let the detective walk by." },
    { id: "reading-radio", trigger: "distraction", line: "Haunt the radio to clear the aisle for a moment." }
  ]
};
