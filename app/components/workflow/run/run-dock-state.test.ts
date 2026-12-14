import { describe, expect, it } from "vitest";

import { runDockState } from "./run-dock-state";

const base = { canMutate: true, busy: false, startDisabled: false } as const;

describe("runDockState", () => {
  it.each([
    ["running", true],
    ["waiting", true],
    ["succeeded", false],
    [null, false],
  ] as const)("status %s: running=%s, owner can stop only while running", (status, running) => {
    const s = runDockState({ ...base, status });
    expect(s.running).toBe(running);
    expect(s.stopDisabled).toBe(!running);
  });

  it("never lets a non-owner stop a live run", () => {
    const s = runDockState({ ...base, canMutate: false, status: "running" });
    expect(s.stopDisabled).toBe(true);
  });

  it("blocks Stop while another run mutation is in flight", () => {
    const s = runDockState({ ...base, busy: true, status: "running" });
    expect(s.stopDisabled).toBe(true);
  });
});
