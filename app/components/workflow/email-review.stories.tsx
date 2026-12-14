import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunFileRef } from "~/components/workflow/run/run-file-lookup";
import type { EmailReview } from "~/lib/review-payload";

import { EmailReviewEditor, EmailReviewSheet, EmailReviewWarning } from "./email-review";

const FILE_ID = "5a08e67a-d1f1-4d67-8eba-7be4211ef7f3";
const FILE: RunFileRef = { fileId: FILE_ID, filename: "裝船通知 公版 (edited)-edited.pdf" };

const READY: EmailReview = {
  format: "email",
  status: "ready",
  to: ["NWT-陳美玲 <meiling_chen@northwind-trading.example>"],
  cc: [
    "NWT-李佳穎 <jiaying_li@northwind-trading.example>",
    "NWT-黃志明 <zhiming_huang@northwind-trading.example>",
    "NWT-吳淑芬 <shufen_wu@northwind-trading.example>",
    '"Lin, Grace 林雅婷" <glin@harbor-minerals.example>',
    "海星 文件部 <docs@seastar-forwarding.example>",
  ],
  subject: "裝船通知／範例實業有限公司／NORTHWIND STAR V-012E／S/O:W210000001／結關:09/11",
  body: "Dear NWT-陳美玲\n附件為 S/O W210000001 裝船通知，結關日 09/11\n\nThanks.",
  attachments: [FILE_ID],
  notes: [],
};

const BLOCKED: EmailReview = {
  ...READY,
  status: "blocked",
  notes: [
    "Shipper mismatch: the contact note is for 北風貿易, but the booking advice is addressed to 範例實業有限公司. Sending would deliver this booking to the wrong customer.",
    "The booking advice lists two S/O numbers; the subject uses W210000001.",
    "The cut-off date 09/11 has no year in the booking advice.",
    "No Cc contact is marked as the forwarder.",
    "The vessel name differs in case between the booking and the contact note.",
  ],
};

const resolve = () => FILE;
const preview = () => {};

/** Framed in the approval card's tint and run-panel width, so it reads as it will in place. */
function CardBody({
  payload,
  overridden: initial = false,
  resolveFile = resolve,
}: {
  payload: EmailReview;
  overridden?: boolean;
  resolveFile?: (fileId: string) => RunFileRef | null;
}) {
  const [overridden, setOverridden] = useState(initial);
  return (
    <div className="flex w-[380px] flex-col gap-2 rounded-[10px] border border-solid border-[var(--accent-yellow)]/35 bg-[var(--accent-yellow-tint)] p-3">
      <EmailReviewWarning payload={payload} overridden={overridden} onOverriddenChange={setOverridden} />
      <EmailReviewSheet payload={payload} resolveFile={resolveFile} onPreview={preview} />
    </div>
  );
}

const meta = {
  title: "Features/Workflow/EmailReview",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** To shows the main contact's address; hover a Cc chip for its address. */
export const Ready: Story = {
  render: () => <CardBody payload={READY} />,
};

export const Blocked: Story = {
  render: () => <CardBody payload={BLOCKED} />,
};

export const BlockedOverridden: Story = {
  render: () => <CardBody payload={BLOCKED} overridden />,
};

export const ReadyWithNotes: Story = {
  render: () => <CardBody payload={{ ...READY, notes: ["The cut-off date 09/11 has no year in the booking advice."] }} />,
};

export const MissingAttachment: Story = {
  render: () => <CardBody payload={READY} resolveFile={() => null} />,
};

/** Chips truncate in the narrow run panel; focus or hover one for the full name and address. */
export const LongRecipients: Story = {
  render: () => (
    <CardBody
      payload={{
        ...READY,
        to: ['"Booking Operations Desk, Kaohsiung Branch 高雄分公司訂艙作業組" <booking.operations.kaohsiung@seastar-forwarding.example>'],
        cc: ["international.freight.documentation.team@northwind-trading.example", ...READY.cc.slice(0, 2)],
      }}
    />
  ),
};

/** The "Review & edit" dialog's body: remove a chip, add `Name <address>` with Enter, edit subject and body. */
export const Editor: Story = {
  render: function Render() {
    const [value, setValue] = useState(BLOCKED);
    const [overridden, setOverridden] = useState(false);
    return (
      <div className="flex w-[720px] flex-col gap-2 rounded-[12px] border border-solid border-border-subtle bg-[var(--bg-primary)] p-5">
        <EmailReviewWarning payload={value} overridden={overridden} onOverriddenChange={setOverridden} />
        <EmailReviewEditor value={value} onChange={setValue} resolveFile={resolve} onPreview={preview} />
      </div>
    );
  },
};
