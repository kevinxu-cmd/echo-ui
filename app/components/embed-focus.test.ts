// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { holdFocusUntilInteraction, makeInert } from "../../.storybook/embed/focus";

describe("holdFocusUntilInteraction", () => {
  let release: (() => void) | null = null;
  afterEach(() => {
    release?.();
    release = null;
    document.body.innerHTML = "";
  });

  it("ignores focus calls until the reader presses inside the frame", () => {
    document.body.innerHTML = "<button>Close</button>";
    const button = document.querySelector("button")!;
    release = holdFocusUntilInteraction(window);
    button.focus();
    expect(document.activeElement).toBe(document.body);
    window.dispatchEvent(new Event("pointerdown"));
    button.focus();
    expect(document.activeElement).toBe(button);
  });

  it("lets a key press release focus too", () => {
    document.body.innerHTML = "<input />";
    const input = document.querySelector("input")!;
    release = holdFocusUntilInteraction(window);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    input.focus();
    expect(document.activeElement).toBe(input);
  });
});

describe("makeInert", () => {
  it("marks the whole document inert", () => {
    makeInert(document);
    expect(document.documentElement.inert).toBe(true);
    document.documentElement.inert = false;
  });
});
