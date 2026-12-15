import type { Meta, StoryObj } from "@storybook/react-vite";
import { composeStory, setProjectAnnotations } from "@storybook/react-vite";
import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import preview from "../preview";
import { errorPanel, isBenignError } from "./errors";
import { holdFocusUntilInteraction, makeInert } from "./focus";
import { isParentMessage, moduleKey, parseEmbedQuery, type ChildMessage, type Theme } from "./protocol";
import "./embed.css";

type StoriesModule = { default: Meta } & Record<string, StoryObj | Meta>;

// Lazy, so a page downloads only the one story module it embeds.
const modules = import.meta.glob<StoriesModule>("../../app/components/**/*.stories.tsx");

setProjectAnnotations([preview]);

function post(message: ChildMessage) {
  if (window.parent !== window) window.parent.postMessage(message, window.location.origin);
}

const rootElement = document.getElementById("root")!;
const root = createRoot(rootElement);
// Visible when someone opens the harness URL directly; it sits beside #root,
// which React owns, so a later render can still recover.
const panel = errorPanel(document);

function fail(message: string) {
  post({ type: "echo-docs:error", message });
  panel.show(message);
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    fail(error.message);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// A story can throw outside React's render phase: in an event handler, a
// timer, or a rejected promise. None of those reach `Boundary`, which only
// catches render-phase errors, so without these the failure would be silent
// on both sides of the iframe. Registered once, before `main()` runs, so
// nothing that happens during startup can slip past them either. The
// browser's ResizeObserver loop notice also arrives as a window error, and is
// not one.
window.addEventListener("error", (event) => {
  if (isBenignError(event)) return;
  fail(event.error?.message ?? event.message);
});
window.addEventListener("unhandledrejection", (event) => {
  const reason: unknown = event.reason;
  fail(reason instanceof Error ? reason.message : String(reason));
});

async function main() {
  const query = parseEmbedQuery(window.location.search);
  if ("error" in query) return fail(query.error);

  const load = modules[moduleKey(query.file)];
  if (!load) return fail(`There is no stories file named ${query.file}.`);
  const mod = await load();
  const annotations = mod[query.story] as StoryObj | undefined;
  if (!annotations) return fail(`${query.file} has no story named ${query.story}.`);

  const thumb = query.mode === "thumb";
  if (thumb) {
    document.documentElement.classList.add("thumb");
    makeInert(document);
  } else {
    holdFocusUntilInteraction(window);
  }

  let theme: Theme = query.theme;
  // Bumped on every render and used as `Boundary`'s key, so a theme switch
  // remounts a tripped boundary instead of leaving it stuck showing nothing.
  let renderCount = 0;
  const renderStory = () => {
    renderCount += 1;
    // Each render is a fresh attempt; a failure shows again if it recurs.
    panel.clear();
    try {
      // Theme travels as a Storybook global, so the preview's withTheme
      // decorator stays the one place that applies it.
      const Story = composeStory(annotations, mod.default, { initialGlobals: { theme, embed: true } }, query.story);
      const story = (
        <Boundary key={renderCount}>
          <Story />
        </Boundary>
      );
      // A thumbnail lays the story out on a stage inside a view (embed.css).
      // Both sit outside the keyed boundary, so they survive theme re-renders
      // and the observers below stay attached to them.
      root.render(
        thumb ? (
          <div className="thumb-view">
            <div className="thumb-stage">{story}</div>
          </div>
        ) : (
          story
        ),
      );
    } catch (error) {
      // A throw here (e.g. during a theme-switch re-render, called from the
      // "message" handler below, not from `main`) would otherwise escape
      // both `Boundary` and `main().catch(...)`.
      fail(error instanceof Error ? error.message : String(error));
    }
  };
  renderStory();

  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin || !isParentMessage(event.data)) return;
    if (event.data.theme === theme) return;
    theme = event.data.theme;
    renderStory();
  });

  if (thumb) {
    // The stage shrink-wraps the story at its natural size (embed.css); the
    // view around it scales it down to fit the card, never up, centered.
    const parts = () => {
      const view = rootElement.querySelector<HTMLElement>(":scope > .thumb-view");
      const stage = view?.querySelector<HTMLElement>(":scope > .thumb-stage");
      return view && stage ? { view, stage } : null;
    };
    const fit = () => {
      const found = parts();
      if (!found || found.view.classList.contains("is-viewport")) return;
      const { view, stage } = found;
      const frameW = rootElement.clientWidth;
      const frameH = rootElement.clientHeight;
      const scale = Math.min(1, frameW / stage.offsetWidth, frameH / stage.offsetHeight);
      // The view is the story's scroll container, padded out to the whole
      // frame in the stage's own units. A sticky header or footer then rests
      // where it belongs instead of pinning to the 160px frame, and paint that
      // spills past the story (a logo's sonar waves) shows up to the frame's
      // edge, where the frame itself clips it.
      const padX = Math.max(0, (frameW / scale - stage.offsetWidth) / 2);
      const padY = Math.max(0, (frameH / scale - stage.offsetHeight) / 2);
      view.style.padding = `${padY}px ${padX}px`;
      view.style.transform = `translate(-50%, -50%) scale(${scale})`;
    };
    // A story anchored to the viewport (an in-place modal's fixed overlay) has
    // no box of its own to scale: under the view's transform, `fixed` would
    // resolve against the view instead. Such a story keeps the frame as its
    // viewport, as it would have without the view.
    const anchoredToViewport = (stage: HTMLElement) =>
      [...stage.querySelectorAll("*")].some((el) => getComputedStyle(el).position === "fixed");
    const resize = new ResizeObserver(fit);
    resize.observe(rootElement);
    // The stage appears once React commits, and its size changes as fonts and
    // async content arrive; watch whichever stage is current.
    let observed: Element | null = null;
    new MutationObserver(() => {
      const found = parts();
      if (found && !found.view.classList.contains("is-viewport") && anchoredToViewport(found.stage)) {
        found.view.classList.add("is-viewport");
        found.view.style.padding = "";
        found.view.style.transform = "";
      }
      const stage = found?.stage ?? null;
      if (stage !== observed) {
        if (observed) resize.unobserve(observed);
        if (stage) resize.observe(stage);
        observed = stage;
      }
      fit();
    }).observe(rootElement, { childList: true, subtree: true });
  } else {
    let last = -1;
    new ResizeObserver(() => {
      const height = Math.ceil(rootElement.getBoundingClientRect().height);
      if (height === last) return;
      last = height;
      post({ type: "echo-docs:height", height });
    }).observe(rootElement);
  }

  await document.fonts.ready;
  await new Promise((resolve) => requestAnimationFrame(resolve));
  post({ type: "echo-docs:ready" });
}

main().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
