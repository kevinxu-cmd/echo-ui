import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { STORY_FILES, STORY_FOLDERS } from "~/components/dataroom/dataroom-story-fixtures";
import { DataroomPicker } from "./chat-dataroom-picker";

function Picker() {
  const [selected, setSelected] = useState<Set<string>>(() => new Set([STORY_FILES[0]?.id ?? ""]));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <DataroomPicker
      folders={STORY_FOLDERS}
      files={STORY_FILES}
      rootId="org-root"
      onSelectAll={() => setSelected(new Set(STORY_FILES.map((f) => f.id)))}
      onDeselectAll={() => setSelected(new Set())}
      isFileSelected={(id) => selected.has(id)}
      folderState={() => "none"}
      onToggleFile={toggle}
      onToggleFolder={() => {}}
    />
  );
}

const meta = {
  title: "Features/Chat/DataroomPicker",
  decorators: [
    (Story) => (
      <div className="w-[360px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-elevation-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The composer's picker for which dataroom files a chat reads: folders to drill into, files to tick. */
export const Default: Story = { render: () => <Picker /> };
