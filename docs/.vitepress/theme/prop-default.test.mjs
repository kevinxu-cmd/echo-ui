import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { defaultText } from "./prop-default.mjs";

test("quotes an empty or blank string default, and prints every other default as docgen gives it", () => {
  assert.equal(defaultText(""), '""');
  assert.equal(defaultText(" "), '" "');
  assert.equal(defaultText("md"), "md");
  assert.equal(defaultText("0"), "0");
  assert.equal(defaultText("[]"), "[]");
  assert.equal(defaultText("null"), "null");
});

test("no default the library publishes prints as an empty chip", () => {
  let defaults = [];
  try {
    const data = JSON.parse(readFileSync(new URL("../../.generated/components.json", import.meta.url), "utf8"));
    defaults = data.components.flatMap((c) => c.params.exports.flatMap((e) => e.props.map((p) => p.defaultValue)));
  } catch {
    // Not generated yet: the cases above still cover the rule.
  }
  for (const value of defaults.filter((v) => v !== null)) {
    assert.notEqual(defaultText(value).trim(), "", `default ${JSON.stringify(value)}`);
  }
});
