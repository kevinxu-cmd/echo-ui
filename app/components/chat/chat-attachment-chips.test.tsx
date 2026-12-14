// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ChatAttachmentChips } from "./chat-attachment-chips";

describe("ChatAttachmentChips", () => {
  it("removes the file it was asked to remove", async () => {
    const onRemove = vi.fn();
    render(
      <ChatAttachmentChips
        files={[
          { id: "a", filename: "brief.pdf" },
          { id: "b", filename: "clauses.docx" },
        ]}
        onRemove={onRemove}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Remove clauses.docx" }));
    expect(onRemove).toHaveBeenCalledExactlyOnceWith("b");
  });
});
