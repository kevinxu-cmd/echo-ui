import { describe, expect, it } from "vitest";
import {
  canApproveEmail,
  parseRecipient,
  NOTHING_TYPED,
  parseReviewPayload,
  reviewEmail,
  serializeReviewPayload,
  splitRecipient,
  withOverride,
  type EmailReview,
} from "./review-payload";

const fixture: EmailReview = {
  format: "email",
  status: "blocked",
  to: ["NWT-陳美玲 <meiling_chen@northwind-trading.example>"],
  cc: [
    "NWT-李佳穎 <jiaying_li@northwind-trading.example>",
    "海星 文件部 <docs@seastar-forwarding.example>",
    "大洋-海運 林's <ocean_ops3@bluewave-shipping.example>",
    "NWT-林小明 <ming_lin@northwind-trading.example>",
    "NWT-陳大華 <hua_chen@northwind-trading.example>",
  ],
  subject:
    "裝船通知／範例實業有限公司／NORTHWIND STAR V-012E／S/O:W210000001／結關:09/11",
  body: "Dear NWT-陳美玲\n附件為 S/O W210000001 裝船通知，結關日 09/11\n\nThanks.",
  attachments: ["d0ec8848-00bb-41ca-9c22-188d3eecd556"],
  notes: ["Consignee address could not be confirmed."],
};

describe("parseReviewPayload", () => {
  it("parses a strict email payload", () =>
    expect(parseReviewPayload(JSON.stringify(fixture))).toEqual(fixture));
  it("accepts a fenced payload", () =>
    expect(
      parseReviewPayload("```json\n" + JSON.stringify(fixture) + "\n```"),
    ).toEqual(fixture));
  it("accepts stray text around the object", () =>
    expect(
      parseReviewPayload("Here it is:\n" + JSON.stringify(fixture) + "\nDone."),
    ).toEqual(fixture));
  it("accepts an uppercase attachment UUID, since UUIDs are case-insensitive", () => {
    const upper = fixture.attachments[0].toUpperCase();
    expect(
      parseReviewPayload(JSON.stringify({ ...fixture, attachments: [upper] }))?.attachments,
    ).toEqual([upper]);
  });
  it("allows an empty to", () =>
    expect(
      parseReviewPayload(JSON.stringify({ ...fixture, to: [] }))?.to,
    ).toEqual([]));
  it.each([
    ["null", null],
    ["empty", ""],
    ["plain text", "STATUS: blocked\nTO: a <a@b.co>"],
    ["broken JSON", '{"format": "email",'],
    ["no format", JSON.stringify({ ...fixture, format: undefined })],
    ["unknown format", JSON.stringify({ ...fixture, format: "invoice" })],
    [
      "approval record",
      JSON.stringify({ decision: "approved", upstream_input: "x" }),
    ],
    ["array", "[1,2]"],
    ["number", "42"],
    ["bad status", JSON.stringify({ ...fixture, status: "sent" })],
    ["cc not a list", JSON.stringify({ ...fixture, cc: "a <a@b.co>" })],
    [
      "file name as attachment",
      JSON.stringify({ ...fixture, attachments: ["Booking_Advice.pdf"] }),
    ],
    ["notes not strings", JSON.stringify({ ...fixture, notes: [1] })],
    // A header line break shows differently from what is sent, and Gmail refuses it.
    ["a line break in the subject", JSON.stringify({ ...fixture, subject: "Notice\nBcc: x@evil.co" })],
    ["a carriage return in the subject", JSON.stringify({ ...fixture, subject: "Notice\r" })],
    ["a line break in a To entry", JSON.stringify({ ...fixture, to: ["a@b.co\r\nBcc: x@evil.co"] })],
    ["a line break in a Cc entry", JSON.stringify({ ...fixture, cc: ["Ops\n<ops@example.com>"] })],
    // Inherited names must never pick a parser.
    ["format constructor", JSON.stringify({ ...fixture, format: "constructor" })],
    ["format __proto__", JSON.stringify({ ...fixture, format: "__proto__" })],
    ["format toString", JSON.stringify({ ...fixture, format: "toString" })],
  ])("returns null for %s", (_label, input) =>
    expect(parseReviewPayload(input)).toBeNull(),
  );
});

