/**
 * Pure derivations for the Home page mockup (`/home` - design
 * `ai/FE/home-page-design.md` v5). Everything here is side-effect free so the
 * ordering/cap rules of §4-§5 stay unit-testable and the route stays thin.
 */

import { chatHref, withSource } from "~/lib/chat-routes";
import type { WorkflowSummary } from "~/lib/workflows.mappers";
import type { PriorityItem, PriorityKind, PriorityWaitingStep } from "~/lib/priority-types";
import { tr } from "~/lib/tr";

// ─────────────────────────────────────────────────────────────────────────────
// Chat destination (design §2 / §7)
// ─────────────────────────────────────────────────────────────────────────────

/** Chat-agent cards and "Start in Chat" open a new chat, with the agent preselected when there is one. */
export function chatStartHref(agentId: string | null | undefined): string {
  return agentId ? withSource("agent", agentId) : chatHref();
}

// ─────────────────────────────────────────────────────────────────────────────
// Get started (design §4)
// ─────────────────────────────────────────────────────────────────────────────

export type OnboardingStepKey =
  | "create-agent"
  | "add-knowledge"
  | "run-task"
  | "build-workflow";

export type OnboardingStep = { key: OnboardingStepKey; done: boolean; required: boolean };

/** The size the card screenshots (home-setup-previews) are drawn at, in px. */
export const PREVIEW_W = 202;
export const PREVIEW_H = 112;

export type Onboarding = {
  /**
   * The four §4 steps, in rail order: most important first. Chatting and the
   * Dataroom are what a new customer must try, so they lead; building comes
   * after the user has seen what a finished agent does.
   */
  steps: OnboardingStep[];
  doneCount: number;
  complete: boolean;
  /** Chat and the Dataroom. Setup cannot be hidden until both are done. */
  requiredCount: number;
  requiredDoneCount: number;
  requiredComplete: boolean;
};

/** Setup every new user has to finish; the other two steps are offered, not owed. */
export const REQUIRED_ONBOARDING_STEPS: readonly OnboardingStepKey[] = ["run-task", "add-knowledge"];

export type OnboardingInput = {
  /**
   * READY chat agents - ready, not merely existing, drives "Create an agent"
   * so the §4 waiting state ("waiting on `{agent}` while defaults embed") has
   * room to render while the only agents are still preparing.
   */
  agentCount: number;
  /**
   * Documents the viewer uploaded - seeded company files do not count. Null
   * (and likewise `chatCount`) when the fetch failed: unknown counts as done,
   * so an outage never forces an established user back through setup.
   */
  documentCount: number | null;
  chatCount: number | null;
  workflowCount: number;
};

