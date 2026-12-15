import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";

import { STORY_FILES, STORY_FOLDERS } from "~/components/dataroom/dataroom-story-fixtures";
import { Button } from "~/components/ui/atoms/button";
import { ChatComposer, type ChatComposerProps } from "./chat-composer";

const AGENT = { id: "legal", name: "Contract Analyst", iconName: "Scale", color: "#0d9488" };

function Composer(over: Partial<ChatComposerProps> & { initial?: string }) {
  const { initial = "", ...rest } = over;
  const [value, setValue] = useState(initial);
  const [thinking, setThinking] = useState(false);
  const props: ChatComposerProps = {
    value,
    onChange: (next) => setValue(next),
    onSubmit: (event) => event.preventDefault(),
    textareaRef: () => {},
    placeholder: "Ask anything",
    disabled: false,
    sendDisabled: value.trim() === "",
    thinking: { enabled: thinking, onToggle: () => setThinking((on) => !on) },
    addMenu: (
      <Button variant="secondary" size="icon" aria-label="Add files">
        <Plus className="size-4" aria-hidden />
      </Button>
    ),
    agent: {
      state: { state: "selected", agent: AGENT },
      options: [AGENT],
      selectedAgentId: AGENT.id,
      onSelect: () => {},
      onBrowseAll: () => {},
      onOpenSettings: () => {},
    },
    attachments: { files: [], onRemove: () => {} },
    tab: {
      breadcrumb: { state: "whole", segments: [], suffix: { kind: "allFiles" } },
      rerankLevel: "standard",
      onRerankLevelChange: () => {},
      onConnect: () => {},
      onTurnOff: () => {},
      picker: {
        folders: STORY_FOLDERS,
        files: STORY_FILES,
        rootId: "org-root",
        onSelectAll: () => {},
        onDeselectAll: () => {},
        isFileSelected: () => false,
        folderState: () => "none",
        onToggleFile: () => {},
        onToggleFolder: () => {},
      },
    },
    mentions: { items: [], onAccept: () => {}, liveCount: 0, query: null },
    ...rest,
  };
  return <ChatComposer {...props} />;
}

const meta = {
  title: "Features/Chat/ChatComposer",
  decorators: [
    (Story) => (
      <div className="w-[720px] pt-10">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The chat composer: the dataroom tab on top, the agent and add menu, thinking, and Send. */
export const Default: Story = { render: () => <Composer /> };

/** With a draft and two files attached. */
export const WithAttachments: Story = {
  render: () => (
    <Composer
      initial="Compare the renewal terms in these two contracts."
      attachments={{
        files: [
          { id: "a", filename: "Northwind MSA 2026.pdf" },
          { id: "b", filename: "Contoso MSA 2025.pdf" },
        ],
        onRemove: () => {},
      }}
    />
  ),
};

/** While a reply streams, Send becomes Stop. */
export const Streaming: Story = { render: () => <Composer isStreaming onStop={() => {}} sendDisabled /> };
