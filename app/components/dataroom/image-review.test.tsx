import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ImagePane,
  ImageReviewDialog,
  itemsToCheck,
  locateReviewItem,
  placeReviewItem,
} from "~/components/dataroom/image-review";
import type { DocumentImage } from "~/lib/document-images";

function image(overrides: Partial<DocumentImage> = {}): DocumentImage {
  return {
    id: "img-1",
    page: 10,
    kind: "table",
    bbox: [0, 0, 100, 100],
    text: "Order: 812-44120937",
    editable: true,
    text_source: "llm",
    ocr_confidence: 0.75,
    ocr_text: "Order 812-44128937",
    llm_model: "claude-opus-5-5",
    needs_review: true,
    review_items: [
      { kind: "uncertain", text: "44120937", note: "the 0 could be 8" },
    ],
    reviewed_at: null,
    content_version: 3,
    ...overrides,
  };
}

function renderDialog(
  props: Partial<Parameters<typeof ImageReviewDialog>[0]> = {},
) {
  const onClose = vi.fn();
  render(
    <ImageReviewDialog
      documentId="doc-1"
      queue={[image(), image({ id: "img-2", page: 14 })]}
      canEdit
      contentVersion={3}
      onUpdated={() => {}}
      onClose={onClose}
      {...props}
    />,
  );
  return { onClose, text: screen.getByRole("textbox") as HTMLTextAreaElement };
}

afterEach(() => vi.unstubAllGlobals());

describe("ImageReviewDialog", () => {
  it("lets a reader view the text without any way to change it", () => {
    const { text } = renderDialog({ canEdit: false });
    expect(text).toHaveAttribute("readonly");
    expect(
      screen.queryByRole("button", { name: "Looks correct" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("You can view this text but not edit it."),
    ).toBeInTheDocument();
  });

  it("an edit offers save and discard and blocks moving to another image until resolved", () => {
    const { text } = renderDialog();
    expect(screen.getByRole("button", { name: "Next image" })).toBeEnabled();

    fireEvent.change(text, { target: { value: "Order: 812-44180937" } });
    expect(
      screen.queryByRole("button", { name: "Looks correct" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save correction" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next image" })).toBeDisabled();

    fireEvent.change(text, { target: { value: "   " } });
    expect(
      screen.getByRole("button", { name: "Save correction" }),
    ).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(text.value).toBe("Order: 812-44120937");
    expect(screen.getByRole("button", { name: "Next image" })).toBeEnabled();
  });

  it("closing with unsaved edits asks before throwing them away", () => {
    const { text, onClose } = renderDialog();
    fireEvent.change(text, { target: { value: "edited" } });

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(
      screen.getByText("Discard your changes to this image?"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a failed save keeps the edit and says it did not save", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("", { status: 502 })),
    );
    const { text } = renderDialog();
    fireEvent.change(text, { target: { value: "Order: 812-44180937" } });

    fireEvent.click(screen.getByRole("button", { name: "Save correction" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Couldn't save. Try again.",
      ),
    );
    expect(text.value).toBe("Order: 812-44180937");
  });

  it("a save the server refuses for permissions says so instead of a generic error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("", { status: 403 })),
    );
    renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Looks correct" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "You don't have permission to edit this document.",
      ),
    );
  });
});

