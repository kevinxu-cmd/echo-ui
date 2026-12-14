import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { VersionBadge, VersionList, VersionPopover, type VersionListRow } from "./version-list";

const ROWS: VersionListRow[] = [
  {
    id: "a3",
    label: "v3",
    publishedAt: Date.UTC(2026, 10, 13, 16, 2),
    publisher: "you",
    model: "gemini/gemini-3.1-pro",
    tools: ["gmail.send", "pdf.read", "gmail.search"],
    changes: [{ kind: "model", from: "gemini/flash", to: "gemini/gemini-3.1-pro" }, { kind: "toolsAdded", tools: ["gmail.send"] }],
    usage: "12 chats",
    href: "/agent-library/a3",
  },
  {
    id: "a1",
    label: "v1",
    publishedAt: Date.UTC(2026, 10, 13, 11, 15),
    publisher: "you",
    model: "gemini/flash",
    tools: ["pdf.read"],
    changes: null,
    usage: null,
    href: "/agent-library/a1",
  },
];

function renderList(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe("VersionList", () => {
  it("lists every version as an equal row: label, model, one icon per tool provider, what changed", () => {
    renderList(<VersionList draftName="Analyst" rows={ROWS} currentId="a1" />);
    expect(screen.getByText("From draft Analyst")).toBeInTheDocument();
    expect(screen.getByText("2 published from this draft. Each one is separate and keeps working.")).toBeInTheDocument();
    expect(screen.getByText("v3")).toBeInTheDocument();
    expect(screen.getByText("gemini-3.1-pro")).toBeInTheDocument();
    // Gmail's two tools share one icon, named after both.
    expect(screen.getByRole("img", { name: "Gmail send, Gmail search" })).toBeInTheDocument();
    expect(screen.getAllByRole("img")).toHaveLength(3);
    expect(screen.getByText("Model changed, added Gmail send")).toBeInTheDocument();
    // The newest is a fact about the set; the row it was opened from is not a link.
    expect(screen.getByText("newest")).toBeInTheDocument();
    expect(screen.getByText("This one")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /v3/ })).toHaveAttribute("href", "/agent-library/a3");
    expect(screen.queryByRole("link", { name: /v1/ })).toBeNull();
  });

  it("puts the draft being edited on top and lists same-name items from other drafts apart", () => {
    renderList(
      <VersionList
        draftName="Analyst"
        rows={ROWS}
        draft={{ label: "v4", editedSince: "v3", published: false }}
        alsoCalled={[{ ...ROWS[1], id: "x9", label: null, publisher: "Dana", href: "/agent-library/x9" }]}
      />,
    );
    expect(screen.getByText("Versions of this draft")).toBeInTheDocument();
    expect(screen.getByText("Editing")).toBeInTheDocument();
    expect(screen.getByText("Edited since v3 was published")).toBeInTheDocument();
    expect(screen.getByText("Not published")).toBeInTheDocument();
    expect(screen.getByText("Also called Analyst")).toBeInTheDocument();
    const other = screen.getByRole("link", { name: /Dana/ });
    expect(within(other).getByText("a different draft")).toBeInTheDocument();
  });
});

describe("VersionBadge", () => {
  it("names itself and opens the version list", async () => {
    const onClick = vi.fn();
    renderList(<VersionPopover trigger={<VersionBadge label="v3" onClick={onClick} />} draftName="Analyst" rows={ROWS} />);
    const badge = screen.getByRole("button", { name: "Version v3, show all versions" });
    await userEvent.click(badge);
    expect(onClick).toHaveBeenCalled();
    expect(await screen.findByText("From draft Analyst")).toBeInTheDocument();
  });
});
