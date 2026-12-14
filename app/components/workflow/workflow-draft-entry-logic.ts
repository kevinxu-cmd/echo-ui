/**
 * Which way into a draft a published workflow offers its viewer. Every surface
 * that shows Edit or Fork (the published page header and Overview, the library
 * card and row menus) reads these, so ownership cannot pick a different verb
 * on different screens.
 */

import { WORKFLOW_EDITOR_NODE_PARAM, WORKFLOW_EDITOR_VERSION_PARAM } from "./editor-mode";

/** Edit for the workflow's owner; Fork for everyone else. */
export type PublishedDraftVerb = "edit" | "fork";

/** The facts about a published workflow that the Edit and Fork flows need. */
export type DraftEntryWorkflow = {
  id: string;
  name: string;
  createdBy: string;
  /** Draft this workflow was published from, when it still exists. */
  sourceDraftId: string | null;
};

/**
 * Ownership, not write access, picks the verb: an org admin who can delete
 * someone else's workflow still forks it rather than editing it in place.
 */
export function publishedDraftVerb(createdBy: string, viewerId: string): PublishedDraftVerb {
  return createdBy === viewerId ? "edit" : "fork";
}

export type EditEntry = { kind: "openDraft"; draftId: string } | { kind: "confirmNewDraft" };

/**
 * An owner whose source draft still exists goes straight back to it; anything
 * else confirms before a new draft is created (mirrors the agent library).
 */
export function editEntry(workflow: DraftEntryWorkflow, viewerId: string): EditEntry {
  if (workflow.createdBy === viewerId && workflow.sourceDraftId) {
    return { kind: "openDraft", draftId: workflow.sourceDraftId };
  }
  return { kind: "confirmNewDraft" };
}

/** The Fork dialog offers reviewing the source draft only to a non-owner, and only while it exists. */
export function forkOffersSourceDraft(workflow: DraftEntryWorkflow, viewerId: string): boolean {
  return workflow.createdBy !== viewerId && workflow.sourceDraftId != null;
}

export function draftHref(draftId: string): string {
  return `/workflow/draft/${encodeURIComponent(draftId)}`;
}

export function publishedWorkflowHref(workflowId: string): string {
  return `/workflow/${encodeURIComponent(workflowId)}`;
}

export type EditableDraftSource = Pick<DraftEntryWorkflow, "id" | "createdBy" | "sourceDraftId"> & {
  sourceDraftVersionId?: string | null;
};

export function workflowEditHref(
  workflow: EditableDraftSource,
  viewerId: string | null,
  nodeId?: string | null,
): string {
  const entry = viewerId != null ? editEntry({ ...workflow, name: "" }, viewerId) : null;
  if (entry?.kind !== "openDraft") return publishedWorkflowHref(workflow.id);
  const href = draftHref(entry.draftId);
  const params = new URLSearchParams();
  if (workflow.sourceDraftVersionId) params.set(WORKFLOW_EDITOR_VERSION_PARAM, workflow.sourceDraftVersionId);
  if (nodeId) params.set(WORKFLOW_EDITOR_NODE_PARAM, nodeId);
  const query = params.toString();
  return query ? `${href}?${query}` : href;
}
