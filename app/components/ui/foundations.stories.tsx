import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./atoms/button";
import { Input } from "./atoms/input";
import { Text } from "./atoms/text";

const meta = {
  title: "Foundations",
  parameters: { controls: { disable: true } },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/* ---------------------------------- Colors --------------------------------- */

function Swatch({ token }: { token: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div
        className="h-14 w-full rounded-md border border-solid border-border-default"
        style={{ background: `var(${token})` }}
      />
      <code className="text-caption text-[var(--text-secondary)]">{token}</code>
    </div>
  );
}

function SwatchGroup({ label, tokens }: { label: string; tokens: string[] }) {
  return (
    <section className="flex flex-col gap-2">
      <Text size="small" weight="medium" color="secondary">
        {label}
      </Text>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {tokens.map((token) => (
          <Swatch key={token} token={token} />
        ))}
      </div>
    </section>
  );
}

const BACKGROUND = [
  "--bg-primary",
  "--bg-secondary",
  "--bg-tertiary",
  "--bg-elevated",
  "--bg-inverse",
];
const TEXT = ["--text-primary", "--text-secondary", "--text-muted", "--text-disabled", "--text-inverse"];
const BORDER = ["--border-default", "--border-subtle", "--border-strong"];
const ACCENT = [
  "--accent-orange",
  "--accent-orange-tint",
  "--accent-blue",
  "--accent-blue-tint",
  "--accent-green",
  "--accent-green-tint",
  "--accent-yellow",
  "--accent-yellow-tint",
  "--accent-red",
  "--accent-red-tint",
  "--accent-pink",
  "--accent-pink-tint",
  "--accent-purple",
  "--accent-purple-tint",
  "--accent-dark-green",
  "--accent-dark-yellow",
  "--accent-dark-red",
  "--accent-bright-red",
];

export const Colors: Story = {
  render: () => (
    <div className="flex max-w-[880px] flex-col gap-8">
      <SwatchGroup label="Background" tokens={BACKGROUND} />
      <SwatchGroup label="Text" tokens={TEXT} />
      <SwatchGroup label="Border" tokens={BORDER} />
      <SwatchGroup label="Accent" tokens={ACCENT} />
    </div>
  ),
};

/* -------------------------------- Typography ------------------------------- */

const TYPE_SCALE = [
  { size: "h1", px: 52 },
  { size: "h2", px: 45 },
  { size: "h3", px: 40 },
  { size: "h4", px: 36 },
  { size: "h5", px: 32 },
  { size: "h6", px: 28 },
  { size: "h7", px: 18 },
  { size: "paragraph", px: 16 },
  { size: "body", px: 14 },
  { size: "small", px: 12 },
  { size: "caption", px: 10 },
] as const;

export const Typography: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      {TYPE_SCALE.map(({ size, px }) => (
        <div key={size} className="flex items-baseline gap-4">
          <code className="w-32 shrink-0 text-small text-[var(--text-muted)]">
            {size} · {px}px
          </code>
          <Text size={size}>The quick brown fox jumps</Text>
        </div>
      ))}
    </div>
  ),
};

/* -------------------------------- FocusRing -------------------------------- */

export const FocusRing: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Text color="secondary">
        The Echo focus ring is a 1px accent-blue edge plus a soft glow. The button below is
        autofocused; Tab into the input to see it there too.
      </Text>
      <div className="flex items-center gap-3">
        <Button autoFocus>Focused button</Button>
        <Button variant="outline">Unfocused</Button>
      </div>
      <Input className="w-[320px]" defaultValue="Tab here to see the focus ring" />
    </div>
  ),
};
