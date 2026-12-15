// An agent's published versions and open drafts, shared by the agent builder stories.
import type { AgentDraft, AgentVersion } from "./agent-builder-shell";

export const STORY_VERSIONS: AgentVersion[] = [
  { id: "v4", n: 4, group: "This week", date: "Sep 24", author: "Jordan Reyes", current: true },
  { id: "v3", n: 3, group: "This week", date: "Sep 21", author: "Jordan Reyes" },
  { id: "v2", n: 2, group: "Earlier", date: "Aug 30", author: "Priya Shah" },
  { id: "v1", n: 1, group: "Earlier", date: "Aug 12", author: "Priya Shah" },
];

export const STORY_DRAFTS: AgentDraft[] = [
  {
    id: "d1",
    name: "Tighter indemnity prompt",
    basedOnVersion: 4,
    editedLabel: "edited 2h ago",
    visibility: "personal",
    mine: true,
  },
  {
    id: "d2",
    name: "Add EU clause library",
    basedOnVersion: 3,
    editedLabel: "edited yesterday",
    visibility: "team",
    mine: false,
  },
  {
    id: "d3",
    name: "Rewrite for procurement",
    basedOnVersion: 3,
    editedLabel: "edited 3d ago",
    visibility: "org",
    mine: false,
  },
];
