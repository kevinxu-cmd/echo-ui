import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bot, Workflow } from "lucide-react";

import { cardArt } from "~/utils/card-art";
import { Text } from "../atoms/text";
import { Card } from "./card";
import { CardWatermark } from "./card-watermark";

const meta = {
  title: "Molecules/CardWatermark",
  component: CardWatermark,
  args: { glyph: Workflow, accent: "var(--accent-blue)" },
} satisfies Meta<typeof CardWatermark>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * A workflow card, as on Home: the watermark carries the kind, so the card
 * body can stay text. The glyph takes the accent of the card's banner art.
 */
export const OnAWorkflowCard: Story = {
  render: () => {
    const art = cardArt("support-escalation", "workflow", "banner");
    return (
      <Card
        className="relative flex min-h-[132px] w-[320px] max-w-full flex-col justify-end overflow-hidden"
        style={{ backgroundImage: art.backgroundImage }}
      >
        <CardWatermark glyph={Workflow} accent={art.accent} className="-bottom-4 -right-4 size-[80px]" />
        <div className="relative">
          <Text weight="medium">Support escalation</Text>
          <Text size="small" color="secondary">
            Workflow
          </Text>
        </div>
      </Card>
    );
  },
};

/**
 * A variation that shows the two props at work: another glyph, with the accent
 * of another color family. In the product, only the workflow cards on Home
 * carry a watermark.
 */
export const OnAnAgentCard: Story = {
  name: "Variation: another glyph and color",
  render: () => {
    const art = cardArt("research-assistant", "agent-chat", "banner");
    return (
      <Card
        className="relative flex min-h-[132px] w-[320px] max-w-full flex-col justify-end overflow-hidden"
        style={{ backgroundImage: art.backgroundImage }}
      >
        <CardWatermark glyph={Bot} accent={art.accent} className="-bottom-4 -right-4 size-[80px]" />
        <div className="relative">
          <Text weight="medium">Research assistant</Text>
          <Text size="small" color="secondary">
            Agent
          </Text>
        </div>
      </Card>
    );
  },
};
