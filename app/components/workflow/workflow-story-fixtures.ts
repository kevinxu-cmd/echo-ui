// A graph with every node kind, palette agents, and draft versions, shared by the workflow stories.
import { Bot, FileSearch, Scale } from "lucide-react";

import type { ToolAgent } from "~/lib/workflows.mappers";
import type { DraftVersionRailItem } from "~/utils/draft-version-rail";
import { CANVAS_WORLD_PX, type AgentPickerOption, type CanvasGraph } from "./canvas-model";
import type { PaletteAgentOption } from "./palette-my-agents";

/** Real graphs sit around the middle of the world (see canvas-serialize); near its edge the world clamp skews layout. */
const X = CANVAS_WORLD_PX / 2;
const Y = CANVAS_WORLD_PX / 2;

/** trigger -> triage -> (billing | checkpoint): one of every node kind the editor draws. */
export const STORY_GRAPH: CanvasGraph = {
  triggers: [
    {
      id: "t1",
      x: X,
      y: Y,
      configured: true,
      definitions: [{ id: "d1", triggerAddKind: "schedule", scheduleTimeLocal: "09:00", scheduleRepeat: "weekly", scheduleWeekdays: [1, 3, 5] }],
    },
  ],
  agents: [
    { id: "triage", x: X + 300, y: Y, assigned: true, libraryName: "Support Triage" },
    { id: "billing", x: X + 600, y: Y - 120, assigned: true, libraryName: "Billing Assistant" },
  ],
  humans: [{ id: "h1", x: X + 600, y: Y + 140 }],
  edges: [
    { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "triage" },
    { id: "e2", fromKind: "agent", fromId: "triage", toKind: "agent", toId: "billing" },
    { id: "e3", fromKind: "agent", fromId: "triage", toKind: "human", toId: "h1" },
  ],
};

export const STORY_AGENT_OPTIONS: AgentPickerOption[] = [
  { id: "agent-1", label: "Support Triage", description: "Sorts refund requests by policy", icon: "Bot" },
  { id: "agent-2", label: "Billing Assistant", description: "Answers invoice questions", icon: "FileSearch" },
];

const DAY = 86_400_000;
const PUBLISHED = Date.UTC(2026, 10, 2);

/** My Agents: Support Triage in three published versions, and two single-version agents. */
export const STORY_PALETTE_AGENTS: PaletteAgentOption[] = [
  ...[1, 2, 3].map(
    (n): PaletteAgentOption => ({
      id: `triage-v${n}`,
      label: "Support Triage",
      description: "Sorts refund requests by policy",
      Icon: Bot,
      iconColor: "#2563eb",
      sourceDraftId: "draft-triage",
      publishedAt: PUBLISHED + n * DAY,
      ownedByUser: true,
      versionTitle: `v${n}`,
    }),
  ),
  {
    id: "billing",
    label: "Billing Assistant",
    description: "Answers invoice questions",
    Icon: FileSearch,
    iconColor: "#16a34a",
    sourceDraftId: "draft-billing",
    publishedAt: PUBLISHED,
    ownedByUser: true,
    versionTitle: "v1",
  },
  {
    id: "contracts",
    label: "Contract Analyst",
    description: "Flags unusual contract terms",
    Icon: Scale,
    iconColor: "#7c3aed",
    sourceDraftId: "draft-contracts",
    publishedAt: PUBLISHED,
    ownedByUser: false,
    versionTitle: "v2",
  },
];

function toolAgent(id: string, name: string, provider: string, description: string, connected: boolean): ToolAgent {
  return {
    id,
    name,
    slug: id,
    builtIn: true,
    iconName: null,
    description,
    systemPrompt: "",
    toolIds: [],
    providers: [provider],
    actions: [],
    connected,
  };
}

/** Tool agent templates, one per connected app. */
export const STORY_TOOL_AGENTS: ToolAgent[] = [
  toolAgent("gmail-agent", "Gmail", "gmail", "Reads, drafts, and sends email", true),
  toolAgent("drive-agent", "Google Drive", "google_drive", "Finds and saves files", true),
  toolAgent("slack-agent", "Slack", "slack", "Posts to channels", false),
];

/** A draft's saved versions, newest first. */
export const STORY_VERSIONS: DraftVersionRailItem[] = [
  { id: "ver-4", n: 4, title: "v4", date: "Nov 12, 2026", author: "Dana Reyes", current: true },
  { id: "ver-3", n: 3, title: "Add approval step", date: "Nov 10, 2026", author: "Dana Reyes", current: false },
  { id: "ver-2", n: 2, title: "v2", date: "Nov 4, 2026", author: "Sam Ortiz", current: false },
  { id: "ver-1", n: 1, title: "v1", date: "Nov 2, 2026", author: "Dana Reyes", current: false },
];
