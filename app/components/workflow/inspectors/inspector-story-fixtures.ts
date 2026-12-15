// A workflow's trigger, agent node, and agent library, shared by the inspector stories.
import { Bot } from "lucide-react";

import type { CanvasAgent, CanvasTrigger, WorkflowEdge, WorkflowLibraryAgentOption } from "~/components/workflow/canvas-model";

export const STORY_TRIGGER: CanvasTrigger = {
  id: "t1",
  x: 0,
  y: 0,
  configured: true,
  definitions: [
    { id: "d-webhook", triggerAddKind: "webhook" },
    {
      id: "d-schedule",
      triggerAddKind: "schedule",
      scheduleTimeLocal: "09:00",
      scheduleRepeat: "weekly",
      scheduleWeekdays: [1, 3, 5],
      scheduleTimezone: "Europe/London",
    },
    { id: "d-event", triggerAddKind: "event", eventProvider: "github", eventName: "issue_opened" },
  ],
};

export const STORY_AGENT: CanvasAgent = { id: "a1", x: 240, y: 0, assigned: true, libraryName: "Support Triage" };

export const STORY_LIBRARY: WorkflowLibraryAgentOption[] = [
  {
    id: "agent-1",
    label: "Support Triage",
    description: "Sorts refund requests by policy",
    detail: "Reads each request, checks the order against the refund policy, and drafts a reply.",
    Icon: Bot,
  },
];

export const STORY_EDGES: WorkflowEdge[] = [{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" }];

export const noop = () => {};
