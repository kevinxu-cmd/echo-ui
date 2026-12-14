import { describe, it, expect } from "vitest";
import { nextSort } from "./use-user-management";

describe("nextSort (member table column sorting)", () => {
  it("flips direction when the active column is clicked again", () => {
    expect(nextSort({ key: "name", dir: "asc" }, "name")).toEqual({ key: "name", dir: "desc" });
    expect(nextSort({ key: "name", dir: "desc" }, "name")).toEqual({ key: "name", dir: "asc" });
  });

  it("selects a newly clicked column at its default direction", () => {
    expect(nextSort({ key: "name", dir: "desc" }, "role")).toEqual({ key: "role", dir: "asc" });
    // "joined" defaults to descending (most recent first).
    expect(nextSort({ key: "role", dir: "asc" }, "joined")).toEqual({ key: "joined", dir: "desc" });
  });
});
