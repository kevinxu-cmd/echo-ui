/**
 * Bordered rounded-square agent icon, promoted from the chat setup wizard's
 * private `SelectorRowAvatar` so the agent picker's list rows, the composer
 * context tray, and the rerun menu all share one glyph treatment.
 *
 * Distinct from `AgentIconBadge` (bg-filled square with a Megaphone fallback):
 * this one is border-only and falls back to a muted `FileText` when the agent
 * has no icon configured.
 */
import { FileText } from "lucide-react";

import { agentGlyphAccent, resolveAgentLucideIcon } from "~/utils/agent-icons";
import { cn } from "~/utils/cn";

const SIZES = {
  /** Picker grid + list rows. */
  md: { box: "size-10 rounded-[10px]", icon: "size-5" },
  /** Context tray items, rerun menu rows. */
  sm: { box: "size-6 rounded-[6px]", icon: "size-3.5" },
} as const;

export type AgentGlyphProps = {
  /** The agent's icon, by its Lucide name, such as "Scale". Without one, the glyph shows a muted document icon. */
  iconName?: string | null;
  /** The agent's color, as a hex value. It colors the icon, and only applies when there is one. */
  color?: string | null;
  /** `md` is 40px, for picker rows; `sm` is 24px, for compact rows. */
  size?: keyof typeof SIZES;
  className?: string;
  /** A color that overrides the agent's own, for the icon and the placeholder alike, such as a card's accent. */
  ink?: string;
};

/**
 * An agent's icon in an outlined, rounded square, drawn in the agent's color.
 * An agent with no icon gets a muted document icon instead.
 *
 * The agent picker's rows use the `md` size, and compact rows such as the
 * rerun menu, the chat recents, and Home's lists use `sm`. It is decorative
 * (`aria-hidden`), so name the agent in text beside it. `AgentIconBadge` is
 * its filled counterpart.
 */
export function AgentGlyph({ iconName, color, size = "md", className, ink }: AgentGlyphProps) {
  const Icon = resolveAgentLucideIcon(iconName) ?? FileText;
  const sizeClasses = SIZES[size];
  // Null is the iconless fallback, which wears the muted placeholder rather
  // than a colour the agent never chose to show.
  const accent = ink ?? agentGlyphAccent(iconName, color);
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center border border-solid border-[var(--border-subtle)]",
        sizeClasses.box,
        className,
      )}
      aria-hidden
    >
      <Icon
        className={sizeClasses.icon}
        style={{ color: accent ?? "var(--text-disabled)" }}
        strokeWidth={2}
      />
    </span>
  );
}
