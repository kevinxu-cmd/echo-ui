import { describe, expect, it } from "vitest";
import {
  workflowRunsCurl,
  workflowRunsUrl,
  workflowWebhookCurl,
  workflowWebhookExecuteUrl,
  WORKFLOW_WEBHOOK_SECRET_HEADER,
} from "./workflow-api-invoke";

describe("workflow API invoke snippets", () => {
  it("builds the runs and execute URLs, trimming the base slash and encoding the id", () => {
    expect(workflowRunsUrl("https://api.example.com/", "id/with spaces")).toBe(
      "https://api.example.com/workflows/id%2Fwith%20spaces/runs",
    );
    expect(workflowWebhookExecuteUrl("http://localhost:8000/")).toBe("http://localhost:8000/hooks/workflows/execute");
  });

  it("builds a Bearer runs curl with an input body", () => {
    const curl = workflowRunsCurl("http://localhost:8000/workflows/wf-1/runs");
    expect(curl).toContain("POST 'http://localhost:8000/workflows/wf-1/runs'");
    expect(curl).toContain("Authorization: Bearer echo_sk_YOUR_KEY");
    expect(curl).toContain(`-d '{"input":{}}'`);
  });

  it("builds a header-secret webhook curl with a JSON run-input body", () => {
    const curl = workflowWebhookCurl("http://localhost:8000/hooks/workflows/execute", { secretPlaceholder: "sekrit" });
    expect(curl).toContain(`${WORKFLOW_WEBHOOK_SECRET_HEADER}: sekrit`);
    expect(curl).toContain("Content-Type: application/json");
    expect(curl).toContain(`-d '{"key": "value"}'`);
  });
});
