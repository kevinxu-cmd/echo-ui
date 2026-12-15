import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  AddFolderShortcutsCard,
  AddResourceTile,
  ConnectorCard,
  FileCard,
  FileKindBadge,
  FileThumb,
  FolderCard,
  InlineResourceName,
} from "./dataroom-cards";
import { STORY_CONNECTORS, STORY_FILES, STORY_FOLDERS } from "./dataroom-story-fixtures";

const HANDLERS = {
  folders: STORY_FOLDERS,
  onResourceClick: () => {},
  onResourceDoubleClick: () => {},
  onResourceAction: () => {},
};
const LEGAL = STORY_FOLDERS[0]!;
const LEGAL_FILES = STORY_FILES.slice(0, 4);

const meta = {
  title: "Features/Dataroom/Cards",
  component: FileCard,
  args: { file: STORY_FILES[0]!, selected: false, ...HANDLERS },
} satisfies Meta<typeof FileCard>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The dataroom grid's cards: folders, connected sources, files, and the dashed add tiles. */
export const Grid: Story = {
  render: () => (
    <div className="grid w-[880px] grid-cols-4 gap-4">
      <FolderCard folder={LEGAL} files={LEGAL_FILES} selected={false} {...HANDLERS} />
      <FolderCard folder={STORY_FOLDERS[1]!} files={STORY_FILES.slice(4, 6)} selected {...HANDLERS} />
      <ConnectorCard connector={STORY_CONNECTORS[0]!} selected={false} {...HANDLERS} />
      <AddFolderShortcutsCard folder={LEGAL} onCreateFolder={() => {}} onResourceAction={() => {}} />
      {STORY_FILES.slice(0, 3).map((file, i) => (
        <FileCard key={file.id} file={file} selected={i === 1} active={i === 0} {...HANDLERS} />
      ))}
      <AddResourceTile folder={LEGAL} onResourceAction={() => {}} />
    </div>
  ),
};

/** A file still being read, and one that failed. */
export const Processing: Story = {
  render: () => (
    <div className="grid w-[440px] grid-cols-2 gap-4">
      <FileCard file={STORY_FILES[3]!} selected={false} processing="in_progress" {...HANDLERS} />
      <FileCard file={STORY_FILES[6]!} selected={false} processing="failed" {...HANDLERS} />
    </div>
  ),
};

/** The parts the cards share: the file kind badge, a rendered thumbnail, and a name that renames in place. */
export const Parts: Story = {
  render: () => (
    <div className="flex items-start gap-6">
      <div className="flex flex-col gap-2">
        {(["pdf", "md", "spreadsheet", "image", "json"] as const).map((kind) => (
          <FileKindBadge key={kind} kind={kind} />
        ))}
      </div>
      <FileThumb file={STORY_FILES[0]!} scale={0.5} className="h-[160px] w-[128px] shrink-0 rounded-[8px] border border-solid border-[var(--border-subtle)]" />
      <div className="w-[200px]">
        <InlineResourceName name="Q3 board memo" extension=".md" canEdit onRename={() => {}} />
      </div>
    </div>
  ),
};
