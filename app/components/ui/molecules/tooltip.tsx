import { cloneElement, isValidElement, useId, useLayoutEffect, useRef, type ReactElement, type ReactNode } from "react";
import * as RadixTooltip from "@radix-ui/react-tooltip";

import { cn } from "~/utils/cn";
import { Button } from "../atoms/button";
import { useOverlayContainer } from "../atoms/portal";
import { Checkbox } from "../atoms/checkbox";
import { Switch } from "../atoms/switch";

/**
 * The one provider every Tooltip shares, mounted once at the app root (and in
 * Storybook and the test setup). Sharing it is what makes a toolbar sweep feel
 * instant: the first bubble waits `delayDuration`, and for `skipDelayDuration`
 * after one closes the next opens with no wait at all.
 */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <RadixTooltip.Provider delayDuration={300} skipDelayDuration={300} disableHoverableContent>
      {children}
    </RadixTooltip.Provider>
  );
}

export type TooltipProps = {
  /** Text (or inline node) shown inside the bubble. Empty renders the trigger alone. */
  label: ReactNode;
  /** Placement relative to the trigger. */
  side?: RadixTooltip.TooltipContentProps["side"];
  align?: RadixTooltip.TooltipContentProps["align"];
  sideOffset?: number;
  /** ms before the bubble shows, overriding the provider's 300; 0 = immediate (icon-only rails). */
  delayDuration?: number;
  /** Render the trigger alone, e.g. while its label is already visible inline. */
  disabled?: boolean;
  /**
   * The trigger: any element that takes a ref and spreads its props (every DOM
   * element does), or plain text, which gets a span. A disabled control is
   * wrapped for you, since it can neither take focus nor report hover.
   */
  children: ReactNode;
  className?: string;
};

/** Controls whose native `disabled` swallows pointer events and drops focus. */
const NATIVE_DISABLED = new Set<unknown>(["button", "input", "select", "textarea", "fieldset", Button, Checkbox, Switch]);

/** The wrapper's focus ring follows the control's own corners where they are not the default `rounded-md`. */
const RING_RADIUS = new Map<unknown, string>([
  [Checkbox, "rounded-[4px]"],
  [Switch, "rounded-full"],
]);

/**
 * Items of a composite widget (a radio group, a tab list, a menu): the group owns the one tab
 * stop and moves focus with the arrow keys, so a disabled item's wrapper must not add another.
 */
const GROUP_ITEM_ROLES = new Set(["radio", "tab", "menuitem", "menuitemradio", "menuitemcheckbox", "option"]);

type TriggerProps = {
  disabled?: boolean;
  isLoading?: boolean;
  role?: string;
  asChild?: boolean;
  className?: string;
  children?: ReactNode;
  "aria-describedby"?: string;
};

/** The natively disabled control behind `node`, also through `asChild` triggers (`<MenuTrigger asChild><Button disabled /></MenuTrigger>`). */
function disabledControl(node: ReactNode): ReactElement<TriggerProps> | null {
  if (!isValidElement<TriggerProps>(node)) return null;
  // A loading Button is natively disabled too; Button turns isLoading into `disabled`.
  const disabled = node.props.disabled === true || (node.type === Button && node.props.isLoading === true);
  if (disabled && NATIVE_DISABLED.has(node.type)) return node;
  return node.props.asChild === true ? disabledControl(node.props.children) : null;
}

function asTrigger(children: ReactNode, label: ReactNode, reasonId: string) {
  if (!isValidElement<TriggerProps>(children)) return <span>{children}</span>;
  const control = disabledControl(children);
  if (control == null) return children;
  // The wrapper takes the hover and the focus the control cannot, while the
  // control lets the pointer through. It is now the box the parent lays out,
  // so it also takes over a full-width control's stretch.
  const stretch = String(control.props.className ?? "").match(/(?<![\w-])(?:w-full|flex-1)(?![\w-])/g);
  // Inside a group the wrapper stays out of the tab order; the reason still reaches assistive
  // tech, because it describes the control itself (a hidden node can be referenced).
  const groupItem = GROUP_ITEM_ROLES.has(control.props.role ?? "");
  const describedBy = [children.props["aria-describedby"], reasonId].filter(Boolean).join(" ");
  return (
    <span
      tabIndex={groupItem ? undefined : 0}
      className={cn(
        "inline-flex cursor-not-allowed rounded-md outline-none focus-visible:shadow-[var(--shadow-focus)] [&>*]:pointer-events-none",
        RING_RADIUS.get(control.type),
        stretch,
      )}
    >
      {cloneElement(children, { "aria-describedby": describedBy })}
      <span id={reasonId} hidden>
        {label}
      </span>
    </span>
  );
}

/**
 * Hover and focus hint for any trigger. The label is the trigger's accessible
 * description (`aria-describedby` while open), never its name, so an icon-only
 * trigger still needs its own `aria-label`.
 */
export function Tooltip({
  label,
  side = "top",
  align = "center",
  sideOffset = 6,
  delayDuration,
  disabled = false,
  children,
  className,
}: TooltipProps) {
  const reasonId = useId();
  const container = useOverlayContainer();
  // Typed as Radix types its trigger; with asChild it is whatever element the trigger slots onto.
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Disabling (or re-enabling) a control swaps it into (or out of) its wrapper, a new DOM node,
  // and focus on the old one falls to <body>. Read before that commit, restored after it.
  const focusInside = useRef(false);
  focusInside.current = typeof document !== "undefined" && Boolean(triggerRef.current?.contains(document.activeElement));
  const wrapped = disabledControl(children) != null;
  useLayoutEffect(() => {
    if (focusInside.current && document.activeElement === document.body) triggerRef.current?.focus();
  }, [wrapped]);

  if (disabled || label == null || label === false || label === "") return <>{children}</>;
  return (
    <RadixTooltip.Root delayDuration={delayDuration}>
      <RadixTooltip.Trigger asChild ref={triggerRef}>
        {asTrigger(children, label, reasonId)}
      </RadixTooltip.Trigger>
      <RadixTooltip.Portal container={container}>
        <RadixTooltip.Content
          side={side}
          align={align}
          sideOffset={sideOffset}
          className={cn(
            // Above every overlay a trigger can sit in (the app's highest is z-[300]).
            "z-tooltip max-w-[320px] select-none break-words rounded-[8px] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-[10px] py-[5px] text-small font-medium text-[var(--text-primary)] shadow-elevation-1 [transform-origin:var(--radix-tooltip-content-transform-origin)]",
            // Grows from the trigger after the hover delay and shrinks back on
            // close. A skip-delay or focus open (`instant-open`) skips the
            // entrance so a sweep reads as one bubble moving. Reduced motion
            // keeps the fade and drops the scale.
            "motion-safe:data-[state=delayed-open]:animate-tooltip-in motion-safe:data-[state=closed]:animate-tooltip-out",
            "motion-reduce:data-[state=delayed-open]:animate-tooltip-fade-in motion-reduce:data-[state=closed]:animate-tooltip-fade-out",
            className,
          )}
        >
          {label}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}
