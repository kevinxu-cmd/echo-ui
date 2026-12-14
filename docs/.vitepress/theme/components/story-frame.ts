import { useData, withBase } from "vitepress";
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from "vue";

/**
 * How long a preview may take to report ready, once its page has loaded,
 * before it is shown as failed. The clock starts at the frame's `load`, not at
 * mount, so on a slow connection the skeleton stays up while the harness
 * downloads, instead of failing previews that are still on their way.
 */
const TIMEOUT_MS = 10_000;

/** The outer limit, from mount, for a frame whose page never finishes loading. */
const LOAD_TIMEOUT_MS = 60_000;

export type FrameStatus = "idle" | "loading" | "ready" | "error";

/**
 * The lifecycle every story iframe shares: mount when it nears the viewport,
 * listen for the harness's messages, keep its theme in step with the page,
 * and give up visibly if it never reports ready.
 */
export function useStoryFrame(
  host: Ref<HTMLElement | null>,
  frame: Ref<HTMLIFrameElement | null>,
  query: () => Record<string, string>,
) {
  const { isDark } = useData();
  const src = ref<string | null>(null);
  const status = ref<FrameStatus>("idle");
  const message = ref("");
  const height = ref(0);

  const theme = () => (isDark.value ? "dark" : "light");
  const postTheme = () =>
    frame.value?.contentWindow?.postMessage({ type: "echo-docs:theme", theme: theme() }, window.location.origin);

  let timer: ReturnType<typeof setTimeout> | undefined;
  let observer: IntersectionObserver | undefined;

  function fail(reason: string) {
    status.value = "error";
    message.value = reason;
    clearTimeout(timer);
  }

  function onMessage(event: MessageEvent) {
    if (event.origin !== window.location.origin || event.source !== frame.value?.contentWindow) return;
    const data = event.data as { type?: string; height?: unknown; message?: unknown };
    if (data?.type === "echo-docs:height" && typeof data.height === "number") {
      height.value = data.height;
    } else if (data?.type === "echo-docs:ready") {
      if (status.value === "loading") {
        status.value = "ready";
        clearTimeout(timer);
      }
      // The frame starts in the theme its URL named, which is stale if the
      // reader toggled since: while it loaded, or before the harness dev server
      // reloaded it after an edit. Every ready gets the current theme.
      postTheme();
    } else if (data?.type === "echo-docs:error") {
      fail(typeof data.message === "string" ? data.message : "");
    }
  }

  function armTimeout(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (status.value === "loading") fail("The preview took too long to load.");
    }, ms);
  }

  function start() {
    src.value = withBase(`/components/embed/?${new URLSearchParams({ ...query(), theme: theme() })}`);
    status.value = "loading";
    armTimeout(LOAD_TIMEOUT_MS);
  }

  function onLoad() {
    if (status.value === "loading") armTimeout(TIMEOUT_MS);
  }

  // The frame element appears once `src` is set.
  watch(
    frame,
    (element, _previous, onCleanup) => {
      if (!element) return;
      element.addEventListener("load", onLoad);
      onCleanup(() => element.removeEventListener("load", onLoad));
    },
    { flush: "post" },
  );

  onMounted(() => {
    window.addEventListener("message", onMessage);
    observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer?.disconnect();
        start();
      },
      { rootMargin: "600px 0px" },
    );
    if (host.value) observer.observe(host.value);
  });

  watch(isDark, postTheme);

  onBeforeUnmount(() => {
    window.removeEventListener("message", onMessage);
    observer?.disconnect();
    clearTimeout(timer);
  });

  return { src, status, message, height };
}
