import { cva, type VariantProps } from "class-variance-authority";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ComponentPropsWithRef, ReactNode } from "react";

import { cn } from "~/utils/cn";

/** `neutral` is a fact worth noticing that is not a hazard, e.g. "another workflow has this name". */
export type CalloutTone = "info" | "success" | "warning" | "danger" | "neutral";

// Text-on-tint ink for the icon, the title and an untitled message: at least
// 4.5:1 on the tone's tint and on plain surfaces, in both themes. Green and
// yellow have their own text-on-tint tokens; red and blue are pulled 20%
// toward --text-primary (darker in light, lighter in dark), because the raw
// accents sit near 3.7:1 on their tints.
const INK: Record<CalloutTone, string> = {
  info: "text-[color:color-mix(in_srgb,var(--accent-blue)_80%,var(--text-primary))]",
  success: "text-[var(--accent-dark-green)]",
  warning: "text-[var(--accent-dark-yellow)]",
  danger: "text-[color:color-mix(in_srgb,var(--accent-red)_80%,var(--text-primary))]",
  neutral: "text-[var(--text-primary)]",
};

const ICON: Record<CalloutTone, ReactNode> = {
  info: <Info />,
  success: <CircleCheck />,
  warning: <TriangleAlert />,
  danger: <CircleAlert />,
  neutral: <Info />,
};

export const calloutVariants = cva("flex", {
  variants: {
    size: {
      // Dialogs, panels and form lines: the 12px most callouts use.
      sm: "gap-1.5 text-small [&>[data-callout-icon]>svg]:size-3.5",
      // A page-level banner beside 14px body copy (connections, round panel).
      md: "gap-2 text-body [&>[data-callout-icon]>svg]:size-4",
    },
    variant: {
      // A tinted panel: errors and notices that sit between blocks.
      box: "rounded-[10px] border border-solid px-3 py-2.5",
      // Icon and text only: a line under a form or inside a panel.
      inline: "",
    },
    tone: { info: "", success: "", warning: "", danger: "", neutral: "" },
  },
  compoundVariants: [
    {
      variant: "box",
      tone: "info",
      class: "border-[color:color-mix(in_srgb,var(--accent-blue)_30%,transparent)] bg-[var(--accent-blue-tint)]",
    },
    {
      variant: "box",
      tone: "success",
      class: "border-[color:color-mix(in_srgb,var(--accent-green)_30%,transparent)] bg-[var(--accent-green-tint)]",
    },
    {
      variant: "box",
      tone: "warning",
      class: "border-[color:color-mix(in_srgb,var(--accent-yellow)_30%,transparent)] bg-[var(--accent-yellow-tint)]",
    },
    {
      variant: "box",
      tone: "danger",
      class: "border-[color:color-mix(in_srgb,var(--accent-red)_30%,transparent)] bg-[var(--accent-red-tint)]",
    },
    {
      // No tint: the surface one step up with a hairline ring, so it reads as a note, not a warning.
      variant: "box",
      tone: "neutral",
      class: "border-transparent bg-[var(--bg-secondary)] shadow-[0_0_0_0.5px_var(--border-default)]",
    },
  ],
  defaultVariants: { size: "sm", variant: "box", tone: "info" },
});

export type CalloutAnnounce = "alert" | "status" | "off";

export type CalloutProps = Omit<ComponentPropsWithRef<"div">, "title" | "role"> &
  VariantProps<typeof calloutVariants> & {
    title?: ReactNode;
    /** Leave unset for the tone's icon; pass `null` (or `false`) for none. Decorative. */
    icon?: ReactNode;
    /** A button or link under the message, e.g. "Retry". */
    action?: ReactNode;
    /**
     * How assistive tech hears it. `alert` interrupts, so keep it for urgent
     * errors that appear while the person works; `status` is announced
     * politely; `off` is for content that was on the page from the start.
     * Defaults to `alert` for `danger` and `status` for every other tone.
     */
    announce?: CalloutAnnounce;
  };

/** A tinted notice: one message, an optional title above it and an optional action below. */
export function Callout({
  tone,
  variant,
  size,
  title,
  icon,
  action,
  announce,
  className,
  children,
  ...props
}: CalloutProps) {
  const resolved: CalloutTone = tone ?? "info";
  const live = announce ?? (resolved === "danger" ? "alert" : "status");
  const glyph = icon === undefined ? ICON[resolved] : icon;
  return (
    <div
      {...props}
      role={live === "off" ? undefined : live}
      className={cn(calloutVariants({ size, variant, tone: resolved }), className)}
    >
      {glyph ? (
        // One text line tall, so the icon centres on the first line however the message wraps.
        <span
          aria-hidden
          data-callout-icon
          className={cn("flex h-[1lh] shrink-0 items-center", resolved === "neutral" ? "text-[var(--text-muted)]" : INK[resolved])}
        >
          {glyph}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        {title ? <p className={cn("font-semibold", INK[resolved])}>{title}</p> : null}
        {children ? (
          <div className={title ? "mt-0.5 text-[var(--text-secondary)]" : INK[resolved]}>{children}</div>
        ) : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}
