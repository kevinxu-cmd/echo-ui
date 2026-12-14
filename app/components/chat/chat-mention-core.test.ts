import { describe, expect, it } from "vitest";

import {
  applyMention,
  applyMentionScope,
  liveMentions,
  mentionDocumentIds,
  mentionQueryAt,
  searchMentionables,
  type DraftMention,
} from "./chat-mention-core";

const ROOT = "root";

const folders = [
  { id: "finance", name: "Finance", parentId: ROOT, updatedAt: "2026-01-02" },
  { id: "q3", name: "Q3 Numbers", parentId: "finance", updatedAt: "2026-01-05" },
];

const files = [
  { id: "f1", name: "Q3 Report.pdf", folderId: "q3", folderIds: ["q3"], updatedAt: "2026-01-09" },
  { id: "f2", name: "Notes.md", folderId: "q3", folderIds: ["q3"], updatedAt: "2026-01-08" },
  { id: "f3", name: "NDA.pdf", folderId: null, folderIds: [], updatedAt: "2026-01-01" },
];

describe("mentionQueryAt", () => {
  it.each([
    ["@ at the start", "@rep", 4, { query: "rep", start: 0 }],
    ["@ after whitespace", "look at @rep", 12, { query: "rep", start: 8 }],
    ["bare @", "look at @", 9, { query: "", start: 8 }],
    ["caret before trailing text", "@rep trailing", 4, { query: "rep", start: 0 }],
    ["@ glued to a word (email)", "mail me@example", 15, null],
    ["whitespace between @ and caret", "@rep and more", 13, null],
    ["no @", "plain text", 10, null],
  ])("%s", (_name, text, caret, expected) => {
    expect(mentionQueryAt(text, caret)).toEqual(expected);
  });
});

describe("applyMention", () => {
  it.each([
    ["end of draft", "look at @rep", 12, "Q3 Report.pdf", { text: "look at @Q3 Report.pdf ", caret: 23 }],
    ["before a space", "@rep tail", 4, "Notes.md", { text: "@Notes.md tail", caret: 10 }],
    ["before a newline", "@rep\ntail", 4, "Notes.md", { text: "@Notes.md\ntail", caret: 10 }],
  ])("completes at the %s and closes the query", (_shape, text, caret, name, expected) => {
    const result = applyMention(text, caret, name);
    expect(result).toEqual(expected);
    expect(mentionQueryAt(result.text, result.caret)).toBeNull();
  });

  it("is a no-op when there is no active query", () => {
    expect(applyMention("plain", 5, "Notes.md")).toEqual({ text: "plain", caret: 5 });
  });
});

describe("liveMentions", () => {
  const report: DraftMention = { kind: "file", id: "f1", label: "Q3 Report.pdf" };
  const notes: DraftMention = { kind: "file", id: "f2", label: "Notes.md" };

  it.each([
    ["literal present, spaces included", "read @Q3 Report.pdf now", [report, notes], [report]],
    ["literal partially deleted", "read @Q3 Rep now", [report, notes], []],
    ["draft cleared", "", [report, notes], []],
    ["repeated mention", "@Q3 Report.pdf @Q3 Report.pdf", [report, report], [report]],
  ])("%s", (_name, draft, mentions, expected) => {
    expect(liveMentions(draft, mentions)).toEqual(expected);
  });
});

describe("searchMentionables", () => {
  it.each([
    ["folders before files", "q3", 8, ["q3", "f1"]],
    ["case-insensitive name match", "NOTES", 8, ["f2"]],
    ["recency for a bare @", "", 8, ["q3", "finance", "f1", "f2", "f3"]],
    ["the limit", "", 2, ["q3", "finance"]],
  ])("orders by %s", (_name, query, limit, ids) => {
    expect(searchMentionables({ query, folders, files, limit }).map((r) => r.id)).toEqual(ids);
  });

  it("annotates each item with its parent folder name", () => {
    expect(searchMentionables({ query: "report", folders, files, limit: 8 })[0]).toMatchObject({
      id: "f1",
      kind: "file",
      parentName: "Q3 Numbers",
    });
  });
});

describe("mentionDocumentIds", () => {
  it.each<[string, DraftMention[], string[]]>([
    ["file to itself", [{ kind: "file", id: "f1", label: "Q3 Report.pdf" }], ["f1"]],
    ["folder to its documents", [{ kind: "folder", id: "q3", label: "Q3 Numbers" }], ["f1", "f2"]],
    ["nothing to nothing", [], []],
  ])("resolves %s", (_name, mentions, expected) => {
    expect(mentionDocumentIds(mentions, folders, files)).toEqual(expected);
  });
});

describe("applyMentionScope", () => {
  it.each([
    ["no mentions: untouched", { enableRag: true, scope: { excludeDocumentIds: ["f3"] }, mentionIds: [] }, { enableRag: true, excludeDocumentIds: ["f3"] }],
    ["dataroom off: on and scoped to mentions", { enableRag: false, scope: {}, mentionIds: ["f1"] }, { enableRag: true, includeDocumentIds: ["f1"] }],
    ["include list: union without duplicates", { enableRag: true, scope: { includeDocumentIds: ["f1", "f2"] }, mentionIds: ["f2", "f3"] }, { enableRag: true, includeDocumentIds: ["f1", "f2", "f3"] }],
    ["whole mode: un-excludes the mention", { enableRag: true, scope: { excludeDocumentIds: ["f1", "f3"] }, mentionIds: ["f1"] }, { enableRag: true, excludeDocumentIds: ["f3"] }],
    ["last exclusion mentioned: key dropped", { enableRag: true, scope: { excludeDocumentIds: ["f1"] }, mentionIds: ["f1"] }, { enableRag: true }],
    ["whole mode without exclusions: untouched", { enableRag: true, scope: {}, mentionIds: ["f1"] }, { enableRag: true }],
  ])("%s", (_name, args, expected) => {
    expect(applyMentionScope(args)).toEqual(expected);
  });
});
