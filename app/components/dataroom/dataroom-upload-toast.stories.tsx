import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { IngestEntry, IngestSnapshot } from "./dataroom-jobs";
import { IngestToastBody } from "./dataroom-upload-toast";

function entry(id: string, fileName: string, stages: IngestEntry["stages"], over: Partial<IngestEntry> = {}): IngestEntry {
  return { fileId: id, fileName, sizeBytes: 248_000, source: "upload", stages, ...over };
}

const DONE = { upload: "SUCCESS", chunking: "SUCCESS", embedding: "SUCCESS" } as const;

const SNAPSHOT: IngestSnapshot = {
  entries: [
    entry("a", "Master services agreement.pdf", DONE),
    entry("b", "Q3 board memo.md", DONE),
    entry("c", "Pricing model.xlsx", { upload: "SUCCESS", chunking: "STARTED", embedding: "PENDING" }),
    entry("d", "Scanned invoice 4471.pdf", { upload: "STARTED", chunking: "PENDING", embedding: "PENDING" }),
    entry("e", "Corrupt export.docx", { upload: "FAILURE", chunking: "PENDING", embedding: "PENDING" }, { failureMessage: "The file could not be opened." }),
  ],
};

function Toast({ initial }: { initial: boolean }) {
  const [expanded, setExpanded] = useState(initial);
  return (
    <div className="w-[380px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-elevation-3">
      <IngestToastBody snapshot={SNAPSHOT} expanded={expanded} onToggleExpanded={() => setExpanded((e) => !e)} />
    </div>
  );
}

const meta = {
  title: "Features/Dataroom/IngestToast",
  component: IngestToastBody,
  args: { snapshot: SNAPSHOT, expanded: false, onToggleExpanded: () => {} },
} satisfies Meta<typeof IngestToastBody>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The upload toast: processed so far, a failure, and the time left. */
export const Collapsed: Story = { render: () => <Toast initial={false} /> };

/** Expanded to list each file. */
export const Expanded: Story = { render: () => <Toast initial /> };
