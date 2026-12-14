// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LogomarkEcho, { LogomarkEchoStatic } from "./logomark-echo";

describe("LogomarkEcho", () => {
  it.each([
    ["animated", LogomarkEcho],
    ["static", LogomarkEchoStatic],
  ])("%s mark fills via style so var() theme tokens resolve", (_name, Mark) => {
    const { container } = render(<Mark markColor="rgb(1, 2, 3)" arcColor="rgb(4, 5, 6)" />);
    const paths = [...container.querySelectorAll<SVGPathElement>("path")];
    expect(paths.length).toBeGreaterThan(1);
    for (const path of paths) expect(path).not.toHaveAttribute("fill");
    expect(paths.map((p) => p.style.fill)).toContain("rgb(1, 2, 3)");
    expect(paths.map((p) => p.style.fill)).toContain("rgb(4, 5, 6)");
  });
});
