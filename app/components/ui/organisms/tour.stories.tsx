import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../atoms/button";
import { Tour } from "./tour";

const meta = {
  title: "Organisms/Tour",
  component: Tour,
  args: { id: "chat", userId: "storybook" },
  argTypes: { actions: { control: false }, signals: { control: false } },
} satisfies Meta<typeof Tour>;
export default meta;

type Story = StoryObj<typeof meta>;

const ANCHOR_CLASS =
  "rounded-[12px] border border-solid border-border-default bg-[var(--bg-primary)] px-4 py-3 text-small";

function Demo() {
  // Started by hand: a tour scrolls its first step into view, which would move
  // the page a reader has just opened. A tour shows once per person, so each
  // run is a new one.
  const [run, setRun] = useState(0);
  return (
    <div className="flex min-h-[420px] flex-col items-center justify-center gap-4">
      <div data-tour="chat-scope" className={ANCHOR_CLASS}>
        Dataroom: all files
      </div>
      <form data-tour="chat-composer" className={ANCHOR_CLASS} onSubmit={(event) => event.preventDefault()}>
        Ask a question...
      </form>
      <div data-tour="chat-agent" className={ANCHOR_CLASS}>
        Agent: Contract reviewer
      </div>
      <Button variant="outline" onClick={() => setRun((value) => value + 1)}>
        {run === 0 ? "Start the tour" : "Replay the tour"}
      </Button>
      {run > 0 ? <Tour key={run} id="chat" userId={`storybook-${run}-${Date.now()}`} /> : null}
    </div>
  );
}

/**
 * Start the tour to step through it. This is the chat page's tour, pointed
 * at three stand-ins for the controls it explains. Its fourth step points at
 * the sidebar, which is not on this page, so the tour skips it.
 */
export const Default: Story = {
  render: () => <Demo />,
};
