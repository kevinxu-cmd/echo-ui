import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  MarketplaceListingDialog,
  type ListingDialogTarget,
} from "./marketplace-listing-dialog";

const CLEAN_TARGET: ListingDialogTarget = {
  id: "agent-1",
  kind: "agent",
  name: "Contract Reviewer",
  sources: [{ source: "Prompt", text: "Review the contract and list every deviation." }],
};

function setup(overrides: Partial<Parameters<typeof MarketplaceListingDialog>[0]> = {}) {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  const utils = render(
    <MarketplaceListingDialog
      open
      target={CLEAN_TARGET}
      onSubmit={onSubmit}
      onCancel={onCancel}
      {...overrides}
    />,
  );
  return { onSubmit, onCancel, ...utils };
}

describe("MarketplaceListingDialog", () => {
  it("confirms without composing anything: the server reads the build", async () => {
    const user = userEvent.setup();
    const { onSubmit } = setup();
    await user.click(screen.getByRole("button", { name: "List on Marketplace" }));
    expect(onSubmit).toHaveBeenCalled();
  });
  it("will not list until every finding has been looked at", async () => {
    const user = userEvent.setup();
    const { onSubmit } = setup({
      target: {
        ...CLEAN_TARGET,
        sources: [{ source: "Prompt", text: "Escalate to dana@acme-internal.com." }],
      },
    });
    expect(screen.getByText("dana@acme-internal.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "List on Marketplace" })).toBeDisabled();

    await user.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "List on Marketplace" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "List on Marketplace" }));
    expect(onSubmit).toHaveBeenCalled();
  });
  it("blocks outright on a credential, with no way to acknowledge it", () => {
    setup({
      target: {
        ...CLEAN_TARGET,
        sources: [{ source: "Prompt", text: "Use xoxb-1234567890-abcdefghijkl to post." }],
      },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Remove this before listing");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "List on Marketplace" })).toBeDisabled();
  });
  it("renders the refusal's own way out beside the sentence", async () => {
    setup({
      error: {
        message: "This has no description to list it under.",
        action: <a href="/agent-library/agent-1">Open the agent to add one</a>,
      },
    });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This has no description to list it under.");
    expect(screen.getByRole("link", { name: "Open the agent to add one" })).toBeInTheDocument();
  });
  it("cannot be dismissed while the listing request is in flight", async () => {
    const user = userEvent.setup();
    const { onCancel } = setup({ listing: true });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(onCancel).not.toHaveBeenCalled();
  });
  it("closes on Escape and on Close when idle", async () => {
    const user = userEvent.setup();
    const { onCancel } = setup();
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
