import { act } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { formatShortDate } from "~/utils/format";

import { ReportedTimeZoneContext, useTimeZone } from "./use-time-zone";

// 20:00 UTC on Oct 22: Oct 22 in UTC, Oct 23 in Taipei.
const LATE_UTC = Date.UTC(2026, 9, 22, 20);

function EditedOn() {
  return <span>{formatShortDate(LATE_UTC, useTimeZone())}</span>;
}

function page(reported: string | null) {
  return (
    <ReportedTimeZoneContext.Provider value={reported}>
      <EditedOn />
    </ReportedTimeZoneContext.Provider>
  );
}

function browserIn(timeZone: string) {
  const real = new Intl.DateTimeFormat().resolvedOptions();
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ ...real, timeZone });
}

/** Server-render in the runtime's own zone, then hydrate in a browser set to `browserZone`. */
async function hydrate(reported: string | null, browserZone: string) {
  const container = document.createElement("div");
  container.innerHTML = renderToString(page(reported));
  const serverText = container.textContent;
  browserIn(browserZone);
  const errors: unknown[] = [];
  await act(async () => {
    hydrateRoot(container, page(reported), { onRecoverableError: (error) => errors.push(error) });
  });
  return { serverText, clientText: container.textContent, errors };
}

describe("useTimeZone", () => {
  afterEach(() => vi.restoreAllMocks());

  it("renders on the server in the zone the browser reported", () => {
    expect(renderToString(page("Asia/Taipei"))).toContain("Oct 23");
    expect(renderToString(page(null))).toContain("Oct 22");
  });

  it("hydrates a returning viewer without a mismatch", async () => {
    const { serverText, clientText, errors } = await hydrate("Asia/Taipei", "Asia/Taipei");
    expect(errors).toEqual([]);
    expect(serverText).toBe("Oct 23");
    expect(clientText).toBe("Oct 23");
  });

  it("hydrates a first visit in UTC, then settles on the browser's zone", async () => {
    const { serverText, clientText, errors } = await hydrate(null, "Asia/Taipei");
    expect(errors).toEqual([]);
    expect(serverText).toBe("Oct 22");
    expect(clientText).toBe("Oct 23");
  });
});
