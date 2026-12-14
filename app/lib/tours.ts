/**
 * First-visit product tours - pure, DOM-free, vitest-covered.
 *
 * Each tour runs once per user on the page it belongs to, points at real
 * controls through `data-tour` anchors, and can always be skipped. Steps are
 * capped at MAX_TOUR_STEPS so a tour stays a nudge rather than a manual.
 *
 * shortcut: "seen" lives in localStorage per user (like the Home get-started
 * `Hide`), so it does not follow the user across browsers; move it to a
 * backend preference once one exists.
 */

export const MAX_TOUR_STEPS = 5;

export type TourSide = "top" | "right" | "bottom" | "left";

export type TourStep = {
  /** Matches the `data-tour` attribute on the element the step points at. */
  target: string;
  title: string;
  body: string;
  side?: TourSide;
  /**
   * A step the user has to do rather than read: while the page reports the
   * action as not done, the primary button runs it in place of Next, and the
   * tour waits there until it is done or skipped. `id` keys the page's handler.
   */
  action?: { id: TourActionId; label: string };
  /**
   * A step that asks the user to do something moves on, exactly as Next would,
   * once they do it: `click` is a press on a control inside the anchor,
   * `submit` is a form inside it being sent, and `signal` is the page
   * reporting a value it owns changed (a choice made in a menu that renders
   * outside the anchor, a node dropped on the canvas). Steps that only explain
   * leave it unset.
   */
  advanceOn?: "click" | "submit" | { signal: TourSignalId };
};

export type TourActionId = "upload-file";

export type TourSignalId = "chat-agent" | "chat-scope" | "dataroom-search" | "workflow-nodes" | "workflow-run-mode";

export type TourId =
  | "chat"
  | "dataroom"
  | "agent-library-chat"
  | "agent-library-tool"
  | "agent-builder"
  | "workflow-library"
  | "workflow-editor";

