import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ContextMenu } from "~/components/ui/molecules/context-menu";
import type { DataroomFolder } from "~/components/dataroom/dataroom-data";
import { DataroomBackgroundMenuItems } from "./dataroom-context-menu";

describe("DataroomBackgroundMenuItems", () => {
  // Only the name is read; the rest of the folder passes straight through to the handler.
  const legal = { id: "legal", name: "Legal" } as DataroomFolder;
  const mine = { id: "mine", name: "admin@example.com" } as DataroomFolder;

  function renderItems(folder: DataroomFolder | null, uploadFolder: DataroomFolder | null) {
    const handlers = { onResourceAction: vi.fn(), onCrawl: vi.fn(), onConnect: vi.fn() };
    render(
      <ContextMenu point={{ x: 10, y: 10 }} onClose={vi.fn()} label="Add to the Dataroom">
        <DataroomBackgroundMenuItems folder={folder} uploadFolder={uploadFolder} {...handlers} />
      </ContextMenu>,
    );
    return handlers;
  }

  const names = () => screen.getAllByRole("menuitem").map((item) => item.textContent);

  it("offers the open folder's add actions, then the sources", async () => {
    const { onResourceAction } = renderItems(legal, mine);
    await screen.findByRole("menu", { name: "Add to the Dataroom" });
    expect(names()).toEqual(["New folder", "Upload files", "Upload folder", "Web Crawl", "Connect"]);
    await userEvent.click(screen.getByRole("menuitem", { name: "New folder" }));
    expect(onResourceAction).toHaveBeenCalledWith("add-folder", legal);
  });

  it("uploads into the viewer's own folder at the root", async () => {
    const { onResourceAction } = renderItems(null, mine);
    await screen.findByRole("menu");
    expect(names()).toEqual(["Upload to admin@example.com", "Web Crawl", "Connect"]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Upload to admin@example.com" }));
    expect(onResourceAction).toHaveBeenCalledWith("add-file", mine);
  });

  it("offers only the sources to a viewer with no folder of their own", async () => {
    const { onConnect } = renderItems(null, null);
    await screen.findByRole("menu");
    expect(names()).toEqual(["Web Crawl", "Connect"]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Connect" }));
    expect(onConnect).toHaveBeenCalledTimes(1);
  });
});
