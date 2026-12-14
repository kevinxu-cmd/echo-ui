import { describe, expect, it } from "vitest";

import {
  legacyAuditLogsRedirect,
  logsTabFromPathname,
  logsTabHref,
  logsTabPath,
  logsTabSearchParams,
  runDetailPath,
  runSortHref,
  workflowRunsPath,
  workflowRunsQueryFromSearchParams,
} from "./audit-logs-tabs";

describe("logsTabSearchParams", () => {
  it("carries the shared filters across a switch", () => {
    const params = new URLSearchParams("q=refund&date_from=2026-08-01&date_to=2026-08-27");
    const next = logsTabSearchParams(params);
    expect(next.get("q")).toBe("refund");
    expect(next.get("date_from")).toBe("2026-08-01");
    expect(next.get("date_to")).toBe("2026-08-27");
  });

  it("drops filters the other tab cannot honour", () => {
    const params = new URLSearchParams("agent_id=abc&state=severeDrift&q=refund");
    const next = logsTabSearchParams(params);
    expect(next.get("agent_id")).toBeNull();
    expect(next.get("state")).toBeNull();
    expect(next.get("q")).toBe("refund");
  });

  it("resets paging and ignores blank values", () => {
    const next = logsTabSearchParams(new URLSearchParams("cursor=abc123&q=%20%20"));
    expect(next.get("cursor")).toBeNull();
    expect(next.get("q")).toBeNull();
  });
});

describe("workflowRunsQueryFromSearchParams", () => {
  it("defaults to newest first", () => {
    const q = workflowRunsQueryFromSearchParams(new URLSearchParams());
    expect(q.sort).toBe("created_at");
    expect(q.order).toBe("desc");
  });

  it("drops a status or sort column the backend would reject", () => {
    const q = workflowRunsQueryFromSearchParams(new URLSearchParams("status=exploded&sort=cost"));
    expect(q.status).toBeUndefined();
    expect(q.sort).toBe("created_at");
  });

  it("reads every filter", () => {
    const q = workflowRunsQueryFromSearchParams(
      new URLSearchParams("workflow_id=w1&status=failed&q=escalation&date_from=2026-08-01&date_to=2026-08-27"),
      Date.now(),
      "Asia/Taipei",
    );
    expect(q).toMatchObject({
      workflowId: "w1",
      status: "failed",
      q: "escalation",
      dateFrom: "2026-07-31T16:00:00.000Z",
      dateTo: "2026-08-27T15:59:59.999Z",
    });
  });
});

describe("logsTabFromPathname", () => {
  it("reads the sub-item from the path", () => {
    expect(logsTabFromPathname("/audit-logs")).toBe("overview");
    expect(logsTabFromPathname("/audit-logs/chats")).toBe("chats");
    expect(logsTabFromPathname("/audit-logs/chats/chat-1")).toBe("chats");
    expect(logsTabFromPathname("/audit-logs/workflows")).toBe("workflows");
    expect(logsTabFromPathname("/audit-logs/workflows/wf-1")).toBe("workflows");
  });
  it("lands on Overview for anything else", () => {
    expect(logsTabFromPathname("/audit-logs/")).toBe("overview");
    expect(logsTabFromPathname("/somewhere")).toBe("overview");
  });
});

describe("logsTabHref", () => {
  it("is a path per tab, with only the shared filters attached", () => {
    const params = new URLSearchParams("q=refund&agent_id=a&range=24h&cursor=c9");
    expect(logsTabHref(params, "workflows")).toBe("/audit-logs/workflows?q=refund&range=24h");
    expect(logsTabHref(new URLSearchParams(), "overview")).toBe("/audit-logs");
  });
  it("never writes a tab param", () => {
    expect(logsTabSearchParams(new URLSearchParams("tab=chats")).get("tab")).toBeNull();
    expect(logsTabPath("chats")).toBe("/audit-logs/chats");
  });
});

describe("detail paths", () => {
  it("nests runs under their sub-item and encodes the id", () => {
    expect(runDetailPath("r/1")).toBe("/audit-logs/workflows/run/r%2F1");
  });
  it("carries only the time zone filter onto the run page", () => {
    const search = new URLSearchParams("tz=Asia/Tokyo&status=failed&q=x");
    expect(runDetailPath("r1", search)).toBe("/audit-logs/workflows/run/r1?tz=Asia%2FTokyo");
    expect(runDetailPath("r1", new URLSearchParams("status=failed"))).toBe("/audit-logs/workflows/run/r1");
  });
  it("puts the open workflow in the path and keeps the other filters", () => {
    const search = new URLSearchParams("status=failed&workflow_id=old&cursor=c1&q=x");
    expect(workflowRunsPath("wf-1", search)).toBe("/audit-logs/workflows/wf-1?status=failed&q=x");
    expect(workflowRunsPath("wf-1")).toBe("/audit-logs/workflows/wf-1");
  });
});

describe("runSortHref", () => {
  it("keeps every filter, resets paging and writes no tab", () => {
    const href = runSortHref(new URLSearchParams("status=failed&cursor=c1"), "duration", "asc");
    expect(href).toBe("/audit-logs/workflows?status=failed&sort=duration&order=asc");
  });
  it("sorts inside an open workflow when given its path", () => {
    expect(runSortHref(new URLSearchParams(), "status", "desc", "/audit-logs/workflows/wf-1")).toBe(
      "/audit-logs/workflows/wf-1?sort=status&order=desc",
    );
  });
});

describe("legacyAuditLogsRedirect", () => {
  it("returns null for a URL that is already in the new shape", () => {
    expect(legacyAuditLogsRedirect(new URL("https://x/audit-logs/chats?q=a"))).toBeNull();
    expect(legacyAuditLogsRedirect(new URL("https://x/audit-logs"))).toBeNull();
  });
  it("moves ?tab= onto the path and drops the param", () => {
    expect(legacyAuditLogsRedirect(new URL("https://x/audit-logs?tab=chats&q=a"))).toBe("/audit-logs/chats?q=a");
    expect(legacyAuditLogsRedirect(new URL("https://x/audit-logs?tab=overview"))).toBe("/audit-logs");
  });
  it("moves workflow_id into the path", () => {
    expect(legacyAuditLogsRedirect(new URL("https://x/audit-logs?tab=workflows&workflow_id=wf-1&status=failed"))).toBe(
      "/audit-logs/workflows/wf-1?status=failed",
    );
  });
});
