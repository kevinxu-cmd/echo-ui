// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { RunStepAction, RunStepDetail } from "~/lib/workflows.mappers";
import { serializeReviewPayload } from "~/lib/review-payload";
import { StepIO } from "./step-io";

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-1",
    nodeId: "agent_1",
    nodeType: "agent",
    agentId: null,
    agentName: null,
    status: "succeeded",
    inputData: null,
    outputData: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    model: null,
    startedAt: null,
    completedAt: null,
    durationMs: 450,
    ...overrides,
  };
}

describe("StepIO", () => {
  it("shows a decided email approval as the email, not its JSON", () => {
    const inputData = serializeReviewPayload({
      format: "email",
      status: "ready",
      to: ["Ada <ada@example.com>"],
      cc: [],
      subject: "Shipping notice",
      body: "Thanks.",
      attachments: [],
      notes: [],
    });
    const { rerender } = render(<StepIO step={step({ nodeType: "checkpoint", inputData })} showHeader={false} />);
    expect(screen.getByText("Shipping notice")).toBeVisible();
    expect(screen.queryByRole("region", { name: "To review" })).not.toBeInTheDocument();
    rerender(<StepIO step={step({ nodeType: "checkpoint", inputData })} showHeader={false} showPayloads={false} />);
    expect(screen.queryByText("Shipping notice")).not.toBeInTheDocument();
  });

  it("copies the full block value and shows an inline Copied state", async () => {
    const user = userEvent.setup();
    render(<StepIO step={step({ outputData: "copy me" })} />);
    await user.click(screen.getByRole("button", { name: "Copy Output" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    await expect(window.navigator.clipboard.readText()).resolves.toBe("copy me");
  });

  it("shows the user message and output as read-only field cards", () => {
    render(<StepIO step={step({ inputData: "Customer email", outputData: "Reply body" })} showHeader={false} />);
    expect(screen.getByRole("region", { name: "User message" })).toHaveTextContent("Customer email");
    expect(screen.getByRole("region", { name: "Output" })).toHaveTextContent("Reply body");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand Output" })).toBeInTheDocument();
  });

  it("renders the error block on failed steps", () => {
    render(<StepIO step={step({ status: "failed", error: "LLM timeout" })} />);
    expect(screen.getByText("LLM timeout")).toBeInTheDocument();
  });

  it("parses and renders the human-approval decision from output_data", () => {
    render(
      <StepIO
        step={step({
          nodeType: "checkpoint",
          outputData: '{"decision":"approved","comment":"ship it","decided_by":"user-1234"}',
        })}
      />,
    );
    expect(screen.getByText("approved")).toBeInTheDocument();
    expect(screen.queryByText(/^by /)).not.toBeInTheDocument();
    expect(screen.getByText("· ship it")).toBeInTheDocument();
  });

  it("keeps the decision line when payloads are hidden (governance, not payload)", () => {
    render(
      <StepIO
        step={step({
          nodeType: "checkpoint",
          outputData: '{"decision":"approved","decided_by":"user-1234"}',
        })}
        showPayloads={false}
      />,
    );
    expect(screen.getByText("approved")).toBeInTheDocument();
    expect(screen.queryByText(/^by /)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Output/ })).not.toBeInTheDocument();
  });

  it("resolves the decider's display name through the run creator", () => {
    render(
      <StepIO
        step={step({
          nodeType: "checkpoint",
          outputData: '{"decision":"approved","decided_by":"user-1234"}',
        })}
        runCreator={{ createdBy: "user-1234", createdByName: "Ada Lovelace" }}
      />,
    );
    expect(screen.getByText("by Ada Lovelace")).toBeInTheDocument();
  });

  it("shows the item count for loop steps with JSON-array output", () => {
    render(<StepIO step={step({ nodeType: "loop", outputData: '["a","b","c"]' })} />);
    expect(screen.getByText("3 items")).toBeInTheDocument();
  });

  describe("agent action records", () => {
    function action(overrides: Partial<RunStepAction> = {}): RunStepAction {
      return {
        id: "act-1",
        stepId: "step-1",
        nodeId: "agent_1",
        sequence: 0,
        toolName: "send_email",
        callId: null,
        status: "succeeded",
        arguments: '{"to":"ada@example.com"}',
        output: "queued",
        error: null,
        argumentsTruncated: false,
        outputTruncated: false,
        createdAt: 1,
        ...overrides,
      };
    }

    it("lists each call with its tool name, outcome and payloads", () => {
      render(
        <StepIO
          step={step()}
          actions={[
            action(),
            action({
              id: "act-2",
              sequence: 1,
              toolName: "web_search",
              status: "no_output",
              arguments: '{"query":"echo"}',
              output: null,
            }),
          ]}
        />,
      );
      expect(screen.getByText("send_email")).toBeInTheDocument();
      expect(screen.getByText("web_search")).toBeInTheDocument();
      expect(screen.getByText('{"to":"ada@example.com"}')).toBeInTheDocument();
      expect(screen.getByText("queued")).toBeInTheDocument();
    });

    it("shows a call's error even though it is metadata-adjacent", () => {
      render(
        <StepIO
          step={step()}
          actions={[action({ status: "failed", error: "SMTP refused the recipient" })]}
        />,
      );
      expect(screen.getByText("SMTP refused the recipient")).toBeInTheDocument();
    });

    it("keeps the tool name and outcome but withholds payloads when hidden", () => {
      render(<StepIO step={step()} actions={[action()]} showPayloads={false} />);
      expect(screen.getByText("send_email")).toBeInTheDocument();
      expect(screen.queryByText('{"to":"ada@example.com"}')).toBeNull();
    });
  });
});
