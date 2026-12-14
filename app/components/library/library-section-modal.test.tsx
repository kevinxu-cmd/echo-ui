// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Trash2 } from "lucide-react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LibraryRowMenu } from "./library-row-menu";
import { LibrarySectionModal } from "./library-section-modal";

type Row = { id: string; name: string };

const ITEMS: Row[] = [
  { id: "a", name: "Refund Triage" },
  { id: "b", name: "Invoice Sweep" },
];

const STORAGE_KEY = "echo.test-library.view";

function renderModal(overrides: Partial<Parameters<typeof LibrarySectionModal<Row>>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <LibrarySectionModal
      open
      title="Organization"
      items={ITEMS}
      renderCard={(item) => <p key={item.id}>card {item.name}</p>}
      renderList={(items) => <p>list {items.length}</p>}
      onClose={onClose}
      viewStorageKey={STORAGE_KEY}
      {...overrides}
    />,
  );
  return onClose;
}

beforeEach(() => {
  localStorage.clear();
});

describe("LibrarySectionModal", () => {
  it("switches to the list, and remembers that for next time", () => {
    renderModal();
    fireEvent.click(screen.getByRole("radio", { name: /list/i }));
    expect(screen.getByText("list 2")).toBeInTheDocument();
    expect(screen.queryByText("card Refund Triage")).not.toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("list");
  });

  it("opens on the view the last visit left", () => {
    localStorage.setItem(STORAGE_KEY, "list");
    renderModal();
    expect(screen.getByText("list 2")).toBeInTheDocument();
  });

  it("closes on Escape and on the close button", () => {
    const onClose = renderModal();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("reveals a page at a time and asks the server once the loaded rows run out", () => {
    const onLoadMore = vi.fn();
    const many: Row[] = Array.from({ length: 30 }, (_, i) => ({
      id: `r${i}`,
      name: `Row ${i}`,
    }));
    render(
      <LibrarySectionModal
        open
        title="Community"
        items={many}
        renderCard={(item) => <p key={item.id}>card {item.name}</p>}
        renderList={(items) => <p>list {items.length}</p>}
        onClose={vi.fn()}
        viewStorageKey={STORAGE_KEY}
        onLoadMore={onLoadMore}
        serverHasMore
      />,
    );
    expect(screen.getAllByText(/^card /)).toHaveLength(24);
    expect(screen.getByText("Scroll for more")).toBeInTheDocument();
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("watches the sentinel once the portalled content has mounted", () => {
    const observed: Element[] = [];
    const Original = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class {
      observe(el: Element) {
        observed.push(el);
      }
      disconnect() {}
    } as unknown as typeof IntersectionObserver;
    try {
      renderModal({ items: Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, name: `Row ${i}` })) });
      expect(observed).toContain(screen.getByText("Scroll for more").parentElement);
    } finally {
      globalThis.IntersectionObserver = Original;
    }
  });

  it("runs a card's menu on top of it, and Escape closes the menu before the modal", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const onClose = renderModal({
      renderCard: (item) => (
        <LibraryRowMenu
          key={item.id}
          label={`${item.name} actions`}
          items={[{ icon: Trash2, label: "Delete", onClick: onDelete, danger: true }]}
        />
      ),
    });

    await user.click(screen.getByRole("button", { name: "Refund Triage actions" }));
    expect(await screen.findByRole("menuitem", { name: "Delete" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Organization" })).toBeInTheDocument();

    // Keyboard only: the trigger opens on Enter with the first item focused.
    screen.getByRole("button", { name: "Refund Triage actions" }).focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("menuitem", { name: "Delete" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(onDelete).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: "Refund Triage actions" })).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });
});
