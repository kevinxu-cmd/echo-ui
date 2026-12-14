import { onTestFinished, vi } from "vitest";

/**
 * jsdom runs no CSS, so Radix Presence unmounts a closed dialog panel at once. This reports the
 * animation a panel's data-state classes start in a browser, which holds a closing panel mounted
 * the way a real exit does. Restored when the test finishes.
 */
export function holdExitAnimations() {
  const getComputedStyle = window.getComputedStyle.bind(window);
  const spy = vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
    // Live, like a browser's: Presence reads it again once the panel's state flips.
    return new Proxy(getComputedStyle(element, pseudo), {
      get: (target, key) => {
        const state = element.getAttribute("data-state");
        if (key === "animationName" && state) return state === "open" ? "modal-in" : "modal-out";
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });
  onTestFinished(() => spy.mockRestore());
}