it("serializes in the fixed key order and round-trips", () => {
  const text = serializeReviewPayload(fixture);
  expect(Object.keys(JSON.parse(text))).toEqual([
    "format",
    "status",
    "to",
    "cc",
    "subject",
    "body",
    "attachments",
    "notes",
  ]);
  expect(parseReviewPayload(text)).toEqual(fixture);
  expect(text).toContain("範例實業有限公司"); // not \u-escaped
});

it("keeps a quoted display name with a comma intact", () => {
  const p = { ...fixture, to: ['"Lin, Grace 林雅婷" <glin@harbor-minerals.example>'] };
  expect(parseReviewPayload(serializeReviewPayload(p))?.to).toEqual(p.to);
});

it.each([
  ["ready", false, true],
  ["blocked", false, false],
  ["blocked", true, true],
])("canApproveEmail(%s, overridden=%s) is %s", (status, overridden, expected) =>
  expect(
    canApproveEmail({ ...fixture, status } as EmailReview, overridden),
  ).toBe(expected),
);
it("never approves an empty to", () =>
  expect(canApproveEmail({ ...fixture, to: [] }, true)).toBe(false));
it.each([
  ["a blank To entry", { to: [""] }],
  ["a bare name in To", { to: ["Lin, Grace"] }],
  ["an invalid Cc", { cc: ["NWT-陳美玲 <meiling_chen@northwind-trading.example>", "Ops desk"] }],
])("never approves %s, even after the override", (_label, patch) =>
  expect(canApproveEmail({ ...fixture, ...patch }, true)).toBe(false),
);
it("approves the recipients a Composer writes: quoted, unquoted with a comma, and with an apostrophe", () =>
  expect(
    canApproveEmail(
      {
        ...fixture,
        to: ['"Lin, Grace 林雅婷" <glin@harbor-minerals.example>', "Lin, Grace <glin@harbor-minerals.example>"],
        cc: ["大洋-海運 林's <ocean_ops3@bluewave-shipping.example>", "docs@seastar-forwarding.example"],
      },
      true,
    ),
  ).toBe(true));
it("withOverride sets ready and keeps notes", () =>
  expect(withOverride(fixture)).toEqual({ ...fixture, status: "ready" }));

it.each([
  [
    "NWT-李佳穎 <jiaying_li@northwind-trading.example>",
    "NWT-李佳穎 <jiaying_li@northwind-trading.example>",
  ],
  ["  meiling_chen@northwind-trading.example ", "meiling_chen@northwind-trading.example"],
  [
    '"Lin, Grace" <glin@harbor-minerals.example>',
    '"Lin, Grace" <glin@harbor-minerals.example>',
  ],
  ["not an address", null],
  ["Name <broken>", null],
  ["", null],
  // An unquoted comma or semicolon would split the name into a second, broken recipient.
  ["Lin, Grace <glin@harbor-minerals.example>", '"Lin, Grace" <glin@harbor-minerals.example>'],
  ["Ops; Desk  <ops@example.com>", '"Ops; Desk" <ops@example.com>'],
  ['Jo "JJ" Lee, Ops <jo@example.com>', '"Jo \\"JJ\\" Lee, Ops" <jo@example.com>'],
  ["a,b@example.com", null],
  ["Ops\n<ops@example.com>", null],
  ["ops@example.com\r\n", null],
])("parseRecipient(%j) is %j", (input, expected) =>
  expect(parseRecipient(input)).toBe(expected),
);

it.each([
  [
    "NWT-陳美玲 <meiling_chen@northwind-trading.example>",
    { name: "NWT-陳美玲", address: "meiling_chen@northwind-trading.example" },
  ],
  [
    '"Lin, Grace 林雅婷" <glin@harbor-minerals.example>',
    { name: "Lin, Grace 林雅婷", address: "glin@harbor-minerals.example" },
  ],
  [
    '"Jo \\"JJ\\" Lee" <jo@example.com>',
    { name: 'Jo "JJ" Lee', address: "jo@example.com" },
  ],
  [" docs@seastar-forwarding.example ", { name: null, address: "docs@seastar-forwarding.example" }],
  ["<ops@example.com>", { name: null, address: "ops@example.com" }],
])("splitRecipient(%j) is %j", (input, expected) =>
  expect(splitRecipient(input)).toEqual(expected),
);

