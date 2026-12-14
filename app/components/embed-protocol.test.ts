import { describe, expect, it } from "vitest";

import { isParentMessage, moduleKey, parseEmbedQuery } from "../../.storybook/embed/protocol";

describe("parseEmbedQuery", () => {
  it("reads file, story, theme, and mode", () => {
    expect(parseEmbedQuery("?file=ui/atoms/button&story=Variants&theme=dark&mode=thumb")).toEqual({
      file: "ui/atoms/button",
      story: "Variants",
      theme: "dark",
      mode: "thumb",
    });
  });

  it("decodes an encoded file and defaults to a light, full frame", () => {
    expect(parseEmbedQuery("?file=ui%2Forganisms%2Fdata-table%2Fcells&story=Identity&mode=other")).toEqual({
      file: "ui/organisms/data-table/cells",
      story: "Identity",
      theme: "light",
      mode: "frame",
    });
  });

  it.each([
    ["missing file", "?story=Variants"],
    ["path traversal", "?file=../secrets&story=Variants"],
    ["absolute path", "?file=/etc/passwd&story=Variants"],
    ["missing story", "?file=ui/atoms/button"],
    ["the default export", "?file=ui/atoms/button&story=default"],
    ["a non-identifier story", "?file=ui/atoms/button&story=a-b"],
  ])("rejects %s", (_, search) => {
    expect(parseEmbedQuery(search)).toHaveProperty("error");
  });
});

describe("moduleKey", () => {
  it("maps a file id onto the glob key", () => {
    expect(moduleKey("ui/atoms/button")).toBe("../../app/components/ui/atoms/button.stories.tsx");
  });
});

describe("isParentMessage", () => {
  it("accepts a theme message", () => {
    expect(isParentMessage({ type: "echo-docs:theme", theme: "dark" })).toBe(true);
  });

  it.each([null, "echo-docs:theme", { type: "echo-docs:theme", theme: "blue" }, { type: "other" }])(
    "rejects %j",
    (data) => {
      expect(isParentMessage(data)).toBe(false);
    },
  );
});
