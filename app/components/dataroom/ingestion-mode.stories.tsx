import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  INGESTION_MODES,
  IngestionModeCard,
  RECOMMENDED_INGESTION_MODE,
  useIngestionModeCopy,
  type IngestionMode,
} from "./ingestion-mode";

function Cards({ disabled = false }: { disabled?: boolean }) {
  const copy = useIngestionModeCopy({ threshold: 0.8 });
  const [mode, setMode] = useState<IngestionMode>("hybrid");
  return (
    <div className="grid w-[880px] grid-cols-3 gap-3">
      {INGESTION_MODES.map((option) => (
        <IngestionModeCard
          key={option}
          mode={option}
          name="ingestion-mode"
          copy={copy[option]}
          selected={mode === option}
          recommended={option === RECOMMENDED_INGESTION_MODE}
          disabled={disabled}
          onSelect={setMode}
        />
      ))}
    </div>
  );
}

const meta = {
  title: "Features/Dataroom/IngestionModeCard",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** How text is read from scanned pages: scan only, scan then AI where unsure, or AI throughout. */
export const Choices: Story = { render: () => <Cards /> };

/** For someone who is not an admin. */
export const Disabled: Story = { render: () => <Cards disabled /> };