describe("ImageReviewDialog conflicts", () => {
  it("an edit made against an older version is refused with the server's reason", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json(
        {
          detail: "This document changed after you opened it. Reload it to see the latest text, then make your change again.",
          code: "content_version_conflict",
        },
        { status: 409 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { text } = renderDialog();
    fireEvent.change(text, { target: { value: "Order: 812-44180937" } });

    fireEvent.click(screen.getByRole("button", { name: "Save correction" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This document changed after you opened it.",
      ),
    );
    expect(text.value).toBe("Order: 812-44180937");
  });
});

describe("ImageReviewDialog versions", () => {
  function server(version: number) {
    return vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method !== "PATCH") {
        return Response.json({
          can_edit: true,
          content_version: version,
          reingest_pending: null,
          items: [image({ text: "Order: 812-44199999", content_version: version })],
        });
      }
      const body = JSON.parse(String(init.body)) as { base_version: number };
      return body.base_version === version
        ? Response.json(image({ text: "Order: 812-44180937", content_version: version + 1 }))
        : Response.json({ code: "content_version_conflict", detail: "x" }, { status: 409 });
    });
  }

  it("saves against the version the dialog was reopened with", async () => {
    vi.stubGlobal("fetch", server(5));
    const { rerender } = render(
      <ImageReviewDialog
        documentId="doc-1"
        queue={[image()]}
        canEdit
        contentVersion={3}
        onUpdated={() => {}}
        onClose={() => {}}
      />,
    );
    rerender(
      <ImageReviewDialog
        documentId="doc-1"
        queue={[image()]}
        canEdit
        contentVersion={5}
        onUpdated={() => {}}
        onClose={() => {}}
      />,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Order: 812-44180937" } });
    fireEvent.click(screen.getByRole("button", { name: "Save correction" }));

    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
  });

  it("a stale save offers a reload that brings in the latest text", async () => {
    vi.stubGlobal("fetch", server(5));
    const { text } = renderDialog();
    fireEvent.change(text, { target: { value: "Order: 812-44180937" } });
    fireEvent.click(screen.getByRole("button", { name: "Save correction" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This document changed after you opened it.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(await screen.findByDisplayValue("Order: 812-44199999")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("ImagePane", () => {
  it("says the picture did not load, instead of spinning forever, and can try again", () => {
    render(<ImagePane src="/api/document-image/img-1" alt="Page 10" markers={[]} active={null} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.error(screen.getByRole("img", { name: "Page 10" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this image");
    expect(screen.queryByRole("status", { name: "Loading image" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading image" })).toBeInTheDocument();
    fireEvent.load(screen.getByRole("img", { name: "Page 10" }));
    expect(screen.queryByRole("status", { name: "Loading image" })).not.toBeInTheDocument();
  });
});

describe("locateReviewItem", () => {
  const boxes = [
    {
      text: "North G",
      box: [0.9, 0.1, 1, 0.14] as [number, number, number, number],
      score: 0.9,
    },
    {
      text: "East Dock",
      box: [0.06, 0.78, 0.2, 0.82] as [number, number, number, number],
      score: 0.97,
    },
    {
      text: "West Yard",
      box: [0.63, 0.76, 0.75, 0.8] as [number, number, number, number],
      score: 0.99,
    },
  ];

  it("points at the OCR line an uncertain reading came from, even when part of it was unreadable", () => {
    expect(
      locateReviewItem({ kind: "uncertain", text: "North G", note: "" }, boxes)
        ?.text,
    ).toBe("North G");
    expect(
      locateReviewItem(
        { kind: "unreadable", text: "Ea[unreadable] Dock", note: "" },
        boxes,
      )?.text,
    ).toBe("East Dock");
    expect(
      locateReviewItem(
        {
          kind: "uncertain",
          text: "Route: West Yard - North Gate - Pier 9",
          note: "",
        },
        boxes,
      ),
    ).toBeNull();
    expect(
      locateReviewItem({ kind: "uncertain", text: "王小明", note: "" }, [
        ...boxes,
        { text: "簽收人：王小朋", box: [0.1, 0.9, 0.4, 0.95], score: 0.7 },
      ])?.text,
    ).toBe("簽收人：王小朋");
    expect(
      locateReviewItem({ kind: "uncertain", text: "REF-772031", note: "" }, [
        { text: "3", box: [0.1, 0.1, 0.11, 0.12], score: 0.5 },
        { text: "PEF-772031", box: [0.5, 0.5, 0.7, 0.55], score: 0.8 },
      ])?.text,
    ).toBe("PEF-772031");
  });
});

describe("itemsToCheck", () => {
  it("asks a person only about the readings that made the image need review", () => {
    const items = [
      { kind: "uncertain" as const, text: "收件單位", note: "label is blurry" },
      {
        kind: "uncertain" as const,
        text: "Order 812-44120937",
        note: "the 0 could be 8",
      },
      { kind: "unreadable" as const, text: "[unreadable]", note: "smudged" },
      {
        kind: "mismatch" as const,
        text: "REF-772031",
        note: "OCR read PEF-772031",
      },
      {
        kind: "mismatch" as const,
        text: "Order 812-44120937",
        note: "OCR read 812-44128937",
      },
      {
        kind: "unreadable" as const,
        text: "[unreadable]",
        note: "another spot",
      },
    ];

    expect(itemsToCheck(items).map((item) => item.text)).toEqual([
      "Order 812-44120937",
      "[unreadable]",
      "REF-772031",
      "[unreadable]",
    ]);
  });
});

describe("placeReviewItem", () => {
  const lines = [
    {
      text: "FAX:(000)00012345",
      box: [0.4, 0.2, 0.6, 0.22] as [number, number, number, number],
      score: 0.9,
    },
  ];

  it("uses the box the reader gave", () => {
    const handwriting: [number, number, number, number] = [0.3, 0.6, 0.4, 0.63];
    expect(
      placeReviewItem(
        { kind: "uncertain", text: "4.19", note: "", box: handwriting },
        lines,
      ),
    ).toEqual(handwriting);
  });

  it("falls back to the OCR line for an item the reader gave no box for", () => {
    expect(
      placeReviewItem({ kind: "uncertain", text: "00012345", note: "" }, lines),
    ).toEqual(lines[0]!.box);
  });

  it("ignores a box squeezed against the image edge", () => {
    expect(
      placeReviewItem(
        {
          kind: "uncertain",
          text: "88001234",
          note: "",
          box: [1, 0.2, 1, 0.22],
        },
        [],
      ),
    ).toBeNull();
  });
});
