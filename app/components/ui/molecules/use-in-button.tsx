/**
 * The hover affordance on a library card's title row (spec
 * ai/FE/nav-runs-search-spec.md section 6): "Chat" on an agent, "Run" on a
 * workflow.
 *
 * Reveal is opacity, not `display: none` as the boards paint it, because
 * display:none takes the button out of the tab order and a keyboard user would
 * never reach it. `group-focus-within/card` is the pattern library-card.tsx
 * already uses for the panel's hover styles, so the card lights up and the
 * button appears together when a keyboard user tabs in.
 */
import { MessagesSquare, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { PRIMARY_BUTTON_SURFACE } from "~/components/ui/atoms/button";

import { runsHref, withSource } from "~/lib/chat-routes";
import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

function workflowRunsHref(workflowId: string): string {
  return `${runsHref()}?${new URLSearchParams({ grain: "run", workflow: workflowId })}`;
}

export type UseInButtonProps = {
  kind: "agent" | "workflow";
  id: string;
  name: string;
  /** Renders at 50% with a reason rather than hiding; a missing control is harder to diagnose. */
  disabled?: boolean;
};

/**
 * The hover action on a library card's title row: "Chat" on an agent, "Run"
 * on a workflow.
 *
 * On an agent it opens a new chat with that agent selected; on a workflow it
 * opens Runs filtered to that workflow. It stays invisible until the nearest
 * `group/card` ancestor, such as a `LibraryCard`, is hovered or holds focus.
 *
 * It fades in with opacity rather than appearing from `display: none`, so it
 * stays in the tab order, and a keyboard user who tabs into the card sees it
 * appear with the card's hover styles. When `disabled`, it stays in place at
 * half opacity, with a tooltip that says why.
 */
export function UseInButton({ kind, id, name, disabled = false }: UseInButtonProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isAgent = kind === "agent";
  const Icon = isAgent ? MessagesSquare : Play;
  const label = isAgent
    ? t("library.chatLabel", "Chat")
    : t("library.runLabel", "Run");
  const accessibleName = isAgent
    ? t("library.chatWith", "Chat with {{name}}", { name })
    : t("library.runWorkflow", "Run {{name}}", { name });
  const disabledReason = isAgent
    ? t("library.useInChatsDisabled", "This agent is not ready yet")
    : t("library.useInRunsDisabled", "This workflow has no active version");

  return (
    <Tooltip label={disabled ? disabledReason : undefined}>
      <button
        type="button"
        disabled={disabled}
        aria-label={accessibleName}
        onClick={() =>
          navigate(isAgent ? withSource("agent", id) : workflowRunsHref(id))
        }
        className={cn(
          "inline-flex h-[22px] shrink-0 items-center gap-[4px] whitespace-nowrap rounded-[6px] px-[8px] text-[11px] font-medium leading-none",
          PRIMARY_BUTTON_SURFACE,
          "opacity-0 transition-opacity duration-fast ease-out group-hover/card:opacity-100 group-focus-within/card:opacity-100 focus-visible:opacity-100",
          "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          disabled && "cursor-not-allowed disabled:opacity-50",
        )}
      >
        <Icon className="size-3" size={12} strokeWidth={2} aria-hidden />
        {label}
      </button>
    </Tooltip>
  );
}
