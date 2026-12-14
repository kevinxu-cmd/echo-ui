import type { Meta, StoryObj } from "@storybook/react-vite";

import type { MessageCitation } from "~/types/message";
import { ChatAssistantMarkdown } from "./chat-citation";

const CITATIONS: MessageCitation[] = [
  {
    chunkId: "c1",
    documentId: "d1",
    sourceType: "rag",
    documentName: "MSA - Northwind 2026.pdf",
    excerpt:
      "Supplier shall indemnify and hold harmless the Customer against third-party claims arising from Supplier's breach, provided that the aggregate liability shall not exceed the fees paid in the preceding twelve months.",
    chunkContent:
      "Supplier shall indemnify and hold harmless the Customer against third-party claims arising from Supplier's breach.",
    chunkIndex: 12,
  },
  {
    chunkId: "c2",
    documentId: "d2",
    sourceType: "rag",
    documentName: "Standard terms v4.docx",
    excerpt:
      "The cap on liability is twelve months of fees, except for breaches of confidentiality and IP indemnity, which are uncapped.",
    chunkIndex: 3,
  },
  {
    sourceType: "attachment",
    attachmentId: "a1",
    filename: "redline-draft.md",
    excerpt: "Clause 9.2 was struck and replaced with the mutual indemnity wording.",
  },
];

const meta = {
  title: "Features/Chat/ChatAssistantMarkdown",
  component: ChatAssistantMarkdown,
  args: { content: "" },
  argTypes: {
    onCitationClick: { control: false },
    citations: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-[640px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChatAssistantMarkdown>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Each number in the reply links to a source. Hover a number to preview the
 * passage it cites; in a chat, clicking it opens that source.
 */
export const InlineCitations: Story = {
  name: "Inline citations",
  parameters: { docs: { story: { height: 304 } } },
  render: () => (
    <ChatAssistantMarkdown
      citations={CITATIONS}
      content="The indemnity is one-way: the supplier covers you, not the other way around [1]. Liability is capped at twelve months of fees [2], with confidentiality and IP indemnity carved out of the cap [2]. The redline you attached replaces clause 9.2 with mutual wording [3]."
    />
  ),
};

/** A group such as [1, 2] shows as separate numbers, each with its own preview. */
export const BracketListExpansion: Story = {
  name: "Grouped citations",
  parameters: { docs: { story: { height: 264 } } },
  render: () => (
    <ChatAssistantMarkdown
      citations={CITATIONS}
      content="Both contracts carry the same twelve-month cap [1, 2]."
    />
  ),
};

/**
 * When a reply has sources but cites none of them in its text, the numbers
 * appear in a Sources row under it instead.
 */
export const SourcesFooter: Story = {
  name: "Sources row",
  parameters: { docs: { story: { height: 328 } } },
  render: () => (
    <ChatAssistantMarkdown
      citations={CITATIONS}
      content="The indemnity is one-way, and liability is capped at twelve months of fees, with confidentiality carved out."
    />
  ),
};

/**
 * A reply keeps its paragraphs, headings, lists, quotes, and tables. A bold
 * line on its own reads as a section label, and a web address becomes a link.
 * Tables and code blocks scroll sideways when they are too wide, and a table
 * cell can cite a source like any other text.
 */
export const MarkdownFormatting: Story = {
  name: "Formatting",
  args: {
    citations: CITATIONS,
    content: `The indemnity is now **mutual**, and the cap stays at *twelve months* of fees.

The signed copy is at https://example.com/contracts/msa-2026.

## What changed

Three clauses moved:

- **Indemnity** - now mutual
- **Cap** - unchanged at 12 months
- **Notices** - switched to email

| Clause | Before | After | Exposure (USD) |
| --- | --- | --- | ---: |
| 9.2 Indemnity | One-way | Mutual [3] | 2,400,000 |
| 11.1 Cap | 12 months of fees | Unchanged [2] | 1,200,000 |
| 14.3 Notices | Courier | Email | 0 |

> Legal Ops still needs to sign off on clause 9.2.

**Next steps**

1. Confirm the cap with Legal Ops.
2. Send the redline to Acme Corp.

---

~~~json
{ "clause": "9.2", "capMonths": 12, "mutual": true }
~~~`,
  },
};

/** A reply without sources is plain text, with no numbers and no Sources row. */
export const NoCitations: Story = {
  name: "Without citations",
  args: { content: "I could not find that clause in the documents you shared." },
};