it("splitRecipient reads back the name parseRecipient quoted", () =>
  expect(
    splitRecipient(parseRecipient('Jo "JJ" Lee, Ops <jo@example.com>') ?? ""),
  ).toEqual({ name: 'Jo "JJ" Lee, Ops', address: "jo@example.com" }));

describe("reviewEmail", () => {
  const ready: EmailReview = { ...fixture, status: "ready", notes: [] };
  const readyInput = JSON.stringify(ready);
  const untouched = { email: null, typed: NOTHING_TYPED, overridden: false };

  it("an untouched ready email approves as it came", () =>
    expect(reviewEmail(ready, untouched, readyInput)).toEqual({
      email: ready,
      edited: false,
      unfinished: false,
      invalidRecipient: false,
      approvable: true,
      editedInput: undefined,
    }));

  it.each([
    ["compact", readyInput],
    ["pretty", serializeReviewPayload(ready)],
    ["Python-style spacing", readyInput.replace(/":/g, '": ').replace(/,"/g, ', "')],
    ["another key order", JSON.stringify(Object.fromEntries(Object.entries(ready).reverse()))],
    ["quoting keys in its text", JSON.stringify({ ...ready, subject: 'Re: "to": me', body: '{"cc": [], "to":\\' })],
  ])("a strict %s payload with exactly the eight keys approves as it came", (_label, input) => {
    const original = parseReviewPayload(input);
    expect(original).not.toBeNull();
    expect(reviewEmail(original!, untouched, input).editedInput).toBeUndefined();
  });

  // The Sender reads the raw text, so anything the review cleaned up is sent as shown instead.
  it.each([
    ["fenced", "```json\n" + readyInput + "\n```"],
    ["wrapped in prose", "Here it is:\n" + readyInput],
    ["carrying an extra bcc key", JSON.stringify({ ...ready, bcc: ["x@evil.co"] })],
    ["carrying a duplicate to key", '{"to":["x@evil.co"],' + readyInput.slice(1)],
    ["whose duplicate key hides an object", '{"to":{"cc":["x@evil.co"]},' + readyInput.slice(1)],
  ])("a payload %s sends what was shown, under the plain Approve label", (_label, input) => {
    expect(parseReviewPayload(input)).toEqual(ready);
    const review = reviewEmail(ready, untouched, input);
    expect(review.edited).toBe(false);
    expect(review.editedInput).toBe(serializeReviewPayload(ready));
  });

  it("a blank or address-less recipient blocks approval and says so", () => {
    for (const email of [{ ...ready, to: [""] }, { ...ready, to: ["Lin, Grace"] }, { ...ready, cc: ["Ops"] }]) {
      const review = reviewEmail(email, untouched, JSON.stringify(email));
      expect(review.invalidRecipient).toBe(true);
      expect(review.approvable).toBe(false);
    }
  });

  it("the override alone sends status ready without counting as an edit", () => {
    const review = reviewEmail(fixture, { ...untouched, overridden: true }, JSON.stringify(fixture));
    expect(review.edited).toBe(false);
    expect(review.approvable).toBe(true);
    expect(review.editedInput).toBe(serializeReviewPayload(withOverride(fixture)));
  });

  it("a recipient left in an add input counts as added", () => {
    const review = reviewEmail(
      ready,
      { ...untouched, typed: { to: "", cc: "Ops <ops@example.com>" } },
      readyInput,
    );
    expect(review.email.cc).toEqual([...ready.cc, "Ops <ops@example.com>"]);
    expect(review.edited).toBe(true);
    expect(review.editedInput).toBe(serializeReviewPayload(review.email));
  });

  it("text that is not a recipient yet blocks approval", () => {
    const review = reviewEmail(ready, { ...untouched, typed: { to: "ops@exa", cc: "" } }, readyInput);
    expect(review.unfinished).toBe(true);
    expect(review.approvable).toBe(false);
    expect(review.email.to).toEqual(ready.to);
  });

  it("edits replace the original, and an empty To never approves", () => {
    const review = reviewEmail(ready, { ...untouched, email: { ...ready, to: [] } }, readyInput);
    expect(review.email.to).toEqual([]);
    expect(review.approvable).toBe(false);
  });
});
