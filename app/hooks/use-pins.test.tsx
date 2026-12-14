import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PinLabel } from "~/lib/pin-types";

import { resetPinStore, usePins, usePinServerSync } from "./use-pins";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("~/components/ui/organisms/toaster", () => ({ toast: { error: toastError } }));

const revalidate = vi.hoisted(() => vi.fn());
vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  useRevalidator: () => ({ revalidate, state: "idle" }),
}));

function RouterWrapper({ children }: { children: ReactNode }) {
  const Stub = createRoutesStub([{ path: "/", Component: () => <>{children}</> }]);
  return <Stub initialEntries={["/"]} />;
}

function stubFetch(impl: () => Promise<Response>) {
  const spy = vi.fn(impl);
  vi.stubGlobal("fetch", spy);
  return spy;
}

function renderSynced(serverPins: readonly PinLabel[] | null) {
  return renderHook(
    ({ pins }: { pins: readonly PinLabel[] | null }) => {
      usePinServerSync(pins);
      return usePins();
    },
    { wrapper: RouterWrapper, initialProps: { pins: serverPins } },
  );
}

const AGENT = { id: "agent-1", pinned: false };

afterEach(() => {
  vi.unstubAllGlobals();
  toastError.mockReset();
  revalidate.mockReset();
  resetPinStore();
});

describe("usePins", () => {
  it("flips before the request resolves, sends the target state, then calls back", async () => {
    let release: (value: Response) => void = () => {};
    const spy = stubFetch(() => new Promise<Response>((resolve) => (release = resolve)));
    const { result } = renderSynced([]);

    act(() => {
      void result.current.togglePin("agent", AGENT);
    });
    expect(result.current.isPinned("agent", AGENT)).toBe(true);

    await act(async () => release(new Response(null, { status: 200 })));

    const [path, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/api/pins");
    expect(JSON.parse(String(init.body))).toEqual({ itemType: "agent", itemId: "agent-1", pinned: true });
    await waitFor(() => expect(revalidate).toHaveBeenCalledTimes(1));
  });

  it("ignores a second click while the first toggle is still in flight", async () => {
    let answer: (response: Response) => void = () => {};
    const spy = stubFetch(() => new Promise((resolve) => (answer = resolve)));
    const { result } = renderSynced([]);

    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.togglePin("agent", AGENT);
    });
    await act(async () => {
      await result.current.togglePin("agent", AGENT);
    });
    await act(async () => {
      answer(new Response(null, { status: 204 }));
      await first;
    });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(result.current.isPinned("agent", AGENT)).toBe(true);
  });

  it("rolls back and toasts when the server refuses, without calling back", async () => {
    stubFetch(async () => new Response(null, { status: 500 }));
    const { result } = renderSynced([]);

    await act(async () => {
      await result.current.togglePin("agent", AGENT);
    });

    expect(result.current.isPinned("agent", AGENT)).toBe(false);
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("shares one toggle across surfaces and keeps item types apart", async () => {
    stubFetch(async () => new Response(null, { status: 200 }));
    const { result } = renderHook(() => ({ card: usePins(), sidebar: usePins() }), {
      wrapper: RouterWrapper,
    });

    await act(async () => {
      await result.current.card.togglePin("agent", { id: "shared", pinned: false, title: "Support" });
    });

    expect(result.current.sidebar.isPinned("agent", { id: "shared", pinned: false })).toBe(true);
    expect(result.current.sidebar.isPinned("chat", { id: "shared", pinned: false })).toBe(false);
    expect(result.current.sidebar.optimisticPins).toEqual([
      { itemType: "agent", itemId: "shared", title: "Support" },
    ]);
  });

  it("keeps a settled pin through one stale server answer, drops it once the server agrees", async () => {
    let release: (value: Response) => void = () => {};
    const responses: Array<() => Promise<Response>> = [
      async () => new Response(null, { status: 200 }),
      () => new Promise<Response>((resolve) => (release = resolve)),
    ];
    stubFetch(() => (responses.shift() as () => Promise<Response>)());
    const { result, rerender } = renderSynced([]);
    const c1: PinLabel = { itemType: "chat", itemId: "c1", title: "Refunds" };

    await act(async () => {
      await result.current.togglePin("chat", { id: "c1", pinned: false, title: "Refunds" });
    });
    act(() => {
      void result.current.togglePin("workflow", { id: "w1", pinned: false, title: "Nightly" });
    });

    rerender({ pins: [] });
    expect(result.current.isPinned("chat", { id: "c1", pinned: false })).toBe(true);

    rerender({ pins: [c1] });
    await waitFor(() =>
      expect(result.current.optimisticPins.map((pin) => pin.itemId)).toEqual(["w1"]),
    );
    expect(result.current.isPinned("chat", { id: "c1", pinned: false })).toBe(true);

    rerender({ pins: [] });
    expect(result.current.isPinned("chat", { id: "c1", pinned: true })).toBe(false);
    await act(async () => release(new Response(null, { status: 200 })));
  });
});
