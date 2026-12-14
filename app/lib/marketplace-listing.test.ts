import { describe, expect, it } from "vitest";

import {
  HAS_NO_DESCRIPTION,
  blockingFindings,
  listingIsBlocked,
  reviewListing,
  scanForLeaks,
} from "./marketplace-listing";

describe("scanForLeaks", () => {
  it.each([
    ["Escalate to dana@acme-internal.com when the SLA breaches.", ["email"]],
    ["Mail dana@acme.io. Always mail dana@acme.io.", ["email"]],
    ["Runbook: https://docs.google.com/document/d/abc123", ["url"]],
    ["See https://en.wikipedia.org/wiki/Retail", []],
    ["See https://wiki.acme.internal/runbook", ["internal-host"]],
    ["See wiki.acme.internal/runbook", ["internal-host"]],
    ["Post to http://10.0.4.17:8080/ingest", ["private-ip"]],
    ["Post to 10.0.4.17:8080/ingest", ["private-ip"]],
    ["Call +14155551234 for escalation.", ["phone"]],
    ['api_key: "a1b2c3d4e5f6g7h8i9"', ["secret"]],
    ["Use sk_live_4eC39HqLyjWDarjtT1zdp7dc to authenticate.", ["secret"]],
    ["Use xoxb-1234567890-abcdefghijkl to authenticate.", ["secret"]],
    ["Use github_pat_11ABCDEFG0abcdefghijkl to authenticate.", ["secret"]],
    ["Use AKIAIOSFODNN7EXAMPLE to authenticate.", ["secret"]],
    ["Use AIzaSyD-1234567890abcdefghijklmnopqrstu to authenticate.", ["secret"]],
    ["Summarise the contract and list every deviation.", []],
    ["Ask the shopper for a token before-processing-the-refund.", []],
    ["Keep the launch secret until-the-press-release-goes-out.", []],
    ["Send the password reset-link-to-the-customer.", []],
    ["Run the secret shopper-programme-guidelines.", []],
  ])("%s → %j", (text, kinds) => {
    expect(scanForLeaks(text, "Prompt").map((f) => f.kind)).toEqual(kinds);
  });

  it("scans a long hyphenated run quickly", () => {
    const started = Date.now();
    scanForLeaks("SKU-1234-ABCD-".repeat(5000), "Prompt");
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("reviewListing", () => {
  it("puts a credential first and labels each finding with its source", () => {
    const findings = reviewListing([
      { source: "Description", text: "Ping ops@acme.io" },
      { source: "Prompt", text: "token: abc123def456ghi789jkl" },
    ]);
    expect(findings.map((f) => [f.kind, f.source])).toEqual([
      ["secret", "Prompt"],
      ["email", "Description"],
    ]);
  });

  it("leaves an address, a number and a public link to the author's judgement", () => {
    const findings = reviewListing([
      { source: "Prompt", text: "Mail a@b.co or call +14155551234, see https://acme.io/docs" },
    ]);
    expect(findings.length).toBeGreaterThan(0);
    expect(blockingFindings(findings)).toEqual([]);
  });
});

it.each([
  ["Use xoxb-1234567890-abcdefghijkl to post.", ["secret"]],
  ["Check https://wiki.acme.internal/runbook first", ["internal-host"]],
  ["Post to 10.0.4.17/ingest", ["private-ip"]],
  ["Mail dana@acme.io, see https://acme.io/docs", []],
])("listingIsBlocked(%s) → %j", (text, kinds) => {
  expect(listingIsBlocked([{ source: "Prompt", text }]).map((f) => f.kind)).toEqual(kinds);
});

it.each([
  ["This has no description to list it under. Give the build a description of at least 40 characters.", true],
  ["The listing workflow description cannot be published because it contains a link.", false],
  ["The listing blurb cannot be published because it contains an internal identifier.", false],
])("HAS_NO_DESCRIPTION matches %j: %s", (message, expected) => {
  expect(HAS_NO_DESCRIPTION.test(message)).toBe(expected);
});