export function deriveOnboarding(input: OnboardingInput): Onboarding {
  const steps: OnboardingStep[] = (
    [
      ["run-task", input.chatCount == null || input.chatCount > 0],
      ["add-knowledge", input.documentCount == null || input.documentCount > 0],
      ["create-agent", input.agentCount > 0],
      ["build-workflow", input.workflowCount > 0],
    ] as const
  ).map(([key, done]) => ({ key, done, required: REQUIRED_ONBOARDING_STEPS.includes(key) }));
  const doneCount = steps.filter((step) => step.done).length;
  const required = steps.filter((step) => step.required);
  const requiredDoneCount = required.filter((step) => step.done).length;
  return {
    steps,
    doneCount,
    complete: doneCount === steps.length,
    requiredCount: required.length,
    requiredDoneCount,
    requiredComplete: requiredDoneCount === required.length,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Action required (design §5.1)
// ─────────────────────────────────────────────────────────────────────────────

export type AttentionKind = PriorityKind | "preparing";

export type AttentionRow = {
  id: string;
  kind: AttentionKind;
  title: string;
  href: string;
  at: number | null;
  runId?: string;
  createdBy?: string;
  waitingStep?: PriorityWaitingStep;
};

export const ATTENTION_VISIBLE_ROWS = 6;

export type AttentionAction =
  | { kind: "approve" | "deny" | "upload" | "retry"; label: string }
  | { kind: "link"; label: string; href: string; primary?: true; ariaLabel?: string };

/** Only the person who started a run can decide, upload to, save from or retry it. */
export function canActOnRun(row: AttentionRow, viewerId: string | null): boolean {
  return row.runId != null && viewerId != null && row.createdBy === viewerId;
}

/** An approval whose input is an email: it is never approved unseen. */
export function isEmailApproval(row: AttentionRow): boolean {
  return row.kind === "waiting" && row.waitingStep?.nodeType === "checkpoint" && row.waitingStep.reviewFormat === "email";
}

/** `emailInPlace`: the caller shows the email itself, so it gets the decision instead of a link to the run page. */
export function attentionActions(
  row: AttentionRow,
  viewerId: string | null,
  saveChoiceLabel: string,
  emailInPlace = false,
): AttentionAction[] {
  const canMutate = canActOnRun(row, viewerId);
  switch (row.kind) {
    case "waiting": {
      if (!canMutate || row.waitingStep == null) {
        return [{ kind: "link", label: tr("common.viewRun", "View run"), href: row.href }];
      }
      if (row.waitingStep.nodeType === "file_upload") {
        return [{ kind: "upload", label: tr("workflow.uploadFile", "Upload file") }];
      }
      if (row.waitingStep.nodeType === "file_download") {
        return [{ kind: "link", label: saveChoiceLabel, href: row.href }];
      }
      // The review panel's inputs form submits these; the row offers the run.
      if (row.waitingStep.nodeType === "agent") {
        return [{ kind: "link", label: tr("common.viewRun", "View run"), href: row.href }];
      }
      // The run page opens an email's review on arrival; it is never approved unseen.
      if (isEmailApproval(row) && !emailInPlace) {
        return [
          {
            kind: "link",
            label: tr("home.attention.review", "Review"),
            href: row.href,
            // It stands in for Approve, so it keeps Approve's weight.
            primary: true,
            ariaLabel: tr("home.attention.reviewNamed", "Review {{title}}", { title: row.title }),
          },
        ];
      }
      return [
        { kind: "deny", label: tr("workflow.approval.reject", "Reject") },
        { kind: "approve", label: tr("workflow.approve", "Approve") },
      ];
    }
    case "failed": {
      const viewFailure = tr("home.attention.viewFailure", "View failure");
      return canMutate
        ? [
            { kind: "link", label: viewFailure, href: row.href },
            { kind: "retry", label: tr("workflow.run.retry", "Retry") },
          ]
        : [{ kind: "link", label: viewFailure, href: row.href }];
    }
    case "severeDrift":
    case "assistantRefusal":
      return [{ kind: "link", label: tr("logs.viewChat", "View chat"), href: row.href }];
    case "imageReview":
      return [{ kind: "link", label: tr("home.attention.review", "Review"), href: row.href }];
    case "preparing":
      return [{ kind: "link", label: tr("home.attention.openAgent", "Open agent"), href: row.href }];
  }
}

/** A wait the Needs you row can finish in one click, without opening the review panel. */
export type QuickAction = "approve" | "upload" | "download" | "retry";

/**
 * The row's one-click action, if any. An agent's inputs need the panel's form,
 * so they have none; neither does anyone but the run's starter.
 */
export function quickAction(row: AttentionRow, viewerId: string | null): QuickAction | null {
  if (!canActOnRun(row, viewerId) || (row.kind === "waiting" && row.waitingStep == null)) return null;
  switch (attentionChip(row)) {
    case "approval":
      // One click would send an email nobody read; the row opens its review instead.
      return isEmailApproval(row) ? null : "approve";
    case "upload":
      return "upload";
    case "download":
      return "download";
    case "failed":
      return "retry";
    default:
      return null;
  }
}

/**
 * A row's identity plus the state it is in. A run decided here that pauses
 * again (a re-run, a retry that fails again, its next checkpoint) keeps its
 * row id but not this, so it reappears instead of staying hidden.
 */
export function attentionRowState(row: AttentionRow): string {
  return `${row.id}|${row.waitingStep?.id ?? ""}|${row.at ?? ""}`;
}

/** A workflow run waiting on someone, or failed: Home reviews it in place. */
export function opensReviewPanel(row: AttentionRow): boolean {
  return row.runId != null && (row.kind === "waiting" || row.kind === "failed");
}

export type AttentionChip =
  | "approval"
  | "inputs"
  | "upload"
  | "download"
  | "failed"
  | "drift"
  | "refusal"
  | "imageReview"
  | "preparing";

/** What a row is asking for, in one word - the chip beside its wait time. */
export function attentionChip(row: AttentionRow): AttentionChip {
  switch (row.kind) {
    case "waiting":
      if (row.waitingStep?.nodeType === "file_upload") return "upload";
      if (row.waitingStep?.nodeType === "file_download") return "download";
      // An agent waits for its inputs, never for an approve or reject.
      if (row.waitingStep?.nodeType === "agent") return "inputs";
      return "approval";
    case "failed":
      return "failed";
    case "severeDrift":
      return "drift";
    case "assistantRefusal":
      return "refusal";
    case "imageReview":
      return "imageReview";
    case "preparing":
      return "preparing";
  }
}

export const ATTENTION_CHIP_LABEL: Record<AttentionChip, string> = {
  get approval() {
    return tr("home.attention.chip.approval", "Approval");
  },
  get inputs() {
    return tr("home.attention.chip.inputs", "Inputs");
  },
  get upload() {
    return tr("home.attention.chip.upload", "Upload");
  },
  get download() {
    return tr("home.attention.chip.download", "Download");
  },
  get failed() {
    return tr("home.attention.chip.failed", "Failed");
  },
  get drift() {
    return tr("home.attention.chip.drift", "Drift");
  },
  get refusal() {
    return tr("home.attention.chip.refusal", "Refusal");
  },
  get imageReview() {
    return tr("home.attention.chip.imageReview", "Image check");
  },
  get preparing() {
    return tr("home.attention.chip.preparing", "Preparing");
  },
};

/**
 * The row's second line: what is stuck and where. `stepLabel` is the paused or
 * failed node's name once the run preview has loaded; until then the line
 * says what is asked without naming the step.
 */
export function attentionPhrase(row: AttentionRow, stepLabel: string | null): string {
  const step = stepLabel ?? "";
  switch (attentionChip(row)) {
    case "approval":
      return stepLabel
        ? tr("home.attention.phrase.approvalAt", "Waiting for your approval at {{step}}", { step })
        : tr("home.attention.phrase.approval", "Waiting for your approval");
    case "inputs":
      return stepLabel
        ? tr("home.attention.phrase.inputsAt", "Needs your input at {{step}}", { step })
        : tr("home.attention.phrase.inputs", "Needs your input");
    case "upload":
      return stepLabel
        ? tr("home.attention.phrase.uploadAt", "Needs a file at {{step}}", { step })
        : tr("home.attention.phrase.upload", "Needs a file");
    case "download":
      return stepLabel
        ? tr("home.attention.phrase.downloadAt", "Has a file to save at {{step}}", { step })
        : tr("home.attention.phrase.download", "Has a file to save");
    case "failed":
      return stepLabel
        ? tr("home.attention.phrase.failedAt", "Failed at {{step}}", { step })
        : tr("home.attention.phrase.failed", "Failed");
    case "drift":
      return tr("home.attention.phrase.drift", "Chat is in severe drift");
    case "refusal":
      return tr("home.attention.phrase.refusal", "Chat hit an assistant refusal");
    case "imageReview":
      return tr("home.attention.phrase.imageReview", "Has images that may have been misread");
    case "preparing":
      return tr("home.attention.phrase.preparing", "Still preparing anchor words");
  }
}

export function attentionRows(input: {
  priorityItems: readonly PriorityItem[];
  preparingAgents: readonly { id: string; name: string }[];
}): AttentionRow[] {
  const priority = input.priorityItems.map(
    (item): AttentionRow => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      href: item.href,
      at: item.at,
      runId: item.runId,
      createdBy: item.createdBy,
      waitingStep: item.waitingStep,
    }),
  );
  const preparing = input.preparingAgents
    .slice()
    // A pinned collator: the server and a zh-TW browser must sort alike.
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map(
      ({ id, name }): AttentionRow => ({
        id: `agent:${id}`,
        kind: "preparing",
        title: name,
        href: `/agent-library/${encodeURIComponent(id)}`,
        at: null,
      }),
    );
  return [...priority, ...preparing];
}

