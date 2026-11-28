import type { EscapeSection } from "../../types";
import { camera, detection, prop, roomWalls } from "./common";

const entrance = { x: -9, z: 2.9, side: "left" as const };
const exit = { x: 9, z: 2.9, side: "right" as const, width: 1.8 };

export const reception: EscapeSection = {
  id: "library-reception", area: "public-library", index: 1,
  title: { en: "Reception", ja: "受付（うけつけ）" }, size: { w: 18, d: 12 },
  entrance, exit, walls: roomWalls(18, 12, [entrance, exit]), theme: "library",
  camera: camera(18), detection: detection(7, 1.44),
  obstacles: [
    prop("entry-cabinet", "cabinet", -6.75, 2.65, 0.7, 1.8, 2.1, true),
    prop("counter", "receptionCounter", -0.95, 0.2, 1.1, 3.8, 1.6, true),
    prop("counter-cupboard", "cabinet", 0.65, 1.24, 1.4, 0.6, 2.1, true),
    prop("box", "storageBox", -2.32, 1.78, 0.95, 0.8),
    prop("bell", "serviceBell", -0.95, 1.8, 0.18, 0.18, 1.8, false, false),
    prop("waiting-table", "table", -4, 4.4, 1.7, 0.9),
    prop("waiting-shelf", "bookshelf", -4.75, 3.95, 2, 0.7, 2.2, true),
    ...[-5.4, -4, -2.6].map((x, i) => prop(`chair-${i}`, "chair", x, 5.4, 0.65, 0.65)),
    prop("bookshelf-left", "bookshelf", -3.8, -5.5, 3.4, 0.8, 2.4, true),
    prop("cabinet", "cabinet", 1, -5.5, 2.2, 0.8, 2.1, true),
    prop("bookshelf-right", "bookshelf", 5.1, -5.5, 3, 0.8, 2.4, true)
  ],
  hides: [
    { id: "in-box", prep: "in", noun: "box", objectId: "box", x: -2.32, z: 1.78, y: 0.3,
      approach: { x: -3.15, z: 1.78 } },
    { id: "under-table", prep: "under", noun: "table", objectId: "waiting-table", x: -4, z: 4.4, y: 0,
      approach: { x: -2.8, z: 4.4 } },
    { id: "by-cupboard", prep: "by", noun: "cupboard", objectId: "counter-cupboard", x: 0.2, z: 0.49, y: 0,
      approach: { x: 0.2, z: 0.49 } }
  ],
  distractions: [{ id: "bell", objectId: "bell", kind: "bell", activationRange: 2.5,
    soundRadius: 9, duration: 4, priority: 2, cooldown: 6, uses: null,
    response: "investigate", stand: { x: -0.95, z: 2.75 } }],
  patrols: [{ detectiveId: "reception-detective", speed: 2.25, loop: [
    { x: 3.25, z: 2.85, pause: 14, look: [-Math.PI / 2] },
    { x: -2.25, z: 2.85, pause: 2.1, look: [-2.4] },
    { x: 0.1, z: 2.85, pause: 4.2, look: [-Math.PI / 2] }
  ] }],
  tutorials: [
    { id: "watch", trigger: "vision", line: "Watch where the detective looks." },
    { id: "cover", trigger: "move", after: "watch", line: "Walk behind the tall counter." },
    { id: "hide", trigger: "hide", after: "cover", line: "Hide in the box. Say where you are and let the detective pass." },
    { id: "bell", trigger: "distraction", after: "hide", afterHide: true,
      line: "Haunt the bell and slip past while the detective looks at it." },
    { id: "exit", trigger: "exit", after: "bell", line: "The exit glows. Walk through it!" }
  ]
};
