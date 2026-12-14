/** Why an item needs a human. Drives the row's dot color and its hover card. */
export type PriorityKind = "waiting" | "failed" | "severeDrift" | "assistantRefusal" | "imageReview";

export type PriorityGroup = "workflow" | "chats" | "documents";

export type PriorityItem = {
  /** Stable across polls: `run:<runId>` or `chat:<chatId>`. Identity for the newly-observed diff. */
  id: string;
  group: PriorityGroup;
  kind: PriorityKind;
  /** Row title: the workflow's name for a run, the chat's title for a chat. */
  title: string;
  /** Where clicking the row goes. */
  href: string;
  /** Epoch ms this state began. Drives the hover card's relative age and the failed window. */
  at: number;
  /** Set on workflow items so a mutation can target the run. Absent on chat items. */
  runId?: string;
  createdBy?: string;
  waitingStep?: PriorityWaitingStep;
};

export type PriorityWaitingStep = {
  id: string;
  nodeType: string;
  /** Set when the step's input is an email, which must be reviewed on the run page before approval. */
  reviewFormat?: "email";
};

/** What the workflow library shows per workflow. Not the same thing as a run status. */
export type WorkflowActivityStatus = "running" | "waiting" | "failed" | "idle";

export type PriorityPayload = {
  items: PriorityItem[];
  /** Keyed by workflow id. Workflows with no runs are present and `idle`. */
  workflowStatuses: Record<string, WorkflowActivityStatus>;
};
