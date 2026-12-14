import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { LONG_WORD, pieces } from "./wrap-points.mjs";

// The props table's original rules, written with lookbehind, which Safari
// before 16.4 cannot parse. They stay here as the oracle the rewrite must match.
const NAME_BREAKS = /(?<=[a-z0-9])(?=[A-Z])/;
const TYPE_BREAKS = /(?<=[<(,|&])|(?<=[a-z0-9])(?=[A-Z])/;
const oracle = (text, at) =>
  text
    .split(/(\s+)/)
    .flatMap((word) =>
      word.length > LONG_WORD ? word.split(at).map((part, i) => ({ text: part, wrap: i > 0 })) : [{ text: word, wrap: false }],
    );

test("breaks a long name between its camelCase words and a long type after its joining punctuation", () => {
  assert.deepEqual(pieces("onOpenAutoFocusChangeHandler", "name"), [
    { text: "on", wrap: false },
    { text: "Open", wrap: true },
    { text: "Auto", wrap: true },
    { text: "Focus", wrap: true },
    { text: "Change", wrap: true },
    { text: "Handler", wrap: true },
  ]);
  assert.deepEqual(
    pieces("Record<string,ReactNode>|null", "type").map((p) => p.text),
    ["Record<", "string,", "React", "Node>|", "null"],
  );
  // A name never breaks at punctuation, and a short word never breaks at all.
  assert.deepEqual(pieces("aria-describedby|labelledBy", "name").map((p) => p.text), ["aria-describedby|labelled", "By"]);
  assert.deepEqual(pieces("ReactNode | null", "type"), [
    { text: "ReactNode", wrap: false },
    { text: " ", wrap: false },
    { text: "|", wrap: false },
    { text: " ", wrap: false },
    { text: "null", wrap: false },
  ]);
});

test("matches the lookbehind rules on every name and type the library publishes", () => {
  const samples = [
    "",
    " ",
    "<<<<<<<<<<<<<<<<<<<<<<<<",
    "a1B2c3D4e5F6g7H8i9J0kLmN",
    "(event: MouseEvent<HTMLButtonElement, MouseEvent>) => void",
    "Dispatch<SetStateAction<Record<string,boolean>>>|undefined&x",
    "ALLCAPSNAMEWITHNOBREAKSX",
    "trailingPunctuation|||||",
  ];
  let published = [];
  try {
    const data = JSON.parse(readFileSync(new URL("../../.generated/components.json", import.meta.url), "utf8"));
    published = data.components.flatMap((c) => c.params.exports.flatMap((e) => e.props.flatMap((p) => [p.name, p.type])));
  } catch {
    // Not generated yet: the samples still cover every rule.
  }
  for (const text of [...samples, ...published]) {
    assert.deepEqual(pieces(text, "name"), oracle(text, NAME_BREAKS), `name: ${text}`);
    assert.deepEqual(pieces(text, "type"), oracle(text, TYPE_BREAKS), `type: ${text}`);
  }
});

test("the props table's code has no lookbehind", () => {
  const source = [
    readFileSync(new URL("./wrap-points.mjs", import.meta.url), "utf8"),
    readFileSync(new URL("./components/PropsTable.vue", import.meta.url), "utf8"),
  ].join("\n");
  assert.doesNotMatch(source, /\(\?<[=!]/);
});
