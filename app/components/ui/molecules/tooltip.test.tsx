import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { Badge } from "../atoms/badge";
import { Button } from "../atoms/button";
import { Checkbox } from "../atoms/checkbox";
import { Switch } from "../atoms/switch";
import { Card } from "./card";
import { Menu, MenuContent, MenuItem, MenuLabel } from "./menu";
import { Popover, PopoverTrigger } from "./popover";
import { Tooltip } from "./tooltip";

// Every render gets the app's one TooltipProvider from test/setup.ts, so these
// tooltips share it exactly as the app's do.

describe("Tooltip", () => {
  it("opens on hover after the delay and describes the trigger without renaming it", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip label="Chats">
        <button type="button" aria-label="Open chats">
          <svg aria-hidden />
        </button>
      </Tooltip>,
    );
    const trigger = screen.getByRole("button");

    await user.hover(trigger);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Chats");

    expect(trigger).toHaveAccessibleName("Open chats");
    expect(trigger).toHaveAccessibleDescription("Chats");
  });

  it("opens at once on focus and closes on blur", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Tooltip label="Rename chat">
          <button type="button">Rename</button>
        </Tooltip>
        <button type="button">Next</button>
      </>,
    );

    await user.tab();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Rename chat");

    await user.tab();
    expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("closes on Escape and leaves focus on the trigger", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip label="Duplicate">
        <button type="button">Copy</button>
      </Tooltip>,
    );

    await user.tab();
    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Copy" })).toHaveFocus();
  });

  it("shares one provider, so a neighbour opens without waiting out the delay again", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Tooltip label="Bold">
          <button type="button">B</button>
        </Tooltip>
        <Tooltip label="Italic">
          <button type="button">I</button>
        </Tooltip>
      </div>,
    );

    await user.hover(screen.getByRole("button", { name: "B" }));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Bold");

    // No wait between leaving one and reaching the next: the skip-delay window
    // lives on the shared provider, not on either tooltip.
    await user.hover(screen.getByRole("button", { name: "I" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Italic");
  });

  it("still explains a disabled button, from the keyboard and the pointer", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip label="Finish the steps above first">
        <Button disabled>Publish</Button>
      </Tooltip>,
    );
    const button = screen.getByRole("button", { name: "Publish" });
    expect(button).toBeDisabled();

    await user.tab();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Finish the steps above first");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
    await user.tab();
    expect(document.body).toHaveFocus();

    await user.hover(button);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Finish the steps above first");
  });

  it("explains a Button that is disabled only because it is loading", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip label="Publishing takes a few seconds">
        <Button isLoading>Publish</Button>
      </Tooltip>,
    );
    const button = screen.getByRole("button", { name: "Publish" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription("Publishing takes a few seconds");

    await user.hover(button);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Publishing takes a few seconds");
  });

  it("keeps the keyboard user's place when the control it wraps is disabled and enabled again", async () => {
    const user = userEvent.setup();
    function Run({ running }: { running: boolean }) {
      return (
        <Tooltip label={running ? "A run is in progress" : "Runs the workflow"}>
          <Button disabled={running}>Run</Button>
        </Tooltip>
      );
    }
    const { rerender } = render(<Run running={false} />);
    await user.tab();
    expect(screen.getByRole("button", { name: "Run" })).toHaveFocus();

    rerender(<Run running />);
    // Focus moves to the wrapper that stands in for the disabled button, not to <body>.
    expect(document.body).not.toHaveFocus();
    expect(document.activeElement).toContainElement(screen.getByRole("button", { name: "Run" }));

    rerender(<Run running={false} />);
    expect(screen.getByRole("button", { name: "Run" })).toHaveFocus();
  });

  it("finds a disabled button behind another trigger's asChild", async () => {
    const user = userEvent.setup();
    render(
      <Popover>
        <Tooltip label="Save or discard your changes first">
          <PopoverTrigger asChild>
            <Button disabled>Improve</Button>
          </PopoverTrigger>
        </Tooltip>
      </Popover>,
    );

    await user.tab();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Save or discard your changes first");
    expect(screen.getByRole("button", { name: "Improve" })).toBeDisabled();
  });

  it("takes plain text as its trigger", async () => {
    const user = userEvent.setup();
    render(<Tooltip label="quarterly-report-final-v3.pdf">quarterly-report…</Tooltip>);

    await user.hover(screen.getByText("quarterly-report…"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("quarterly-report-final-v3.pdf");
  });

  it("takes a Checkbox or a Switch as its trigger with no wrapper", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Tooltip label="Selects every row on this page">
          <Checkbox checked={false} onChange={() => {}} ariaLabel="Select all" />
        </Tooltip>
        <Tooltip label="Pauses alerts until Monday">
          <Switch on={false} onChange={() => {}} ariaLabel="Mute" />
        </Tooltip>
      </>,
    );

    await user.tab();
    const checkbox = screen.getByRole("checkbox", { name: "Select all" });
    expect(checkbox).toHaveFocus();
    expect(checkbox).toHaveAccessibleDescription("Selects every row on this page");

    await user.tab();
    const toggle = screen.getByRole("switch", { name: "Mute" });
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAccessibleDescription("Pauses alerts until Monday");
  });

  it.each([
    ["checkbox", <Checkbox key="c" checked={false} onChange={() => {}} ariaLabel="Select Ada" disabled />],
    ["switch", <Switch key="s" on={false} onChange={() => {}} ariaLabel="Mute" disabled />],
  ] as const)("still explains a disabled %s from the keyboard", async (_kind, control) => {
    const user = userEvent.setup();
    render(<Tooltip label="Only admins can change this">{control}</Tooltip>);

    await user.tab();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Only admins can change this");
  });

  it("renders the trigger alone when there is nothing to say", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip label={undefined}>
        <button type="button">Send</button>
      </Tooltip>,
    );

    await user.tab();
    expect(screen.getByRole("button", { name: "Send" })).toHaveFocus();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});

