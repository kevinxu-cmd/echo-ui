import { describe, expect, it } from "vitest";

import {
  WORKFLOW_EDITOR_MODE_PARAM,
  canvasNodeKindForId,
  linkedVersionToOpen,
  liveRunToReopen,
  parseWorkflowEditorMode,
} from "./editor-mode";

describe("linkedVersionToOpen", () => {
  const versions = [{ id: "v9" }, { id: "v7" }];
  const params = (query: string) => new URLSearchParams(query);

  it("opens an older version of this draft named in the URL", () => {
    expect(linkedVersionToOpen(params("version=v7&node=n1"), "v9", versions)).toBe("v7");
  });

  it("stays on the head when the URL names the head", () => {
    expect(linkedVersionToOpen(params("version=v9"), "v9", versions)).toBeNull();
  });

  it("falls back to the head silently for a version this draft does not have", () => {
    expect(linkedVersionToOpen(params("version=gone"), "v9", versions)).toBeNull();
  });

  it("does nothing without the param", () => {
    expect(linkedVersionToOpen(params("node=n1"), "v9", versions)).toBeNull();
  });
});

describe("parseWorkflowEditorMode", () => {
  it("defaults to canvas when the param is absent", () => {
    expect(parseWorkflowEditorMode(new URLSearchParams())).toBe("canvas");
  });

  it.each(["canvas", "run"] as const)("parses %s", (mode) => {
    const params = new URLSearchParams({ [WORKFLOW_EDITOR_MODE_PARAM]: mode });
    expect(parseWorkflowEditorMode(params)).toBe(mode);
  });

  it.each(["eval", "history", "RUN"])("falls back to canvas for unknown value %j", (raw) => {
    const params = new URLSearchParams({ [WORKFLOW_EDITOR_MODE_PARAM]: raw });
    expect(parseWorkflowEditorMode(params)).toBe("canvas");
  });
});

describe("canvasNodeKindForId", () => {
  const graph = {
    triggers: [{ id: "t1" }],
    agents: [{ id: "a1" }],
    humans: [{ id: "h1" }],
    fileUploads: [{ id: "f1" }],
  };

  it("names the canvas kind a linked node id belongs to", () => {
    expect(canvasNodeKindForId(graph, "t1")).toBe("trigger");
    expect(canvasNodeKindForId(graph, "a1")).toBe("agent");
    expect(canvasNodeKindForId(graph, "h1")).toBe("human");
    expect(canvasNodeKindForId(graph, "f1")).toBe("file_upload");
  });

  it("returns null for an id the canvas does not hold", () => {
    expect(canvasNodeKindForId(graph, "gone")).toBeNull();
    expect(canvasNodeKindForId({ ...graph, fileUploads: null }, "f1")).toBeNull();
  });
});

describe("liveRunToReopen", () => {
  const params = (query: string) => new URLSearchParams(query);

  it("reopens a running or waiting run when the editor is entered without a deep link", () => {
    expect(liveRunToReopen(params(""), { id: "r1", status: "running" })).toBe("r1");
    expect(liveRunToReopen(params(""), { id: "r1", status: "waiting" })).toBe("r1");
  });

  it("leaves the editor alone with no live run or an explicit deep link", () => {
    expect(liveRunToReopen(params(""), null)).toBeNull();
    expect(liveRunToReopen(params(""), { id: "r1", status: "succeeded" })).toBeNull();
    for (const query of ["mode=run&run=v1", "mode=canvas", "version=v1", "node=a1"]) {
      expect(liveRunToReopen(params(query), { id: "r1", status: "running" })).toBeNull();
    }
  });
});