// ─────────────────────────────────────────────────────────────────────────────
// Recently edited (design §5.2)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The two things you BUILD: an agent and a workflow.
 *
 * Deliberately not chats and not runs. "Pick up where you left off" could not
 * say whether it meant building, executing or chatting, so this zone answers
 * the question by construction: it is scoped to authoring only. Conversation
 * history belongs to ⌘K / Chats, and run history belongs to the workflow page
 * and the Audit trail. Nothing here is execution.
 */
export type EditedKind = "agent" | "workflow";

export type EditedRow = {
  kind: EditedKind;
  id: string;
  title: string;
  /** The agent itself for `agent`; `null` for workflows (they use `iconName`). */
  agentId: string | null;
  /** Workflow icon name; `null` for the agent-glyph kind. */
  iconName: string | null;
  /**
   * Last EDIT, never last run. A workflow that ran ten seconds ago but was
   * authored last month is a month-old row here - otherwise run recency leaks
   * execution back into a building zone.
   */
  editedAt: number;
};

/** Kind badge copy - the differentiator the row shows next to its timestamp. */
export const EDITED_KIND_LABEL: Record<EditedKind, string> = {
  get agent() {
    return tr("workflow.agent", "Agent");
  },
  get workflow() {
    return tr("workflow.workflow", "Workflow");
  },
};