describe("primitives that forward HTML props", () => {
  it("take a hover hint through Tooltip, because they no longer take a native title", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip label="3 unread since Monday">
        <Badge tabIndex={0}>3</Badge>
      </Tooltip>,
    );

    await user.tab();
    const badge = screen.getByText("3");
    expect(badge).toHaveFocus();
    expect(badge).toHaveAccessibleDescription("3 unread since Monday");
    expect(badge).not.toHaveAttribute("title");
  });
});

// Never called. `npm run typecheck` compiles it, and each `@ts-expect-error`
// fails the build the moment its line type-checks again, so a native hover
// hint cannot come back through these primitives.
export function nativeTitleIsATypeError() {
  return [
    // @ts-expect-error a hover hint is a <Tooltip>, not a native title
    <Button key="button" title="Delete">Delete</Button>,
    // @ts-expect-error a hover hint is a <Tooltip>, not a native title
    <Badge key="badge" title="3 unread">3</Badge>,
    // @ts-expect-error a hover hint is a <Tooltip>, not a native title
    <Card key="card" title="Usage this month" />,
    // @ts-expect-error a hover hint is a <Tooltip>, not a native title
    <Checkbox key="checkbox" title="Select all" checked={false} onChange={() => {}} />,
    // @ts-expect-error a hover hint is a <Tooltip>, not a native title
    <Switch key="switch" title="Mute" on={false} onChange={() => {}} />,
    <Menu key="menu">
      <MenuContent>
        {/* @ts-expect-error a hover hint is a <Tooltip>, not a native title */}
        <MenuLabel title="Workspace">Workspace</MenuLabel>
        {/* @ts-expect-error a hover hint is a <Tooltip>, not a native title */}
        <MenuItem title="Moves it to the trash">Delete</MenuItem>
      </MenuContent>
    </Menu>,
  ];
}
