import type { EscapeSection } from "../../types";
import { camera, detection, prop, roomWalls } from "./common";

const entrance = { x: -9, z: 0, side: "left" as const };
const exit = { x: 9, z: -2, side: "right" as const, width: 1.8 };

export const reception: EscapeSection = {
  id: "library-reception", area: "public-library", index: 1,
  title: { en: "Reception", ja: "受付（うけつけ）" }, size: { w: 18, d: 12 },
  entrance, exit, walls: roomWalls(18, 12, [entrance, exit]), theme: "library",
  camera: camera(18), detection: detection(7, 1.8),
  obstacles: [
    prop("counter", "receptionCounter", 0, 0, 4, 1, 1.6, true),
    prop("bell", "serviceBell", 1.7, -0.35, 0.18, 0.18, 1.8, false, false),
    prop("desk", "desk", 0, -3.2, 1.8, 0.8),
    prop("table-left", "table", -4.5, 2.5, 1.6, 1.2),
    prop("table-right", "table", 3.5, 2, 1.6, 1.2),
    prop("box", "storageBox", -6.5, -3.7, 1.1, 1, 0.8),
    ...[-5.9, -4.5, -3.1].map((x, i) => prop(`chair-${i}`, "chair", x, 4.4, 0.65, 0.65)),
    ...[3.1, 4.5, 5.9].map((x, i) => prop(`chair-east-${i}`, "chair", x, 5, 0.65, 0.65)),
    prop("bookshelf-left", "bookshelf", -3.8, -5.35, 3.4, 0.8, 2.4, true),
    prop("cabinet", "cabinet", 1, -5.35, 2.2, 0.8, 2.1, true),
    prop("bookshelf-right", "bookshelf", 5.1, -5.35, 3, 0.8, 2.4, true)
  ],
  hides: [
    { id: "by-desk", prep: "by", noun: "desk", objectId: "desk", x: -1.3, z: -3.2, y: 0, approach: { x: -1.3, z: -3.2 } },
    { id: "in-box", prep: "in", noun: "box", objectId: "box", x: -6.5, z: -3.7, y: 0.3, approach: { x: -6.5, z: -2.8 } },
    { id: "under-table", prep: "under", noun: "table", objectId: "table-left", x: -4.5, z: 2.5, y: 0, approach: { x: -4.5, z: 1.5 } },
    { id: "under-east-table", prep: "under", noun: "table", objectId: "table-right", x: 3.5, z: 2, y: 0, approach: { x: 3.5, z: 1 } },
    { id: "by-chair", prep: "by", noun: "chair", objectId: "chair-0", x: -6.6, z: 4.4, y: 0, approach: { x: -6.6, z: 4.4 } }
  ],
  distractions: [{ id: "bell", objectId: "bell", kind: "bell", activationRange: 2.5,
    soundRadius: 9, duration: 4, priority: 2, cooldown: 6, uses: null,
    response: "investigate", stand: { x: 2.7, z: -0.5 } }],
  patrols: [{ detectiveId: "reception-detective", loop: [
    { x: 2.5, z: -2, pause: 2.5, look: [-Math.PI / 2] },
    { x: 2.5, z: 1 }, { x: -2.5, z: 1 }, { x: -2.5, z: -2 }
  ] }],
  tutorials: [
    { id: "move", trigger: "move", line: "Move toward the glowing exit." },
    { id: "vision", trigger: "vision", line: "Stay out of the light cone!" },
    { id: "hide", trigger: "hide", line: "Hide and say where you are." },
    { id: "bell", trigger: "distraction", line: "Haunt the bell to distract the detective!" },
    { id: "exit", trigger: "exit", line: "The exit glows. Walk through it!" }
  ]
};