/** Where a row resumes editing. Each kind has its own destination. */
export function editedHref(row: Pick<EditedRow, "kind" | "id">): string {
  const id = encodeURIComponent(row.id);
  switch (row.kind) {
    case "agent":
      return `/agent-library/${id}`;
    case "workflow":
      return `/workflow/${id}`;
  }
}

export const EDITED_CAP = 6;

const EDITED_KIND_ORDER: readonly EditedKind[] = ["agent", "workflow"];

/** Most recently edited first; ties break by title then kind for a stable SSR. */
function byEditedAt(a: EditedRow, b: EditedRow): number {
  if (a.editedAt !== b.editedAt) return b.editedAt - a.editedAt;
  const byTitle = a.title.localeCompare(b.title, "en");
  if (byTitle !== 0) return byTitle;
  return a.kind.localeCompare(b.kind, "en");
}

/**
 * Rows each kind holds even when the other kind is uniformly more recent.
 *
 * A presence floor, deliberately not an even split. A plain recency merge
 * starves a whole kind - a week spent on workflows shows six workflows and no
 * agents - but splitting the cap evenly is the opposite error: with two kinds
 * over a cap of six, three-and-three IS the whole allocation, so recency would
 * never get a say in a zone that exists to report recency. Two keeps both kinds
 * visible and leaves the remaining slots to whatever was actually edited last.
 */
export const EDITED_PER_KIND_FLOOR = 2;

/**
 * §5.2: agents and workflows interleaved by edit recency, capped at six.
 *
 * Each kind holds its {@link EDITED_PER_KIND_FLOOR} most recent rows; the rest
 * of the cap goes to pure recency. Unused floors fall through, so a workspace
 * with only agents still shows six agents.
 */
export function editedRows(
  rows: readonly EditedRow[],
  cap: number = EDITED_CAP,
): EditedRow[] {
  const limit = Math.max(0, cap);
  if (limit === 0) return [];

  const sorted = rows.slice().sort(byEditedAt);
  const admitted = new Set<EditedRow>();

  // Clamped to the fair share: a floor wider than cap/kinds would let whichever
  // kind comes first in EDITED_KIND_ORDER eat the whole cap, which is a silent
  // bias rather than a floor.
  const floor = Math.min(
    EDITED_PER_KIND_FLOOR,
    Math.floor(limit / EDITED_KIND_ORDER.length),
  );

  // Pass 1 - each kind's most recently edited rows, up to its floor.
  for (const kind of EDITED_KIND_ORDER) {
    let taken = 0;
    for (const row of sorted) {
      if (taken >= floor || admitted.size >= limit) break;
      if (row.kind !== kind) continue;
      admitted.add(row);
      taken += 1;
    }
  }

  // Pass 2 - remaining slots by pure recency, whatever the kind.
  for (const row of sorted) {
    if (admitted.size >= limit) break;
    admitted.add(row);
  }

  return sorted.filter((row) => admitted.has(row));
}

// ─────────────────────────────────────────────────────────────────────────────
// Start a task (design §5.3)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Provenance as the libraries resolve it: the viewer's own build reads "you",
 * anything else names its publisher (null when the API does not know).
 */
