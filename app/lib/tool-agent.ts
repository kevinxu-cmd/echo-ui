import type { PublishReadinessItem } from "~/components/agent/agent-publish-dialog";
import type { StepId } from "~/components/agent/agent-step-nav";

export type LibraryPage = "chat" | "tool";

export const LIBRARY_PAGES: readonly LibraryPage[] = ["chat", "tool"] as const;

export const DEFAULT_LIBRARY_PAGE: LibraryPage = "chat";

export const TOOL_AGENT_TAG = "tool";

export const TOOL_AGENT_PARAM = "tool";

function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase();
}

export function isReservedAgentTag(tag: string): boolean {
  return normalizeTag(tag) === TOOL_AGENT_TAG;
}

export function isToolAgent(tags: readonly string[] | null | undefined): boolean {
  return (tags ?? []).includes(TOOL_AGENT_TAG);
}

export function withoutReservedTags(tags: readonly string[] | null | undefined): string[] {
  return (tags ?? []).filter((tag) => !isReservedAgentTag(tag));
}

type LibraryTagFilter = { tags?: string[]; excludeTags?: string[] };

export function libraryTagFilter(toolAgent: boolean): LibraryTagFilter {
  return toolAgent ? { tags: [TOOL_AGENT_TAG] } : { excludeTags: [TOOL_AGENT_TAG] };
}

export function toolAgentFromSearchParams(params: URLSearchParams): boolean {
  return params.get(TOOL_AGENT_PARAM) === "1";
}

export function withToolAgentParam(params: URLSearchParams, toolAgent: boolean): URLSearchParams {
  if (toolAgent) params.set(TOOL_AGENT_PARAM, "1");
  return params;
}

export const AGENT_LIBRARY_BASE_PATH = "/agent-library";

export function newAgentPath(toolAgent: boolean): string {
  const query = withToolAgentParam(new URLSearchParams(), toolAgent).toString();
  return query ? `${AGENT_LIBRARY_BASE_PATH}/new?${query}` : `${AGENT_LIBRARY_BASE_PATH}/new`;
}

export function libraryPageFor(toolAgent: boolean): LibraryPage {
  return toolAgent ? "tool" : "chat";
}

export function agentLibraryPath(page: LibraryPage): string {
  return `${AGENT_LIBRARY_BASE_PATH}/${page}`;
}

export function agentLibraryHref(toolAgent: boolean): string {
  return agentLibraryPath(libraryPageFor(toolAgent));
}

export function libraryPageFromPathname(pathname: string): LibraryPage | null {
  const trimmed = pathname.replace(/\/+$/, "");
  if (!trimmed.startsWith(`${AGENT_LIBRARY_BASE_PATH}/`)) return null;
  const tail = trimmed.slice(AGENT_LIBRARY_BASE_PATH.length + 1);
  return LIBRARY_PAGES.find((page) => page === tail) ?? null;
}

const CHAT_AGENT_STEPS: readonly StepId[] = ["info", "prompt", "alignment", "evals"] as const;
const TOOL_AGENT_STEPS: readonly StepId[] = ["info", "prompt", "mcp"] as const;

export function builderSteps(toolAgent: boolean): readonly StepId[] {
  return toolAgent ? TOOL_AGENT_STEPS : CHAT_AGENT_STEPS;
}

export function requiresAlignmentAnchors(toolAgent: boolean): boolean {
  return builderSteps(toolAgent).includes("alignment");
}

export const MIN_ALIGNMENT_ANCHORS = 20;

export function agentPublishReadiness(
  toolAgent: boolean,
  facts: { anchorCount: number; enabledToolCount: number; anchorsLabel: string; toolLabel: string },
): PublishReadinessItem[] {
  const items: PublishReadinessItem[] = [];
  if (requiresAlignmentAnchors(toolAgent)) {
    items.push({
      id: "anchors",
      label: `${facts.anchorsLabel} (${facts.anchorCount}/${MIN_ALIGNMENT_ANCHORS})`,
      met: facts.anchorCount >= MIN_ALIGNMENT_ANCHORS,
    });
  }
  if (toolAgent) {
    items.push({ id: "tools", label: facts.toolLabel, met: facts.enabledToolCount > 0 });
  }
  return items;
}

type CopyEntry = { key: string; fallback: string };

type LibraryPageCopy = {
  title: CopyEntry;
  definition: CopyEntry;
  newAgent: CopyEntry;
  emptyTitle: CopyEntry;
  emptyHint: CopyEntry;
};

export const LIBRARY_PAGE_COPY: Record<LibraryPage, LibraryPageCopy> = {
  chat: {
    title: { key: "agentLibrary.chatAgents", fallback: "Chat agents" },
    definition: {
      key: "agentLibrary.chatAgentsDefinition",
      fallback: "People talk to these. They answer out of what they have been given to read.",
    },
    newAgent: { key: "agent.newChatAgent", fallback: "New Chat Agent" },
    emptyTitle: { key: "agentLibrary.noChatAgentsYet", fallback: "No chat agents published yet" },
    emptyHint: { key: "agentLibrary.publishDraftHint", fallback: "Publish a draft to see it here." },
  },
  tool: {
    title: { key: "agentLibrary.toolAgents", fallback: "Tool agents" },
    definition: {
      key: "agentLibrary.toolAgentsDefinition",
      fallback: "These act on connected systems. What they can touch is the whole story.",
    },
    newAgent: { key: "agent.newToolAgent", fallback: "New Tool Agent" },
    emptyTitle: { key: "agentLibrary.noToolAgentsYet", fallback: "No tool agents published yet" },
    emptyHint: {
      key: "agentLibrary.toolAgentsEmptyHint",
      fallback: "Start one with New Tool Agent, then publish it to see it here.",
    },
  },
};

export function libraryPageCopy(toolAgent: boolean): LibraryPageCopy {
  return LIBRARY_PAGE_COPY[libraryPageFor(toolAgent)];
}

export function defaultAgentIcon(toolAgent: boolean): string {
  return toolAgent ? "Wrench" : "MessagesSquare";
}
