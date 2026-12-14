import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import type { AttentionKind, AttentionRow } from "~/utils/audit-logs-overview";
import { OverviewAlertLine } from "./overview-alert-line";

function row(id: string): AttentionRow {
  return {
    id,
    title: `Row ${id}`,
    secondary: null,
    ageLabel: null,
    ageMs: null,
    trailing: null,
    segments: [],
    hot: false,
    drill: `/audit-logs/run/${id}`,
  };
}

function section(kind: AttentionKind, count: number) {
  return {
    kind,
    rows: Array.from({ length: count }, (_, i) => row(`${kind}-${i}`)),
    viewAllHref: `/audit-logs/${kind}`,
  };
}

function renderLine(props: React.ComponentProps<typeof OverviewAlertLine>) {
  const router = createMemoryRouter([{ path: "*", element: <OverviewAlertLine {...props} /> }], {
    initialEntries: ["/audit-logs"],
  });
  return render(<RouterProvider router={router} />);
}

describe("OverviewAlertLine", () => {
  it("writes one clause per present signal, each a link to its list", () => {
    renderLine({ sections: [section("waiting", 3), section("failing", 2)] });
    expect(screen.getByRole("link", { name: "3 runs waiting on a person" })).toHaveAttribute(
      "href",
      "/audit-logs/waiting",
    );
    expect(screen.getByRole("link", { name: "2 workflows failing in the last 24h" })).toBeInTheDocument();
  });

  it("renders nothing at all when no signal is present", () => {
    const { container } = renderLine({ sections: [] });
    expect(container).toBeEmptyDOMElement();
  });
});