type HomeCardPublisher = {
  ownedByUser: boolean;
  publishedByName: string | null;
};

/** Everything the Agent Library's `AgentCard` draws, plus Home's ordering signal. */
export type HomeAgentCard = HomeCardPublisher & {
  id: string;
  name: string;
  iconName: string | null;
  color: string | null;
  /** The author's description, else a prompt excerpt - the library's blurb. */
  blurb: string;
  tags: string[];
  connectorProviders: string[];
  updatedAt: number | null;
  /** Lifetime chats, the card's "runs" figure. */
  runCount: number;
  /** Chats among the viewer's recent ones: the row's ordering tiebreak. */
  usage: number;
};

/** Everything the Workflow Library's `WorkflowCard` draws. */
export type HomeWorkflowCard = HomeCardPublisher &
  Pick<
    WorkflowSummary,
    | "id"
    | "name"
    | "iconName"
    | "graphShape"
    | "triggerKinds"
    | "cronExpression"
    | "cronTimezone"
    | "nodeCount"
    | "connectorProviders"
    | "lastRunAt"
    | "updatedAt"
    | "runCount"
  > & { description: string };

export type StartCard =
  | { kind: "agent"; id: string; pinned: boolean; agent: HomeAgentCard }
  | { kind: "workflow"; id: string; pinned: boolean; workflow: HomeWorkflowCard };

/**
 * Row caps: one row of library cards each, three across. Anything past a cap is
 * reachable through that row's "all" link rather than by growing the row - the
 * section is a launchpad, so it stays one screenful whether you own four agents
 * or forty.
 */
export const AGENT_ROW_CAP = 3;
export const WORKFLOW_ROW_CAP = 3;

