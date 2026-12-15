// A published chat agent as the panels show it, shared by the agent and chat stories.
import type { PublishedAgentPanelData } from "./published-agent-panels";

export const STORY_PUBLISHED_AGENT: PublishedAgentPanelData = {
  id: "agent-legal",
  name: "Contract Analyst",
  systemPrompt:
    "You review commercial contracts for the legal team. Quote the clause you rely on, flag anything outside our standard terms, and say when a question needs a lawyer.",
  description: "Reads contracts and flags terms outside the standard playbook.",
  model: "anthropic/claude-sonnet-5",
  tags: ["Legal", "Contracts"],
  keywords: ["indemnity", "liability", "renewal", "termination"],
  visibility: "org_level",
  iconName: "Scale",
  color: "#0d9488",
  createdByName: "Mei Lin",
  enabledTools: [],
  toolCatalog: [],
  toolConnections: [],
  isOrgAdmin: true,
};