export const TOURS: Record<TourId, TourStep[]> = {
  // In the order a first message is put together: who answers and from what
  // are settled before sending, because a sent chat locks its agent.
  chat: [
    {
      target: "chat-agent",
      title: "Pick who answers",
      body: "Each agent is set up for one kind of task. Switch agents here before you send.",
      side: "top",
      advanceOn: { signal: "chat-agent" },
    },
    {
      target: "chat-scope",
      title: "Answers come from your Dataroom",
      body: "The agent searches the files in your Dataroom. Narrow it to one folder, or type @ to point at a single file.",
      side: "bottom",
      advanceOn: { signal: "chat-scope" },
    },
    {
      target: "chat-composer",
      title: "Ask anything",
      body: "Type a question or a task here. Press Enter or the arrow to send it.",
      side: "top",
      advanceOn: "submit",
    },
    {
      target: "nav-dataroom",
      title: "Add your own files",
      body: "Upload documents to the Dataroom so your agents can draw on them.",
      side: "right",
      advanceOn: "click",
    },
  ],
  // Upload leads: setup sends new users here to add a file, so the tour asks
  // for that before it shows them around.
  dataroom: [
    {
      target: "dataroom-my-folder",
      title: "Upload your first file",
      body: "This is your own folder. Add a PDF, Word or text file your team uses. Agents can answer from it once it is processed.",
      side: "right",
      action: { id: "upload-file", label: "Upload a file" },
    },
    {
      target: "dataroom-search",
      title: "Search everything",
      body: "Find a file by name, or by a phrase from inside it.",
      side: "bottom",
      advanceOn: { signal: "dataroom-search" },
    },
    {
      target: "dataroom-org",
      title: "Your company's documents",
      body: "Files your organization shares live here. Open a folder to browse them.",
      side: "bottom",
      advanceOn: "click",
    },
    {
      target: "dataroom-sources",
      title: "Bring in more sources",
      body: "Crawl a website, or connect an app such as Google Drive.",
      side: "bottom",
      advanceOn: "click",
    },
  ],
  "agent-library-chat": [
    {
      target: "agent-library-org",
      title: "Chat agents you can use",
      body: "A chat agent answers questions in a conversation, from the documents it has been given. Open one to see how it is set up.",
      side: "bottom",
      advanceOn: "click",
    },
    {
      target: "library-tabs",
      title: "Published and drafts",
      body: "Published agents are live in chat. Agents you are still working on wait under Drafts.",
      side: "bottom",
    },
    {
      target: "library-create",
      title: "Create your own",
      body: "Describe the job and the Agent Builder drafts the rest. It takes a few minutes.",
      side: "bottom",
      advanceOn: "click",
    },
  ],
  "agent-library-tool": [
    {
      target: "agent-library-org",
      title: "Tool agents you can use",
      body: "A tool agent acts through a connected app, such as reading mail or updating a sheet. Workflows call them as steps.",
      side: "bottom",
    },
    {
      target: "library-tabs",
      title: "Published and drafts",
      body: "Published tool agents are ready for workflows. Ones you are still working on wait under Drafts.",
      side: "bottom",
      advanceOn: "click",
    },
    {
      target: "library-create",
      title: "Create a tool agent",
      body: "Pick the app it works through, then tell it what it may do there.",
      side: "bottom",
    },
  ],
  "agent-builder": [
    {
      target: "agent-builder-steps",
      title: "Four steps to an agent",
      body: "Basic info, prompt, alignment, then evals. Move between them at any time.",
      side: "bottom",
      advanceOn: "click",
    },
    {
      target: "agent-builder-coach",
      title: "Let the Agent Builder draft it",
      body: "Describe the agent you want here, and it writes the prompt and anchor words for you.",
      side: "left",
      advanceOn: "submit",
    },
    {
      target: "agent-builder-actions",
      title: "Save, then publish",
      body: "Save keeps a private draft. Publish makes the agent available to chat with.",
      side: "bottom",
      advanceOn: "click",
    },
  ],
  "workflow-library": [
    {
      target: "workflow-library-org",
      title: "Workflows run a task end to end",
      body: "A workflow chains agents and approvals, so a repeated task runs the same way every time.",
      side: "bottom",
    },
    {
      target: "library-tabs",
      title: "Published and drafts",
      body: "Published workflows can run. Ones you are still building wait under Drafts.",
      side: "bottom",
      advanceOn: "click",
    },
    {
      target: "library-create",
      title: "Build a workflow",
      body: "Open a blank canvas and add steps one at a time.",
      side: "bottom",
    },
  ],
  "workflow-editor": [
    {
      target: "workflow-palette",
      title: "Add steps",
      body: "Drag agents, checkpoints and file steps onto the canvas, then connect them in the order they run.",
      side: "right",
      advanceOn: { signal: "workflow-nodes" },
    },
    {
      target: "workflow-trigger",
      title: "Choose how it starts",
      body: "A workflow starts from a schedule, a webhook, a file upload or a manual run.",
      side: "left",
      advanceOn: "click",
    },
    {
      target: "workflow-mode",
      title: "Test it in Run",
      body: "Switch to Run to try the draft and watch each step's output.",
      side: "bottom",
      advanceOn: { signal: "workflow-run-mode" },
    },
    {
      target: "workflow-publish",
      title: "Publish when it works",
      body: "Publishing makes the workflow available to everyone it is shared with.",
      side: "bottom",
      advanceOn: "click",
    },
  ],
};

const SEEN_STORAGE_PREFIX = "echo.tour-seen.v1";

export function tourSeenKey(tourId: TourId, userId: string): string {
  return `${SEEN_STORAGE_PREFIX}:${tourId}:${userId}`;
}

export function loadTourSeen(tourId: TourId, userId: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(tourSeenKey(tourId, userId)) === "1";
  } catch {
    // No storage means no way to remember a skip, so never start the tour.
    return true;
  }
}

export function saveTourSeen(tourId: TourId, userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(tourSeenKey(tourId, userId), "1");
  } catch {
    // Best-effort.
  }
}

/**
 * Next step index whose anchor is on screen, searching from `from` in
 * `direction`, or null when none is left. Pages hide controls by permission
 * and state (no Personal folder, no publish button on a read-only draft), so a
 * missing anchor is skipped rather than pointed at nothing.
 */
export function nextPresentStep(
  steps: TourStep[],
  from: number,
  direction: 1 | -1,
  isPresent: (target: string) => boolean,
): number | null {
  for (let i = from; i >= 0 && i < steps.length; i += direction) {
    if (isPresent(steps[i].target)) return i;
  }
  return null;
}
