import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ScrollFade } from "~/components/scroll-fade";
import { useOverlayContainer } from "~/components/ui/atoms/portal";
import { focusFor, lastInputWasPointer } from "~/lib/input-modality";
import { cn } from "~/utils/cn";

/**
 * A dialog that interrupts the page for an answer that cannot wait, usually a
 * confirmation of something that cannot be undone.
 *
 * Modals interrupt, so they earn their place only when the answer is needed
 * before anything else can happen. For a plain yes-or-no question, use
 * `ConfirmDialog`, which is built from these parts.
 *
 * Build a modal from its parts. `Modal` holds the open state (pass `open` and
 * `onOpenChange` to control it), `ModalTrigger` wraps the control that opens
 * it, and `ModalContent` is the dialog, with `ModalHeader`, `ModalBody`, and
 * `ModalFooter` inside. `ModalTitle` becomes the dialog's accessible name and
 * `ModalDescription` its accessible description, so use them rather than
 * plain headings. The description is where the consequence goes: say what
 * will be lost, and what will not.
 */
export const Modal = Dialog.Root;
export const ModalTrigger = Dialog.Trigger;
export const ModalClose = Dialog.Close;

type ModalContextValue = {
  /**
   * Radix always generates a description id and points the dialog's aria-describedby at it,
   * even when no Description is rendered - leaving a dangling IDREF. ModalDescription
   * registers itself here so ModalContent applies Radix's sanctioned opt-out
   * (aria-describedby={undefined}) only when there is genuinely nothing describing the dialog.
   */
  setHasDescription: ((present: boolean) => void) | null;
  busy: boolean;
  hideClose: boolean;
};

const ModalContext = createContext<ModalContextValue>({ setHasDescription: null, busy: false, hideClose: true });


/**
 * Presses and focus that land here are never "outside" a dialog: another dialog stacked beside
 * it, a toast (the toaster sits above every dialog, and its actions are often about the
 * dialog's own work), a panel floated over the dialog on purpose (the dataroom selection tray
 * over View all), or the backdrop of a dialog above it that is animating out.
 */
const NOT_OUTSIDE =
  "[role=dialog],[role=alertdialog],[data-echo-toaster],[data-echo-over-dialog],[data-echo-modal-overlay][data-state=closed]";

/**
 * A closing panel stays mounted while its exit plays, but Radix stops guarding it the moment
 * `open` turns false: a second click or Enter on it would act twice (a double click on a
 * confirm). Inert takes it out of reach until it unmounts; a press there lands on its own
 * backdrop, which still absorbs it (and NOT_OUTSIDE keeps that from closing a dialog below).
 */
function inertWhileClosed(panel: HTMLDivElement | null) {
  if (!panel) return;
  const sync = () => (panel.inert = panel.dataset.state === "closed");
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(panel, { attributes: true, attributeFilter: ["data-state"] });
  return () => observer.disconnect();
}

/** The trigger a menu row's menu hangs off, through any submenus; Radix labels each menu by it. */
function menuTrigger(element: Element): Element | null {
  const menu = element.closest("[role=menu]");
  const trigger = menu && document.getElementById(menu.getAttribute("aria-labelledby") ?? "");
  return trigger ? (menuTrigger(trigger) ?? trigger) : null;
}

/**
 * Widths are the ones the hand-built dialogs already ship, so a migration keeps its
 * footprint: `xs` the compact confirms, `sm` the agent/workflow dialogs, `md` the
 * user-management forms, `lg` the invite grid, `xl` the "View all" browsers.
 */
