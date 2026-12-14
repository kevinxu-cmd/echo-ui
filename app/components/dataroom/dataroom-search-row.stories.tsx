import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { DataroomDocumentMarkdown } from "./dataroom-preview-overlay";
import { SearchRow, type SortOrder, type TypeFilter } from "./dataroom-search-row";

function SearchRowHarness({ initialSearch }: { initialSearch: string }) {
  const [search, setSearch] = useState(initialSearch);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("recent");
  return (
    <div className="w-[760px] rounded-[12px] border border-solid border-[var(--border-subtle)]">
      <SearchRow
        search={search}
        onSearch={setSearch}
        typeFilter={typeFilter}
        onTypeFilter={setTypeFilter}
        showTypeFilter
        sortOrder={sortOrder}
        onSortOrder={setSortOrder}
      />
    </div>
  );
}

/** The search row above the dataroom grid. */
const meta = {
  title: "Features/Dataroom/SearchRow",
  component: SearchRowHarness,
  args: { initialSearch: "" },
} satisfies Meta<typeof SearchRowHarness>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

/** With a query: the clear button shows. */
export const WithQuery: Story = { args: { initialSearch: "pricing" } };

const MARKDOWN = `# Quarterly memo

Revenue grew in every region this quarter, led by the enterprise segment. Renewals held at 96% and the support backlog cleared.

## Next steps

- Close the two logistics pilots
- Ship SSO before the pilot starts

\`\`\`
plan: enterprise
seats: 250
\`\`\`

Inline \`code\` sits in the running text.`;

/** The document typography that the preview and the card thumbnails share. */
export const DocumentMarkdown: Story = {
  render: () => (
    <div className="w-[720px] rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-10 py-8">
      <DataroomDocumentMarkdown text={MARKDOWN} />
    </div>
  ),
};
