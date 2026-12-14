import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { errorPanel, isBenignError } from "../../.storybook/embed/errors";

describe("isBenignError", () => {
  it("ignores the browser's ResizeObserver loop notices, which carry no error object", () => {
    expect(isBenignError({ error: null, message: "ResizeObserver loop limit exceeded" })).toBe(true);
    expect(
      isBenignError({ error: undefined, message: "ResizeObserver loop completed with undelivered notifications." }),
    ).toBe(true);
  });

  it("treats every real error as fatal, even one that mentions ResizeObserver", () => {
    expect(isBenignError({ error: new Error("ResizeObserver loop"), message: "ResizeObserver loop" })).toBe(false);
    expect(isBenignError({ error: null, message: "Script error." })).toBe(false);
    expect(isBenignError({ error: new TypeError("x is undefined"), message: "Uncaught TypeError: x is undefined" })).toBe(
      false,
    );
  });
});

describe("errorPanel", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows a failure beside the story root, leaving React's tree alone, and clears it for the next render", () => {
    document.body.innerHTML = '<div id="root"></div>';
    const rootElement = document.getElementById("root")!;
    const { rerender, unmount } = render(<p>First render</p>, { container: rootElement });

    const panel = errorPanel(document);
    panel.show("The story threw.");
    expect(rootElement.innerHTML).toBe("<p>First render</p>");
    expect(document.querySelector('[role="alert"]')?.textContent).toBe("The story threw.");

    panel.show("It threw again.");
    expect(document.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe("It threw again.");

    // A theme switch renders again, and React can still update its own DOM.
    panel.clear();
    rerender(<p>Second render</p>);
    expect(rootElement.innerHTML).toBe("<p>Second render</p>");
    expect(document.querySelector('[role="alert"]')).toBeNull();
    unmount();
  });
});
