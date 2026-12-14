import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DocumentTextDialog } from "~/components/dataroom/document-text";
import type { DocumentPageList } from "~/lib/document-images";

function pages(canEdit: boolean): DocumentPageList {
  return {
    available: true,
    can_edit: canEdit,
    content_version: 3,
    pages: [
      {
        page: 1,
        width: 595,
        height: 842,
        text: "Packing list for crate A",
        passages: [],
        reread_options: [
          { mode: "hybrid", image_count: 0 },
          { mode: "llm", image_count: 2 },
        ],
        content_version: 3,
      },
      {
        page: 2,
        width: 595,
        height: 842,
        text: "Delivery note for crate B",
        passages: [],
        reread_options: [
          { mode: "hybrid", image_count: 0 },
          { mode: "llm", image_count: 0 },
        ],
        content_version: 3,
      },
    ],
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("DocumentTextDialog", () => {
  it("explains when a PDF has no page-by-page text instead of showing an empty view", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ available: false, can_edit: false, content_version: 0, pages: [] }),
        ),
    );
    render(
      <DocumentTextDialog
        documentId="doc-1"
        fileName="notes.pdf"
        onClose={() => {}}
      />,
    );

    expect(
      await screen.findByText(
        "Page-by-page text isn't available for this file",
      ),
    ).toBeInTheDocument();
  });

  it("an edit offers save and keeps the page until it is saved or discarded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json(pages(true))),
    );
    render(
      <DocumentTextDialog
        documentId="doc-1"
        fileName="notes.pdf"
        onClose={() => {}}
      />,
    );
    const text = (await screen.findByDisplayValue(
      "Packing list for crate A",
    )) as HTMLTextAreaElement;
    expect(screen.getByRole("button", { name: "Next page" })).toBeEnabled();

    fireEvent.change(text, { target: { value: "Packing list for crate C" } });
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(text.value).toBe("Packing list for crate A");
    expect(screen.getByRole("button", { name: "Next page" })).toBeEnabled();
  });

  it("opens a confirmation that says how many images AI will read and roughly what it costs", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(pages(true))));
    render(<DocumentTextDialog documentId="doc-1" fileName="notes.pdf" onClose={() => {}} />);

    fireEvent.click(await screen.findByRole("button", { name: "Improve text reading" }));
    expect(await screen.findByText("Improve page 1")).toBeInTheDocument();
    expect(screen.getByText("Re-reads 2 images · about $0.02–$0.16")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Re-read page" })).toBeEnabled();
  });

  it("keeps the AI options shut while the page has unsaved edits, and explains pages with no images", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(pages(true))));
    render(<DocumentTextDialog documentId="doc-1" fileName="notes.pdf" onClose={() => {}} />);

    fireEvent.change(await screen.findByDisplayValue("Packing list for crate A"), {
      target: { value: "Packing list for crate C" },
    });
    expect(screen.getByRole("button", { name: "Improve text reading" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.queryByRole("button", { name: "Improve text reading" })).not.toBeInTheDocument();
    expect(
      screen.getByText("No images on this page. Text comes straight from the PDF."),
    ).toBeInTheDocument();
  });

  it("lets a reader see the text without a way to change it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json(pages(false))),
    );
    render(
      <DocumentTextDialog
        documentId="doc-1"
        fileName="notes.pdf"
        onClose={() => {}}
      />,
    );

    expect(
      await screen.findByDisplayValue("Packing list for crate A"),
    ).toHaveAttribute("readonly");
    expect(
      screen.getByText("You can view this text but not edit it."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Improve text reading" }),
    ).not.toBeInTheDocument();
  });

  it("a page saved against an older version is not saved and offers a reload", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(pages(true)))
      .mockResolvedValueOnce(
        Response.json(
          {
            detail: "This document changed after you opened it. Reload it to see the latest text, then make your change again.",
            code: "content_version_conflict",
          },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(Response.json(pages(true)));
    vi.stubGlobal("fetch", fetchMock);
    render(<DocumentTextDialog documentId="doc-1" fileName="notes.pdf" onClose={() => {}} />);

    fireEvent.change(await screen.findByDisplayValue("Packing list for crate A"), {
      target: { value: "Packing list for crate C" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This document changed after you opened it.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(await screen.findByDisplayValue("Packing list for crate A")).toBeInTheDocument();
  });

  it("offers writers a re-extract when the file has no pages yet, and readers nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ available: false, can_edit: true, content_version: 0, pages: [] }),
        ),
    );
    const { unmount } = render(
      <DocumentTextDialog documentId="doc-1" fileName="report.docx" onClose={() => {}} />,
    );
    expect(await screen.findByRole("button", { name: "Read again" })).toBeEnabled();
    unmount();

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ available: false, can_edit: false, content_version: 0, pages: [] }),
        ),
    );
    render(<DocumentTextDialog documentId="doc-1" fileName="report.docx" onClose={() => {}} />);
    await screen.findByText("Page-by-page text isn't available for this file");
    expect(screen.queryByRole("button", { name: "Read again" })).not.toBeInTheDocument();
  });
});
