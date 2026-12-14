import { cva, type VariantProps } from "class-variance-authority";
import { Search, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import { cn } from "~/utils/cn";

export const searchInputVariants = cva(
  "flex min-w-0 items-center border border-solid bg-[var(--bg-secondary)] transition-[border-color,box-shadow] duration-fast ease-out has-[input:disabled]:opacity-60",
  {
    variants: {
      size: {
        // Inside a picker or menu, where the popover already frames focus.
        sm: "h-7 gap-1.5 rounded-[8px] px-2 border-[var(--border-subtle)] hover:border-[var(--border-default)] focus-within:border-[var(--border-default)]",
        // A table toolbar or filter bar.
        md: "h-8 gap-2 rounded-[10px] px-2.5 border-[var(--border-subtle)] hover:border-[var(--border-default)] focus-within:border-[var(--border-default)] focus-within:shadow-[var(--shadow-focus)]",
        // A page-level search beside 36px controls, with the firmer frame the
        // members and agent-picker searches draw.
        lg: "h-9 gap-2 rounded-[10px] px-3 border-[var(--border-default)] hover:border-[var(--border-strong)] focus-within:border-[var(--border-strong)] focus-within:shadow-[var(--shadow-focus)]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

// One icon colour for every size: --text-disabled (what the md copies used)
// drops to 1.5:1 on the dark frame and the magnifier all but disappears.
const ICON = { sm: "size-3.5", md: "size-4", lg: "size-4" };
// lg fills the frame's height as the members search does; sm and md sit at
// their line height as the picker and toolbar copies do (1px off otherwise).
const TEXT = { sm: "text-small", md: "text-small font-medium", lg: "h-full text-body" };

export type SearchInputProps = Omit<
  ComponentPropsWithRef<"input">,
  "type" | "size" | "value" | "defaultValue" | "onChange"
> &
  VariantProps<typeof searchInputVariants> & {
    /** Controlled value. */
    value?: string;
    /** Uncontrolled starting value. */
    defaultValue?: string;
    /** Called with the new query; after `debounce` ms of quiet when set, at once on clear. */
    onValueChange?: (value: string) => void;
    /** Milliseconds to wait after the last keystroke before calling `onValueChange`. */
    debounce?: number;
    /** Content before the clear button, e.g. a "press Enter" hint. */
    trailing?: ReactNode;
  };

/**
 * The one search field: a leading magnifier, `type="search"`, and a clear
 * button once there is a query. Escape clears a non-empty query and marks
 * the key handled (`preventDefault`) before anything else hears it, so the
 * dialog, popover, menu or panel around it stays open; on an empty field
 * Escape passes through and closes it as usual.
 *
 * Name it with `aria-label` (or `aria-labelledby`); it falls back to "Search".
 * `className` styles the frame; every other prop lands on the input.
 */
export function SearchInput({
  value,
  defaultValue,
  onValueChange,
  debounce,
  size,
  trailing,
  className,
  ref,
  "aria-label": ariaLabel,
  ...props
}: SearchInputProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [draft, setDraft] = useState(value ?? defaultValue ?? "");
  const [synced, setSynced] = useState(value);
  // Queries this field reported that the controlled value has not caught up with yet, oldest
  // first. A parent that stores the query somewhere slow (the URL, behind a loader) hands them
  // back late, often after more was typed.
  const [inFlight, setInFlight] = useState<readonly string[]>([]);
  if (value !== undefined && value !== synced) {
    setSynced(value);
    const echo = inFlight.indexOf(value);
    if (echo === -1) {
      // A change from outside (a reset, a "Clear filters", a back navigation) wins over the draft.
      setInFlight([]);
      setDraft(value);
    } else {
      // One of ours arriving late: keep what has been typed since.
      setInFlight(inFlight.slice(echo + 1));
    }
  }
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const resolvedSize = size ?? "md";

  function report(next: string) {
    // A value the parent already holds never comes back as a change, so it is not waited for.
    // shortcut: capped at 20, so a parent that drops values cannot grow it; no one types further ahead.
    if (value !== undefined && next !== value) setInFlight((queue) => [...queue, next].slice(-20));
    onValueChange?.(next);
  }

  function emit(next: string, now: boolean) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!onValueChange) return;
    if (now || !debounce) report(next);
    else timer.current = setTimeout(() => report(next), debounce);
  }

  function clear() {
    setDraft("");
    emit("", true);
    inputRef.current?.focus();
  }

  const clearRef = useRef(clear);
  clearRef.current = clear;
  const hasQuery = draft !== "";
  // A Radix dialog, popover or menu closes on an Escape it hears on `document` in the capture
  // phase, before this field's own handler runs. Listening on `window` in the capture phase
  // comes first, so Escape clears the query and the overlay stays open; on an empty field
  // (no listener) Escape passes through and closes it as usual.
  useEffect(() => {
    if (!hasQuery) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.target !== inputRef.current) return;
      event.preventDefault();
      clearRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [hasQuery]);

  return (
    <div className={cn(searchInputVariants({ size }), className)}>
      <Search aria-hidden strokeWidth={2} className={cn("shrink-0 text-[var(--text-muted)]", ICON[resolvedSize])} />
      <input
        {...props}
        ref={(node) => {
          inputRef.current = node;
          if (typeof ref === "function") return ref(node);
          if (ref) ref.current = node;
        }}
        type="search"
        aria-label={ariaLabel ?? (props["aria-labelledby"] ? undefined : t("common.search", "Search"))}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          emit(event.target.value, false);
        }}
        className={cn(
          "min-w-0 flex-1 bg-transparent text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:appearance-none",
          TEXT[resolvedSize],
        )}
      />
      {trailing}
      {draft !== "" ? (
        <button
          type="button"
          aria-label={t("common.clearSearch", "Clear search")}
          onClick={clear}
          className="-mr-1 flex size-5 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <X aria-hidden strokeWidth={2} className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
