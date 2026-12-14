import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/dom";
import type { render as rtlRender, RenderOptions } from "@testing-library/react";
import i18n from "i18next";
import { transferableAbortController } from "node:util";
import { createElement, type ReactNode } from "react";
import { initReactI18next } from "react-i18next";
import { vi } from "vitest";
import enCommon from "../public/locales/en/common.json";

/**
 * The app mounts one TooltipProvider at its root (root.tsx), and a Tooltip
 * outside it throws. Every `render` gets the same provider around whatever
 * wrapper the test passes, so a component renders here the way it does in the
 * app.
 */
vi.mock("@testing-library/react", async (importOriginal) => {
  const rtl = await importOriginal<typeof import("@testing-library/react")>();
  const { TooltipProvider } = await import("~/components/ui/molecules/tooltip");
  const render = ((ui: ReactNode, options?: RenderOptions) => {
    const Inner = options?.wrapper;
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(TooltipProvider, null, Inner ? createElement(Inner, null, children) : children);
    return rtl.render(ui, { ...options, wrapper });
  }) as typeof rtlRender;
  return { ...rtl, render };
});

i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  ns: ["common"],
  defaultNS: "common",
  resources: { en: { common: enCommon } },
  interpolation: { escapeValue: false },
});

/**
 * Testing Library gives `findBy*` one second to settle. That is generous for a
 * single file and far too tight for this suite: a full run puts ~165 jsdom
 * files through a 10-core machine at once, and a render that takes 80ms alone
 * can take well over a second while nine siblings compete for the same cores.
 *
 * The symptom was `.render.test.tsx` files failing with "Unable to find role
 * ..." on a *different* handful of tests every run, while every one of them
 * passed when run on its own. Nothing was actually missing; the wait expired
 * before React committed.
 *
 * Fifteen seconds is the ceiling, not the cost - a query that resolves still
 * resolves immediately, so this slows nothing down and only changes how long a
 * genuinely absent element takes to be reported as absent. It is set that far
 * above the observed worst case on purpose: the heaviest canvas renders here
 * measure ~3.7s under a loaded run, and a ceiling within a small multiple of
 * the worst case is a flake waiting to come back on a busier machine.
 * `testTimeout` in the Vitest config is raised past it so the wait can actually
 * run to completion.
 */
configure({ asyncUtilTimeout: 15000 });

// The dataroom job stream calls fetch("/api/job-events") whenever an ingest is
// tracked. A relative URL has no origin under Node, so the real fetch rejects and
// the stream prints "[job-sse] error" into the test output. Stand in an open
// stream that, like the real one, settles only when its caller aborts.
const realFetch = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  if (input === "/api/job-events") {
    return new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
  }
  return realFetch(input, init);
}) as typeof fetch;

// jsdom replaces the global AbortController with its own, but `Request` stays
// Node's (undici), which accepts only a Node AbortSignal. So any router with a
// loader died at its first navigation: React Router builds a `Request` with a
// jsdom signal and undici throws "Expected signal to be an instance of
// AbortSignal". Bridge a foreign signal to a Node one that follows it, rather
// than swapping the global, which jsdom's own `addEventListener({ signal })`
// relies on. A Proxy keeps `instanceof Request` true for Node-made requests.
const NodeRequest = globalThis.Request;
// `transferableAbortController` is built from Node's own class, never the global.
// Typed loosely: as `typeof AbortSignal` the foreign branch would narrow to `never`.
const NodeAbortSignal = transferableAbortController().signal.constructor as new () => object;
globalThis.Request = new Proxy(NodeRequest, {
  construct(target, [input, init]: [RequestInfo | URL, RequestInit | undefined], newTarget) {
    const signal = init?.signal;
    if (signal && !(signal instanceof NodeAbortSignal)) {
      const bridge = transferableAbortController();
      if (signal.aborted) bridge.abort(signal.reason);
      else signal.addEventListener("abort", () => bridge.abort(signal.reason), { once: true });
      init = { ...init, signal: bridge.signal };
    }
    return Reflect.construct(target, [input, init], newTarget);
  },
});

// Radix Select (and other Radix primitives using pointer-capture based interactions)
// call these DOM APIs, which jsdom does not implement.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};
// jsdom implements neither; stream autoscroll (chat-stream, the run console)
// pins itself to the bottom on mount and would otherwise throw on render.
Element.prototype.scrollTo ??= () => {};
Element.prototype.scrollBy ??= () => {};

// jsdom doesn't implement ResizeObserver; useScrollFade (and anything else
// observing element resize) needs a no-op stand-in to render under jsdom.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;

class IntersectionObserverStub {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds: readonly number[] = [];
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}
globalThis.IntersectionObserver ??=
  IntersectionObserverStub as unknown as typeof IntersectionObserver;
