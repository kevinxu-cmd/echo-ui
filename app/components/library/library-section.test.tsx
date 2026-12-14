// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Building2 } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

import {
  LibrarySection,
  LIBRARY_SECTION_PREVIEW_LIMIT,
  threeRowViewAllClass,
} from "./library-section";

type Row = { id: string; name: string };

function rows(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({ id: `r${i}`, name: `Row ${i}` }));
}

function renderSection(items: Row[], onViewAll = vi.fn(), threeRows = false) {
  render(
    <LibrarySection
      id="section"
      icon={Building2}
      title="Organization"
      items={items}
      renderCard={(item) => <p key={item.id}>{item.name}</p>}
      onViewAll={onViewAll}
      threeRows={threeRows}
    />,
  );
  return onViewAll;
}

describe("LibrarySection", () => {
  it.each([
    [LIBRARY_SECTION_PREVIEW_LIMIT, false],
    [LIBRARY_SECTION_PREVIEW_LIMIT + 1, true],
  ])("with %i items caps the grid, View all offered: %s", (count, viewAll) => {
    renderSection(rows(count));
    expect(screen.getAllByText(/^Row /)).toHaveLength(LIBRARY_SECTION_PREVIEW_LIMIT);
    expect(screen.queryByRole("button", { name: "View all" }) !== null).toBe(viewAll);
  });

  it("counts the whole shelf, not the page that is loaded", () => {
    render(
      <LibrarySection
        id="section"
        icon={Building2}
        title="Community"
        items={rows(24)}
        renderCard={(item: Row) => <p key={item.id}>{item.name}</p>}
        onViewAll={vi.fn()}
        total={50}
      />,
    );
    expect(screen.getByRole("heading")).toHaveTextContent("50");
    expect(screen.getAllByText(/^Row /)).toHaveLength(LIBRARY_SECTION_PREVIEW_LIMIT);
  });
  it("opens the full section on View all", () => {
    const onViewAll = renderSection(rows(20));
    fireEvent.click(screen.getByRole("button", { name: "View all" }));
    expect(onViewAll).toHaveBeenCalledOnce();
  });

  describe("three-row preview", () => {
    it("renders enough cards for three rows at the widest grid and lets CSS hide the rest", () => {
      renderSection(rows(50), vi.fn(), true);
      // 3 rows x 12 columns, the most any width shows.
      expect(screen.getAllByText(/^Row /)).toHaveLength(36);
    });

    it("drops View all when three rows hold everything even at two columns", () => {
      renderSection(rows(6), vi.fn(), true);
      expect(screen.queryByRole("button", { name: "View all" })).toBeNull();
    });

    it("hides View all only in the widths where three rows hold every item", () => {
      // 16 items: hidden from 6 columns (18 slots) up, shown at 2-5 columns.
      const hide = threeRowViewAllClass(16)!;
      expect(hide).not.toContain("max-sm:hidden");
      expect(hide).not.toContain("@min-[1317px]:@max-[1649px]:hidden");
      expect(hide).toContain("@min-[1649px]:@max-[1981px]:hidden");
      expect(hide).toContain("@min-[3641px]:hidden");
    });

    it("keeps View all at every width once items outnumber the widest three rows", () => {
      expect(threeRowViewAllClass(37)).toBe("");
    });
  });
});
