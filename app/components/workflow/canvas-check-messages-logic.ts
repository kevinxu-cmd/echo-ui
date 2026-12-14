/**
 * Model for the check messages rendered just above the check dock at the
 * bottom-center of the canvas after "Check workflow". Pure so the ordering,
 * capping, and keying rules are testable without the DOM.
 *
 * A pass produces either one green "ready" pill or a stack of amber notes;
 * engine warnings ride along in both verdicts because dropping them would make
 * "Ready to run" claim more than the engine actually said.
 */


import type { PreflightIssue, PreflightState } from "./run-preflight";
import { tr } from "~/lib/tr";

export type EngineCheckNote = {
  text: string;
  node: { kind: "trigger" | "agent" | "human" | "file_upload"; id: string } | null;
  blocking: boolean;
};

export type CheckMessage =
  | { kind: "ready"; key: string }
  | {
      kind: "note";
      key: string;
      text: string;
      /** The node to fly the canvas to when the note is clicked; null for graph-wide notes. */
      node: { kind: "trigger" | "agent" | "human" | "file_upload"; id: string } | null;
      /** True for findings that stop a run - rendered as errors; false for advisories - rendered amber. */
      blocking: boolean;
    };

/** Beyond this many pills the stack starts covering the graph it points at. */
export const CHECK_MESSAGES_MAX_VISIBLE = 5;

export function buildCheckMessages(input: {
  state: PreflightState;
  issues: PreflightIssue[];
  engineErrors: string[];
  engineWarnings: string[];
  engineIssues?: EngineCheckNote[];
}): CheckMessage[] {
  const { state, issues, engineErrors, engineWarnings, engineIssues = [] } = input;
  if (state !== "ready" && state !== "issues") return [];

  const messages: CheckMessage[] = [];
  if (state === "ready") {
    messages.push({ kind: "ready", key: "ready" });
  } else {
    issues.forEach((issue, i) => {
      messages.push({
        kind: "note",
        key: `issue-${issue.code}-${issue.node?.id ?? "graph"}-${i}`,
        text: issue.message,
        node: issue.node,
        blocking: issue.blocking,
      });
    });
    engineErrors.forEach((text, i) => {
      messages.push({ kind: "note", key: `engine-error-${i}`, text, node: null, blocking: true });
    });
  }
  engineWarnings.forEach((text, i) => {
    messages.push({ kind: "note", key: `engine-warning-${i}`, text, node: null, blocking: false });
  });
  engineIssues.forEach((note, i) => {
    if (state === "ready" && note.blocking) return;
    messages.push({ kind: "note", key: `engine-issue-${note.node?.id ?? "graph"}-${i}`, ...note });
  });

  if (messages.length <= CHECK_MESSAGES_MAX_VISIBLE) return messages;
  const hidden = messages.length - (CHECK_MESSAGES_MAX_VISIBLE - 1);
  return [
    ...messages.slice(0, CHECK_MESSAGES_MAX_VISIBLE - 1),
    {
      kind: "note",
      key: "overflow",
      text: tr("workflow.check.moreFindings", {
        count: hidden,
        defaultValue_one: "And {{count}} more finding. Fix the ones above and check again.",
        defaultValue_other: "And {{count}} more findings. Fix the ones above and check again.",
      }),
      node: null,
      blocking: true,
    },
  ];
}
