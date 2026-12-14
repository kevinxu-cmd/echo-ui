/**
 * Copy and tone for the agent inspector's Input field.
 *
 * Input is optional only downstream of another agent, whose output is text this
 * agent can answer; everywhere else it is mandatory (see `agentInputRequired` —
 * a trigger sends `{}`, a checkpoint sends a decision envelope). That
 * distinction used to surface only after "Check workflow" or a failed Draft
 * Run, and the old placeholder ("Empty = upstream only") actively told the
 * wrong story on the nodes where Input is required. This module decides what
 * the panel says before the author leaves the field.
 */

export type AgentInputFieldState = {
  /** i18n key for the small marker beside the label. */
  badge: string;
  /** True once the field is required and still empty — drives the error tone. */
  invalid: boolean;
  /** i18n key for textarea placeholder. */
  placeholder: string;
  /** i18n key for help line under the textarea. */
  hint: string;
  /** `error` renders red; `muted` is the ordinary help tone. */
  hintTone: "error" | "muted";
  /** Whether input is required (used for HTML required/aria-required). */
  required: boolean;
};

export function agentInputFieldState(input: {
  required: boolean;
  value: string | undefined;
  /** True when the node is bound to a tool agent — it keeps its seeded system prompt. */
  isToolAgent: boolean;
}): AgentInputFieldState {
  const { required, value, isToolAgent } = input;
  const filled = (value ?? "").trim().length > 0;

  if (!required) {
    return {
      badge: "workflow.input.optional",
      invalid: false,
      required: false,
      placeholder: isToolAgent
        ? "workflow.input.optionalPlaceholderTool"
        : "workflow.input.optionalPlaceholder",
      hint: isToolAgent
        ? "workflow.input.hintToolAgent"
        : "workflow.input.hintCheckpoint",
      hintTone: "muted",
    };
  }

  return {
    badge: "workflow.input.required",
    invalid: !filled,
    required: true,
    placeholder: isToolAgent
      ? "workflow.input.requiredPlaceholderTool"
      : "workflow.input.requiredPlaceholder",
    hint: filled
      ? isToolAgent
        ? "workflow.input.hintToolAgent"
        : "workflow.input.hintCheckpoint"
      : "workflow.input.requiredEmpty",
    hintTone: filled ? "muted" : "error",
  };
}
