import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge, validators } from "tailwind-merge";

// tailwind-merge only dedupes classes it can place in a group, and it only
// knows Tailwind's stock scales. Every Echo token utility (defined in app.css
// @theme) is registered here, so a later class replaces an earlier one of the
// same kind instead of both shipping and the stylesheet order deciding.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      // Any `animate-*` name is an animation, so new keyframe tokens merge
      // without having to be listed here first.
      animate: [validators.isAny],
      ease: ["standard"],
      // Without these, `shadow-elevation-*` reads as a shadow colour and never
      // replaces (or is replaced by) `shadow-none` / `shadow-[...]`.
      shadow: [
        "elevation-0",
        "elevation-1",
        "elevation-1-hover",
        "elevation-2",
        "drawer",
        "bevel-strong",
        "bevel-soft",
        "well",
      ],
    },
    classGroups: {
      // Font-size, not text colour, so text-body never strips text-[var(--accent-red)].
      "font-size": [
        "text-h1",
        "text-h2",
        "text-h3",
        "text-h4",
        "text-h5",
        "text-h6",
        "text-h7",
        "text-paragraph",
        "text-body",
        "text-menu",
        "text-small",
        "text-caption",
      ],
      // Weights, not font families, so they never strip font-heading/font-body.
      "font-weight": ["font-regular", "font-mid-regular"],
      duration: [{ duration: ["fast", "base", "slow"] }],
      // Named letter-spacing utilities (tracking-heading/-body/-mono) must be
      // in the tracking group so a later tracking-* class replaces them.
      tracking: ["tracking-heading", "tracking-body", "tracking-mono"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
