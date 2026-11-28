import { Box3, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { coversDetective } from "./framing";

describe("detective occlusion", () => {
  const camera = new Vector3(0, 6, 6);
  const shelf = new Box3(new Vector3(-1, 0, 0.7), new Vector3(1, 2.5, 1.1));

  it("fades a shelf between the camera and a detective but keeps a clear shelf solid", () => {
    expect(coversDetective(camera, shelf, { x: 0, z: 0 })).toBe(true);
    expect(coversDetective(camera, shelf, { x: 0, z: 2 })).toBe(false);
    expect(coversDetective(camera, shelf, { x: 3, z: 0 })).toBe(false);
  });

  it("fades a shelf over the cone even when the detective is clear", () => {
    const detective = { x: 3, z: 0 };
    const cone = [detective, { x: 0, z: 0 }, { x: 1, z: -0.5 }, { x: 2, z: -1 }];
    expect(coversDetective(camera, shelf, detective, cone)).toBe(true);
  });
});
