import { describe, expect, it } from "vitest";

import {
  buildDataroomIndex,
  summarizeContext,
  type PickerFile,
  type PickerFolder,
} from "./chat-dataroom-picker-core";

const folder = (
  id: string,
  parentId: string | null,
  systemRole: string | null = null,
): PickerFolder => ({ id, name: id.toUpperCase(), parentId, systemRole });

const file = (id: string, ...folderIds: string[]): PickerFile => ({ id, name: `${id}.pdf`, folderIds });

const FOLDERS = [
  folder("root", null, "org_root"),
  folder("policies", "root"),
  folder("finance", "root", "team_root"),
  folder("q3", "finance"),
  folder("deep", "q3"),
  folder("mine", "root", "user_personal_org"),
];

const FILES = [
  file("handbook", "root"),
  file("expenses", "policies"),
  file("bridge", "q3"),
  file("notes", "deep"),
  // Linked into two folders under the same team: counts once for the team.
  file("shared", "q3", "deep"),
  file("todo", "mine"),
];

const index = buildDataroomIndex(FOLDERS, FILES, "root");

describe("buildDataroomIndex", () => {
  it("groups the root level into organization, teams and personal", () => {
    expect(index.sections.map((s) => s.key)).toEqual(["organization", "teams", "personal"]);
    const [org, teams, personal] = index.sections;
    expect(org.folders.map((f) => f.id)).toEqual(["policies"]);
    expect(org.files.map((f) => f.id)).toEqual(["handbook"]);
    expect(teams.folders.map((f) => f.id)).toEqual(["finance"]);
    expect(personal.folders.map((f) => f.id)).toEqual(["mine"]);
  });

  it("never lists the org root itself as a row", () => {
    const ids = index.sections.flatMap((s) => s.folders.map((f) => f.id));
    expect(ids).not.toContain("root");
  });

  it("omits a section with nothing in it", () => {
    const noPersonal = buildDataroomIndex(
      FOLDERS.filter((f) => f.id !== "mine"),
      FILES.filter((f) => f.id !== "todo"),
      "root",
    );
    expect(noPersonal.sections.map((s) => s.key)).toEqual(["organization", "teams"]);
  });

  it("returns a folder's direct children only", () => {
    const level = index.level("q3");
    expect(level.folders.map((f) => f.id)).toEqual(["deep"]);
    expect(level.files.map((f) => f.id)).toEqual(["bridge", "shared"]);
  });

  it("counts distinct files under a folder, at any depth", () => {
    expect(index.fileCount("finance")).toBe(3);
    expect(index.fileCount("q3")).toBe(3);
    expect(index.fileCount("deep")).toBe(2);
    expect(index.fileCount("policies")).toBe(1);
  });

  it("gives the drill path from just below the root", () => {
    expect(index.pathIds("deep")).toEqual(["finance", "q3", "deep"]);
    expect(index.pathIds("finance")).toEqual(["finance"]);
  });

  it("survives a parentId cycle", () => {
    const cyclic = buildDataroomIndex(
      [folder("root", null), folder("a", "b"), folder("b", "a")],
      [file("x", "a")],
      "root",
    );
    expect(cyclic.pathIds("a")).toEqual(["b", "a"]);
    expect(cyclic.fileCount("a")).toBe(1);
  });

  it("searches folders and files with their location", () => {
    const hits = index.search("  DEEP ");
    expect(hits.folders).toEqual([{ item: FOLDERS[4], path: ["FINANCE", "Q3"], section: "teams" }]);
    const files = index.search("notes").files;
    expect(files).toEqual([{ item: FILES[3], path: ["FINANCE", "Q3", "DEEP"], section: "teams" }]);
  });

  it("never matches the org root, and gives top-level hits an empty path", () => {
    expect(index.search("root").folders).toEqual([]);
    expect(index.search("finance").folders).toEqual([{ item: FOLDERS[2], path: [], section: "teams" }]);
    expect(index.search("handbook").files[0]).toMatchObject({ path: [], section: "organization" });
  });

  it("files every hit under the section of its top-level folder", () => {
    expect(index.search("mine").folders[0].section).toBe("personal");
    expect(index.search("todo").files[0].section).toBe("personal");
    expect(index.search("policies").folders[0].section).toBe("organization");
    expect(index.search("expenses").files[0].section).toBe("organization");
  });

  it("returns nothing for a blank query", () => {
    expect(index.search("   ")).toEqual({ folders: [], files: [] });
  });
});

describe("summarizeContext", () => {
  it("reads all, some or none", () => {
    expect(summarizeContext(FILES, () => true)).toEqual({ kind: "all", total: 6 });
    expect(summarizeContext(FILES, (id) => id === "todo")).toEqual({
      kind: "some",
      selected: 1,
      total: 6,
    });
    expect(summarizeContext(FILES, () => false)).toEqual({ kind: "none" });
  });

  it("reads none for an empty dataroom", () => {
    expect(summarizeContext([], () => true)).toEqual({ kind: "none" });
  });
});
