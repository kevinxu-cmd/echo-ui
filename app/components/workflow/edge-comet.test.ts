import { describe, expect, it } from "vitest";

import { cometLayers, cometPhase } from "./edge-comet";

describe("cometLayers", () => {
  it("keeps the comet one screen length whatever the wire's length, in path units", () => {
    expect(cometLayers(720).comet).toBeCloseTo(100); // 72px of 720
    expect(cometLayers(1440).comet).toBeCloseTo(50);
  });

  it("puts every layer's head on the comet's head", () => {
    const { comet, layers } = cometLayers(800);
    for (const layer of layers) expect(layer.dash + layer.shift).toBeCloseTo(comet);
    // Tail to head: the widest, faintest layer is the longest; the solid head the shortest.
    expect(layers[0].dash).toBeGreaterThan(layers.at(-1)!.dash);
    expect(layers.at(-1)!.opacity).toBe(1);
  });

  it("keeps the comet's screen length and widths under zoom, but never its cycle", () => {
    const flat = cometLayers(720);
    const zoomedOut = cometLayers(720, 0.5); // the same wire, drawn at 360px on screen
    // 72 screen px of 360 is twice the share of the path it is at zoom 1.
    expect(zoomedOut.comet).toBeCloseTo(flat.comet * 2);
    // Drawn in world units under a 0.5 scale, so twice as wide before the transform.
    zoomedOut.layers.forEach((layer, i) => expect(layer.width).toBeCloseTo(flat.layers[i].width * 2));
    // A zoom must not change a running animation's duration, or its head jumps along the wire.
    expect(zoomedOut.seconds).toBe(flat.seconds);
  });

  it("caps a short wire's comet at half the wire", () => {
    expect(cometLayers(40).comet).toBeCloseTo(500);
  });

  it("moves at a steady speed within a sane duration", () => {
    // 260px/s over 70% of the cycle: a 364px wire takes 2s.
    expect(cometLayers(364).seconds).toBeCloseTo(2);
    expect(cometLayers(10).seconds).toBe(0.9);
    expect(cometLayers(9000).seconds).toBe(3);
  });
});

describe("cometPhase", () => {
  it("is stable per wire and spreads wires across the cycle", () => {
    expect(cometPhase("e1")).toBe(cometPhase("e1"));
    expect(cometPhase("e1")).not.toBe(cometPhase("e2"));
    for (const id of ["a", "edge-42", "agent:1->human:2"]) {
      expect(cometPhase(id)).toBeGreaterThanOrEqual(0);
      expect(cometPhase(id)).toBeLessThan(1);
    }
  });
});
