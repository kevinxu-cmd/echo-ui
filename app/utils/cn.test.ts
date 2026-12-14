import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it.each([
    [["text-[var(--accent-red)]", "text-body"], "text-[var(--accent-red)] text-body"],
    [["text-body", "text-small"], "text-small"],
    [["text-menu", "text-[var(--text-primary)]"], "text-menu text-[var(--text-primary)]"],
    [["font-heading", "font-mid-regular"], "font-heading font-mid-regular"],
    [["tracking-heading", "tracking-wide"], "tracking-wide"],
  ])("merges design-system utilities %j", (input, expected) => {
    expect(cn(...input)).toBe(expected);
  });

  it.each([
    // Motion tokens: the later duration / easing wins.
    [["duration-base", "duration-fast"], "duration-fast"],
    [["duration-slow", "duration-200"], "duration-200"],
    [["ease-standard", "ease-out"], "ease-out"],
    [["ease-out", "ease-standard"], "ease-standard"],
    // Elevation tokens are box-shadows, not shadow colours.
    [["shadow-elevation-1", "shadow-elevation-2"], "shadow-elevation-2"],
    [["shadow-elevation-1", "shadow-none"], "shadow-none"],
    [["shadow-elevation-0", "shadow-[0_0_0_1px_var(--border-default)]"], "shadow-[0_0_0_1px_var(--border-default)]"],
    [["shadow-elevation-2", "shadow-[var(--accent-red)]"], "shadow-elevation-2 shadow-[var(--accent-red)]"],
    // Keyframe tokens are animations, including ones added after this list.
    [["animate-spin", "animate-none"], "animate-none"],
    [["animate-menu-in", "animate-tooltip-in"], "animate-tooltip-in"],
    [["motion-safe:animate-menu-in", "motion-safe:animate-none"], "motion-safe:animate-none"],
    // Variants stay separate: reduced motion does not cancel the base animation.
    [["animate-spin", "motion-reduce:animate-none"], "animate-spin motion-reduce:animate-none"],
    // font-regular is a weight: it replaces a weight, never a family.
    [["font-body", "font-regular"], "font-body font-regular"],
    [["font-medium", "font-regular"], "font-regular"],
    [["font-regular", "font-semibold"], "font-semibold"],
  ])("lets the later token class win %j", (input, expected) => {
    expect(cn(...input)).toBe(expected);
  });
});
