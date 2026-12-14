import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../atoms/button";
import { SpotlightDim, useSpotlightRect } from "./spotlight";

const meta = {
  title: "Organisms/Spotlight",
  component: SpotlightDim,
  argTypes: { rect: { control: false }, radius: { control: false } },
} satisfies Meta<typeof SpotlightDim>;
export default meta;

type Story = StoryObj<typeof meta>;

function Demo() {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  // Off at first: lighting an element scrolls it into view, which would move the page a reader has just opened.
  const [on, setOn] = useState(false);
  const spotlight = useSpotlightRect(on ? target : null);
  return (
    <div className="flex min-h-[200px] items-center justify-center gap-3">
      <Button variant="outline" onClick={() => setOn((value) => !value)}>
        {on ? "Turn the spotlight off" : "Turn the spotlight on"}
      </Button>
      <div ref={setTarget} className="rounded-[12px] border border-solid border-border-default bg-[var(--bg-primary)] px-4 py-3 text-small">
        The spotlighted card
      </div>
      {spotlight ? <SpotlightDim {...spotlight} /> : null}
    </div>
  );
}

/**
 * Turn the spotlight on, and the page dims everywhere but the card, with the
 * cutout taking the card's own corners. The dim takes no clicks, so the button
 * under it still works.
 */
export const Default: Story = {
  args: { rect: new DOMRect(), radius: "0px" },
  render: () => <Demo />,
};