/** Pinned ids first in pin order; the rest keep the order they arrive in. */
function partitionPinned<T extends { id: string }>(
  items: readonly T[],
  pins: readonly string[],
): { pinned: T[]; rest: T[] } {
  const byId = new Map(items.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const pinned: T[] = [];
  for (const id of pins) {
    if (seen.has(id)) continue;
    const item = byId.get(id);
    // Unknown pin ids (deleted cards, other orgs) contribute nothing.
    if (!item) continue;
    pinned.push(item);
    seen.add(id);
  }
  return { pinned, rest: items.filter((item) => !seen.has(item.id)) };
}

export type StartBands = {
  /** Up to {@link AGENT_ROW_CAP} agent cards, pinned first. */
  agents: StartCard[];
  /** Up to {@link WORKFLOW_ROW_CAP} workflow cards, pinned first. */
  workflows: StartCard[];
  /** Totals behind the caps, so each "all" link can name the real number. */
  agentTotal: number;
  workflowTotal: number;
};

/**
 * §5.3 ordering, now applied per row instead of across one mixed grid: within
 * each row pinned cards come first in pin order, then chat agents by
 * recency-then-usage and workflows by updated date. Recency is the agent's
 * first appearance in the recent-chats agent-id list (most recent chat first).
 * Stable and non-mutating.
 */
export function assembleStartBands(input: {
  pins: readonly string[];
  chatAgents: readonly HomeAgentCard[];
  workflows: readonly HomeWorkflowCard[];
  /** Agent ids of the recent chats, most recent first (duplicates fine). */
  recentAgentIds: readonly string[];
  agentCap?: number;
  workflowCap?: number;
}): StartBands {
  const agentCap = Math.max(0, input.agentCap ?? AGENT_ROW_CAP);
  const workflowCap = Math.max(0, input.workflowCap ?? WORKFLOW_ROW_CAP);

  const recencyRank = new Map<string, number>();
  input.recentAgentIds.forEach((agentId, index) => {
    if (!recencyRank.has(agentId)) recencyRank.set(agentId, index);
  });

  const agentSplit = partitionPinned(input.chatAgents, input.pins);
  const agents = [
    ...agentSplit.pinned.map((agent) => ({ agent, pinned: true })),
    ...agentSplit.rest
      .slice()
      .sort((a, b) => {
        const rankA = recencyRank.get(a.id) ?? Number.POSITIVE_INFINITY;
        const rankB = recencyRank.get(b.id) ?? Number.POSITIVE_INFINITY;
        if (rankA !== rankB) return rankA - rankB;
        if (a.usage !== b.usage) return b.usage - a.usage;
        return a.name.localeCompare(b.name, "en");
      })
      .map((agent) => ({ agent, pinned: false })),
  ]
    .slice(0, agentCap)
    .map(({ agent, pinned }): StartCard => ({ kind: "agent", id: agent.id, pinned, agent }));

  const workflowSplit = partitionPinned(input.workflows, input.pins);
  const workflows = [
    ...workflowSplit.pinned.map((workflow) => ({ workflow, pinned: true })),
    ...workflowSplit.rest
      .slice()
      .sort((a, b) =>
        a.updatedAt !== b.updatedAt
          ? b.updatedAt - a.updatedAt
          : a.name.localeCompare(b.name, "en"),
      )
      .map((workflow) => ({ workflow, pinned: false })),
  ]
    .slice(0, workflowCap)
    .map(({ workflow, pinned }): StartCard => ({
      kind: "workflow",
      id: workflow.id,
      pinned,
      workflow,
    }));

  return {
    agents,
    workflows,
    agentTotal: input.chatAgents.length,
    workflowTotal: input.workflows.length,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Build-state header (design §3)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Time-of-day salutation for the build-state header. Hours are the viewer's
 * local hour (0-23), from `localHourFor` in `~/lib/tz`. Before 05:00 still
 * reads as evening: nobody wants to be told good morning at 2am.
 *
 * `null` is the first visit, before the browser has written the timezone
 * cookie (`TZ_OFFSET_COOKIE`, also in `~/lib/tz`) and while the server
 * therefore has no idea what time it is where the viewer is. It answers with a
 * timeless `Welcome back` rather than a guess: wishing somebody good evening
 * over their breakfast is worse than not naming the time of day at all.
 */
export function greetingFor(
  hour: number | null,
  firstName: string | null | undefined,
  /** One line: the two-line form leans on a newline that collapses to a stray space in zh-TW. */
  { oneLine = false }: { oneLine?: boolean } = {},
): string {
  const salutation =
    hour === null
      ? tr("home.greeting.welcomeBack", "Welcome back")
      : hour < 5
        ? tr("home.greeting.evening", "Good evening")
        : hour < 12
          ? tr("home.greeting.morning", "Good morning")
          : hour < 18
            ? tr("home.greeting.afternoon", "Good afternoon")
            : tr("home.greeting.evening", "Good evening");
  const name = firstName?.trim();
  if (!name) return salutation;
  return oneLine
    ? tr("home.greeting.withNameOneLine", "{{salutation}}, {{name}}", { salutation, name })
    : tr("home.greeting.withName", "{{salutation}},\n{{name}}", { salutation, name });
}

export type StatusLineInput = {
  readyAgentCount: number;
  workflowCount: number;
  attentionCount: number;
};

/**
 * One line of live workspace state under the greeting. Facts are joined with
 * a middle dot. Workflows are omitted at zero (the build rail already offers
 * to make one); agents and attention always render, because "nothing needs
 * you" is the good news the line exists to deliver.
 */
export function statusLine(input: StatusLineInput): string {
  return [...statusFacts(input), attentionStatus(input.attentionCount)].join(" · ");
}

/** "3 need you", or "all clear" - the status line's last fact, which Home makes clickable. */
export function attentionStatus(attentionCount: number): string {
  return attentionCount === 0
    ? tr("home.status.allClear", "all clear")
    : tr("home.status.needYou", {
        count: attentionCount,
        defaultValue_one: "{{count}} needs you",
        defaultValue: "{{count}} need you",
      });
}

/** The status line's facts before the attention count. */
export function statusFacts({ readyAgentCount, workflowCount }: Omit<StatusLineInput, "attentionCount">): string[] {
  const parts: string[] = [];
  parts.push(
    readyAgentCount === 0
      ? tr("home.status.noAgentsReady", "No agents ready yet")
      : tr("home.status.agentsReady", {
          count: readyAgentCount,
          defaultValue_one: "{{count}} agent ready",
          defaultValue: "{{count}} agents ready",
        }),
  );
  if (workflowCount > 0) {
    parts.push(
      tr("home.status.workflows", {
        count: workflowCount,
        defaultValue_one: "{{count}} workflow",
        defaultValue: "{{count}} workflows",
      }),
    );
  }
  return parts;
}
