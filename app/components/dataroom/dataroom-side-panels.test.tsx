import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DataroomCrawlPanel } from "./dataroom-crawl-panel";
import { DataroomRagSettings } from "./dataroom-rag-settings";
import { STORY_FOLDERS } from "./dataroom-story-fixtures";

const CONFIG = {
  settings: {
    chunking_method: "token" as const,
    target_tokens: 512,
    overlap_tokens: 64,
    embedding_provider: "openai",
    embedding_model: "text-embedding-3-small",
  },
};

const MODELS = [
  { id: "text-embedding-3-small", label: "text-embedding-3-small", provider: "openai" },
  { id: "text-embedding-3-large", label: "text-embedding-3-large", provider: "openai" },
];

describe("DataroomRagSettings", () => {
  it("names and describes each field from its visible label", () => {
    render(<DataroomRagSettings config={CONFIG} embeddingModels={MODELS} onSave={vi.fn()} />);
    const slider = screen.getByRole("slider", { name: "Target tokens" });
    expect(slider).toHaveAccessibleDescription("Maximum size of a chunk before it is split.");
    expect(screen.getByRole("combobox", { name: "Embedding model" })).toHaveTextContent("text-embedding-3-small");
  });

  it("saves the model picked from the list", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<DataroomRagSettings config={CONFIG} embeddingModels={MODELS} onSave={onSave} />);

    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await user.click(screen.getByRole("combobox", { name: "Embedding model" }));
    await user.click(await screen.findByRole("option", { name: "text-embedding-3-large" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ settings: expect.objectContaining({ embedding_model: "text-embedding-3-large" }) }),
    );
  });
});

describe("DataroomCrawlPanel", () => {
  it("crawls at the depth picked from the labelled depth group", async () => {
    const user = userEvent.setup();
    const onCrawl = vi.fn();
    render(<DataroomCrawlPanel open onClose={vi.fn()} folders={STORY_FOLDERS} onCrawl={onCrawl} />);

    await user.type(screen.getByRole("textbox", { name: "URL" }), "https://docs.northwind.example");
    const depth = screen.getByRole("group", { name: "Crawl depth" });
    expect(depth).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "3", pressed: false }));
    expect(screen.getByRole("button", { name: "3" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Start Crawl" }));

    expect(onCrawl).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://docs.northwind.example", depth: 3, folderId: STORY_FOLDERS[0].id }),
    );
  });
});
