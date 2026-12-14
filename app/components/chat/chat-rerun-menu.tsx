/**
 * "⟳ Rerun in ▾" — the assistant-turn hover-toolbar menu that replays work
 * against another agent (design §4.10, plan B7).
 *
 * Two scopes share one menu: this prompt alone, or every user turn in the
 * thread. The scope switch sits above the agent list because it changes what
 * picking an agent means, and the agent rows spell the choice out
 * ("Rerun 6 turns in Finance") so the commitment is never implicit.
 *
 * Presentation-only: the caller supplies ready agents (recents first via
 * `orderAgentsByRecency` from ./chat-rerun-core) and handles the pick —
 * typically confirm, then `stashRerun(...)` followed by navigation to `/`.
 */
import { ChevronDown, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/atoms/button";
import { Menu, MenuContent, MenuItem, MenuScroll, MenuSeparator, MenuTrigger } from "~/components/ui/molecules/menu";
import { SegmentedControl } from "~/components/ui/molecules/segmented-control";
import { AgentGlyph } from "./agent-glyph";
import type { RerunScope } from "./chat-rerun-core";

export type RerunAgent = {
  id: string;
  name: string;
  iconName?: string | null;
  color?: string | null;
};

export type ChatRerunMenuProps = {
  /** Ready agents, already ordered (recents first). */
  agents: RerunAgent[];
  /** User turns in the thread; drives the conversation-scope turn count. */
  conversationTurns: number;
  onPick: (agentId: string, scope: RerunScope) => void;
  /** Storybook-only: render with the panel already open. */
  defaultOpen?: boolean;
  /** Storybook-only: start on a given scope. */
  defaultScope?: RerunScope;
};

/** One agent row: `py-1.5` around a 24px `AgentGlyph`. */
const AGENT_ROW_HEIGHT_PX = 36;

export function ChatRerunMenu({
  agents,
  conversationTurns,
  onPick,
  defaultOpen,
  defaultScope = "prompt",
}: ChatRerunMenuProps) {
  const { t } = useTranslation("common");
  const [scope, setScope] = useState<RerunScope>(defaultScope);
  const scopeOptions: { value: RerunScope; label: string }[] = [
    { value: "prompt", label: t("chat.rerun.scopePrompt", "This prompt") },
    { value: "conversation", label: t("chat.rerun.scopeConversation", "Conversation") },
  ];
  // A one-turn thread makes the two scopes identical, so the switch would be a
  // choice without a difference.
  const scopeChoiceMatters = conversationTurns > 1;
  const effectiveScope: RerunScope = scopeChoiceMatters ? scope : "prompt";

  return (
    <Menu defaultOpen={defaultOpen}>
      <MenuTrigger asChild>
        <Button
          variant="secondary"
          size="sm"
          className="gap-1 px-2 text-small text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          leftIcon={<RefreshCw className="size-3.5" strokeWidth={2} aria-hidden />}
          rightIcon={<ChevronDown className="size-3.5" strokeWidth={2} aria-hidden />}
        >
          {t("chat.rerun.trigger", "Rerun in")}
        </Button>
      </MenuTrigger>
      <MenuContent align="start" sideOffset={4} className="w-[264px]">
        {scopeChoiceMatters && (
          <>
            <div className="px-1 pb-0.5 pt-0.5">
              <SegmentedControl
                size="sm"
                aria-label={t("chat.rerun.scopeAriaLabel", "Rerun scope")}
                options={scopeOptions}
                value={scope}
                onValueChange={setScope}
                // Inside a menu the vertical arrows belong to the agent rows; only
                // left and right move the scope.
                onKeyDown={(event) => {
                  if (event.key === "ArrowUp" || event.key === "ArrowDown") event.preventDefault();
                }}
              />
            </div>
            <MenuSeparator />
          </>
        )}
        {agents.length === 0 ? (
          <p className="px-2.5 py-1.5 text-small text-[var(--text-muted)]">
            {t("chat.rerun.noReadyAgents", "No ready agents")}
          </p>
        ) : (
          // An org with dozens of ready agents used to render every one of
          // them, so the panel ran off the top and bottom of the viewport.
          // Rows are 36px here: py-1.5 around a 24px glyph.
          <MenuScroll rowHeight={AGENT_ROW_HEIGHT_PX}>
            {agents.map((agent) => (
              // Radix's default select-close dismisses the menu after the pick. The
              // icon slot is widened to the 24px glyph the agent rows use.
              <MenuItem
                key={agent.id}
                icon={<AgentGlyph iconName={agent.iconName} color={agent.color} size="sm" />}
                shortcut={
                  effectiveScope === "conversation"
                    ? t("chat.rerun.turnCount", { count: conversationTurns, defaultValue: "{{count}} turns" })
                    : undefined
                }
                onSelect={() => onPick(agent.id, effectiveScope)}
                className="[&>span:first-child]:size-6"
              >
                {agent.name}
              </MenuItem>
            ))}
          </MenuScroll>
        )}
      </MenuContent>
    </Menu>
  );
}
