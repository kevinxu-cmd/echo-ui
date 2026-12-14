import { createInstance } from "i18next";
import { describe, expect, it } from "vitest";

import zhCommon from "../../../public/locales/zh-TW/common.json";
import type { CanvasGraph } from "./canvas-model";
import { workflowIssueMessage, workflowIssueNodes } from "./workflow-issues";

async function zhT() {
  const instance = createInstance();
  await instance.init({
    lng: "zh-TW",
    fallbackLng: "en",
    defaultNS: "common",
    resources: { "zh-TW": { common: zhCommon } },
    interpolation: { escapeValue: false },
  });
  return instance.t;
}

const graph: CanvasGraph = {
  triggers: [],
  agents: [{ id: "a-1", x: 0, y: 0, libraryName: "Invoice Reader" }],
  edges: [],
};

describe("workflowIssueMessage", () => {
  it("translates a known code and names the node instead of its id", async () => {
    const t = await zhT();
    const text = workflowIssueMessage(
      {
        code: "agent_missing_agent_id",
        severity: "error",
        message: "node 'a-1': agent node requires a valid agent_id",
        nodeId: "a-1",
        params: { node_id: "a-1" },
      },
      t,
      workflowIssueNodes(graph, t),
    );
    expect(text).toBe("Invoice Reader 尚未選擇 Agent。");
  });

  it("falls back to the server message for an unknown code", async () => {
    const t = await zhT();
    const text = workflowIssueMessage(
      { code: "brand_new_rule", severity: "error", message: "node 'a-1': something new", nodeId: "a-1", params: {} },
      t,
    );
    expect(text).toBe("node 'a-1': something new");
  });
});