const contentVariants = cva(
  [
    // Centred on the viewport, never grown from the trigger. The translate and the
    // keyframes' transform compose, so the .97 scale stays anchored on the centre.
    "fixed left-1/2 top-1/2 z-overlay flex max-h-[85vh] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden",
    "rounded-[16px] border border-solid border-border-subtle bg-[var(--bg-primary)] shadow-elevation-2 outline-none",
    // Enter fades + scales .97 -> 1 over duration-slow; exit runs the reverse faster
    // (duration-base) on Radix's data-state=closed, which Presence waits out before
    // unmounting. Reduced motion keeps the fade and drops the scale.
    "motion-safe:data-[state=open]:animate-modal-in motion-safe:data-[state=closed]:animate-modal-out",
    "motion-reduce:data-[state=open]:animate-modal-fade-in motion-reduce:data-[state=closed]:animate-modal-fade-out",
  ],
  {
    variants: {
      size: {
        xs: "max-w-[420px]",
        sm: "max-w-[440px]",
        md: "max-w-[520px]",
        lg: "max-w-[840px]",
        xl: "max-w-[min(1100px,92vw)]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type ModalContentProps = ComponentPropsWithoutRef<typeof Dialog.Content> &
  VariantProps<typeof contentVariants> & {
    /** Hide the top-right close button (e.g. when the footer owns dismissal). */
    hideClose?: boolean;
    /**
     * While true, Escape, an outside press and the close button no longer close the
     * dialog, so a running save cannot be orphaned. Footer buttons are the caller's
     * to disable.
     */
    busy?: boolean;
    /**
     * Where focus lands on open. Radix's default is the first tabbable element (the
     * close button is last in the DOM, so it never wins); pass a ref to pick a
     * specific control, or "content" to focus the panel itself.
     */
    initialFocus?: RefObject<HTMLElement | null> | "content";
  };

export function ModalContent({
  size,
  hideClose = false,
  busy = false,
  initialFocus,
  className,
  children,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onEscapeKeyDown,
  onPointerDownOutside,
  onFocusOutside,
  onInteractOutside,
  ...props
}: ModalContentProps) {
  const [hasDescription, setHasDescription] = useState(false);
  const container = useOverlayContainer();
  const openerRef = useRef<HTMLElement | null>(null);
  // How the dialog was opened decides the ring on both ends: a dialog opened with the mouse
  // starts and returns focus without one, even when Escape (a key) closes it.
  const openedByPointerRef = useRef(false);
  // Radix's DismissableLayer calls the dismiss handlers it got on its first render: under
  // React 19.2 its useEffectEvent never refreshes inside a forwardRef. So the handlers below
  // read busy, and the caller's own handlers, from here rather than from their closure.
  const latest = useRef({ busy, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside });
  useLayoutEffect(() => {
    latest.current = { busy, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside };
  });
  return (
    <Dialog.Portal container={container}>
      <Dialog.Overlay
        data-echo-modal-overlay=""
        className="fixed inset-0 z-overlay bg-[var(--overlay)] data-[state=open]:animate-modal-fade-in data-[state=closed]:animate-modal-fade-out"
      />
      <Dialog.Content
        ref={inertWhileClosed}
        // Placed before {...props} so an explicit caller aria-describedby always wins.
        {...(hasDescription ? null : { "aria-describedby": undefined })}
        aria-busy={busy || undefined}
        className={cn(contentVariants({ size }), className)}
        onOpenAutoFocus={(event) => {
          // Focus has not moved yet, so this is whatever opened the dialog. A menu row unmounts
          // with its menu, so its trigger stands in for it; Radix runs a row's onSelect before
          // closing the menu, so the whole chain is still mounted here.
          // shortcut: a caller that opens the dialog only after the menu unmounted finds focus on
          // <body> and restores nothing; track the last focused element if one ever does.
          const active = document.activeElement;
          const opener = active && (menuTrigger(active) ?? active);
          openerRef.current = opener instanceof HTMLElement ? opener : null;
          openedByPointerRef.current = lastInputWasPointer();
          onOpenAutoFocus?.(event);
          if (event.defaultPrevented || !initialFocus) return;
          event.preventDefault();
          const content = event.currentTarget as HTMLElement;
          const target = initialFocus === "content" ? content : initialFocus.current;
          const focusTarget = () => {
            // shortcut: only an explicit initialFocus drops the ring after a pointer; Radix's default
            // first-tabbable focus cannot take options. Focus it here too if a dialog needs it.
            if (target) focusFor(target, openedByPointerRef.current);
            // A disabled (or unmounted) target cannot take focus; the panel keeps it inside the trap.
            if (document.activeElement !== target) content.focus();
          };
          // A menu row's own focus trap is still letting go in this commit: focusing now bounces
          // through the menu and back, and that second move brings the ring back after a click.
          if (active?.closest("[role=menu]")) requestAnimationFrame(focusTarget);
          else focusTarget();
        }}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event);
          const opener = openerRef.current;
          openerRef.current = null;
          // Radix only returns focus to a ModalTrigger; a dialog opened from a plain
          // button (open={...}) would drop focus on <body> without this.
          if (event.defaultPrevented || !opener?.isConnected || opener === document.body) return;
          event.preventDefault();
          focusFor(opener, openedByPointerRef.current);
        }}
        onEscapeKeyDown={(event) => {
          latest.current.onEscapeKeyDown?.(event);
          if (latest.current.busy) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          latest.current.onPointerDownOutside?.(event);
          // Radix settles a press on its click, after the pressed control's own handler ran, so a
          // press that closed (or unmounted) a dialog stacked beside this one reads as outside it
          // here. A press inside another dialog or a toast, or on a control already removed, is not ours.
          const target = event.target;
          if (target instanceof Element && (!target.isConnected || target.closest(NOT_OUTSIDE))) {
            event.preventDefault();
          }
        }}
        onFocusOutside={(event) => {
          latest.current.onFocusOutside?.(event);
          // A modal dialog never closes on focus leaving it; this keeps a non-modal one open too.
          const target = event.target;
          if (target instanceof Element && target.closest(NOT_OUTSIDE)) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          latest.current.onInteractOutside?.(event);
          if (latest.current.busy) event.preventDefault();
        }}
        {...props}
      >
        <ModalContext.Provider value={{ setHasDescription, busy, hideClose }}>
          {children}
          {hideClose ? null : <ModalCloseButton className="absolute right-3.5 top-4" />}
        </ModalContext.Provider>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

/**
 * The house dialog close button: a 28px muted X that only takes colour on hover.
 * ModalContent renders one top-right; use this directly for a headerless layout.
 */
export function ModalCloseButton({ className, ...props }: ComponentPropsWithoutRef<"button">) {
  const { t } = useTranslation("common");
  const { busy } = useContext(ModalContext);
  return (
    <Dialog.Close
      type="button"
      aria-label={t("common.close")}
      disabled={busy}
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors duration-base ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:pointer-events-none disabled:opacity-60",
        className,
      )}
      {...props}
    >
      <X aria-hidden className="size-4" strokeWidth={2} />
    </Dialog.Close>
  );
}

const iconTileVariants = cva("mt-px flex size-9 shrink-0 items-center justify-center rounded-[10px]", {
  variants: {
    tone: {
      default: "bg-[var(--bg-tertiary)] text-[var(--text-primary)]",
      destructive: "bg-[var(--accent-red-tint)] text-[var(--accent-red)]",
      warning: "bg-[var(--accent-yellow-tint)] text-[var(--accent-dark-yellow)]",
    },
  },
  defaultVariants: { tone: "default" },
});

export type ModalHeaderProps = HTMLAttributes<HTMLDivElement> &
  VariantProps<typeof iconTileVariants> & {
    /** Optional 36px icon tile left of the title. */
    icon?: LucideIcon;
    /** Controls that sit right of the title, before the close button (a view toggle, say). */
    actions?: ReactNode;
  };

export function ModalHeader({ icon: Icon, tone, actions, className, children, ...props }: ModalHeaderProps) {
  const { hideClose } = useContext(ModalContext);
  return (
    <div
      // The right padding keeps a long title clear of the absolute close button.
      className={cn("flex shrink-0 items-start gap-3 px-5 pb-3 pt-5", !hideClose && "pr-13.5", className)}
      {...props}
    >
      {Icon ? (
        <div aria-hidden className={iconTileVariants({ tone })}>
          <Icon className="size-[18px]" strokeWidth={2} />
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>
      {/* A 28px row on the close button's centre line, so any control height lines up with the X. */}
      {actions ? <div className="-mt-1 flex h-7 shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function ModalTitle({ className, ...props }: ComponentPropsWithoutRef<typeof Dialog.Title>) {
  return (
    <Dialog.Title
      className={cn("text-balance text-paragraph font-semibold text-[var(--text-primary)]", className)}
      {...props}
    />
  );
}

export function ModalDescription({ className, ...props }: ComponentPropsWithoutRef<typeof Dialog.Description>) {
  const { setHasDescription } = useContext(ModalContext);
  useEffect(() => {
    setHasDescription?.(true);
    return () => setHasDescription?.(false);
  }, [setHasDescription]);
  return (
    <Dialog.Description className={cn("text-pretty text-small text-[var(--text-secondary)]", className)} {...props} />
  );
}

/** The one region that scrolls when the dialog hits its 85vh cap, with the house edge fade. */
export function ModalBody({ className, ...props }: ComponentPropsWithoutRef<typeof ScrollFade>) {
  // -mt-2 pt-2 leaves the content where it was but moves the scroll clip 8px up,
  // so a focused control's ring (1px plus a 6px glow) at the top is not cut off.
  return (
    <ScrollFade
      className={cn("-mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-2 pt-2", className)}
      {...props}
    />
  );
}

const footerVariants = cva("flex shrink-0 items-center justify-end gap-2 px-5", {
  variants: {
    divider: {
      true: "mt-2 border-t border-solid border-border-subtle py-4",
      false: "pb-5 pt-3",
    },
  },
  defaultVariants: { divider: true },
});

export type ModalFooterProps = HTMLAttributes<HTMLDivElement> & VariantProps<typeof footerVariants>;

export function ModalFooter({ divider, className, ...props }: ModalFooterProps) {
  return <div className={cn(footerVariants({ divider }), className)} {...props} />;
}
