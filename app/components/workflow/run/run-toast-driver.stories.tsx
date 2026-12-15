import type { Meta, StoryObj } from "@storybook/react-vite";

import { Toaster } from "~/components/ui/organisms/toaster";
import { trackRun } from "~/lib/workflow-run-registry";
import { RunToastDriver } from "./run-toast-driver";

const RUN_ID = "run-story";

/** A run event stream that reports two steps and then stays open, as a run in progress does. */
let streamStubbed = false;
function stubRunStream() {
  if (streamStubbed) return;
  streamStubbed = true;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith("/api/workflow-run-events")) return realFetch(input, init);
    const frames = [
      { type: "run_status", status: "running" },
      { type: "step_update", step_id: "s1", node_id: "n1", node_type: "agent", status: "succeeded" },
      { type: "step_update", step_id: "s2", node_id: "n2", node_type: "agent", status: "running" },
    ];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        for (const frame of frames) controller.enqueue(encoder.encode(`data: ${JSON.stringify(frame)}\n\n`));
      },
    });
    return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
  };
}

const meta = {
  title: "Features/Workflow/Run/RunToastDriver",
  component: RunToastDriver,
  parameters: { docs: { story: { height: 200 } } },
  decorators: [
    (Story) => {
      stubRunStream();
      trackRun({
        runId: RUN_ID,
        workflowName: "Support Escalation",
        traceHrefTemplate: "/workflow/draft/d1?mode=run&run={runId}",
        nodeLabels: { n1: "Fetch customer", n2: "Classify intent" },
        canMutate: true,
      });
      return (
        <>
          <Story />
          <Toaster />
        </>
      );
    },
  ],
} satisfies Meta<typeof RunToastDriver>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Follows a started run in a toast, step by step, so it can be left while it works. */
export const Running: Story = {};
