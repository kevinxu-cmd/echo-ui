/**
 * Pure derivation for the composer's agent trigger (design §6.1).
 *
 * Relocated from the deleted `chat-context-tray-core.ts`: same three states,
 * now describing an inline dropdown trigger rather than a tray chip.
 */

/** Minimal data needed to render an `AgentGlyph`. */
export type AgentGlyphData = {
  id: string;
  iconName?: string | null;
  color?: string | null;
};

/** An agent option as the trigger and dropdown need it. */
export type AgentTriggerOption = AgentGlyphData & {
  name: string;
  /** One-line description shown muted beside the name. */
  blurb?: string;
};

/**
 * - `unselected`: no agent resolved. Stacked candidate glyphs; opens the dropdown.
 * - `selected`: one agent, still changeable. Opens the dropdown.
 * - `locked`: the thread has started. No chevron; opens the agent settings sheet.
 */
export type AgentTriggerState =
  | { state: "unselected"; candidates: AgentGlyphData[] }
  | { state: "selected" | "locked"; agent: AgentGlyphData & { name: string } };

/** How many candidate glyphs the unselected trigger stacks. */
export const AGENT_CANDIDATE_COUNT = 3;

/**
 * An id that is empty or no longer in `agentOptions` (deleted or hidden agent)
 * degrades to `unselected` even when locked, since there is no agent to show
 * settings for.
 */
export function deriveAgentTriggerState(input: {
  agentId: string;
  agentOptions: AgentTriggerOption[];
  locked: boolean;
}): AgentTriggerState {
  const { agentId, agentOptions, locked } = input;
  const match = agentId ? agentOptions.find((option) => option.id === agentId) : undefined;
  if (match) {
    return {
      state: locked ? "locked" : "selected",
      agent: { id: match.id, iconName: match.iconName, color: match.color, name: match.name },
    };
  }
  return {
    state: "unselected",
    candidates: agentOptions
      .slice(0, AGENT_CANDIDATE_COUNT)
      .map(({ id, iconName, color }) => ({ id, iconName, color })),
  };
}
