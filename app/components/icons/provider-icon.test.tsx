import { describe, expect, it } from "vitest";
import { normalizeProviderKey } from "./provider-icon";

describe("normalizeProviderKey", () => {
  it.each([
    ["github.list_issues", "github"],
    ["google_gmail.send_email", "google_gmail"],
    ["google-drive", "google_drive"],
    ["s3", "aws_s3"],
    ["brave_search", "brave"],
    ["mcp_postgres", "postgresql"],
    ["mcp_github", "github"],
    ["SharePoint", "sharepoint"],
    ["outlook", "outlook"],
    ["excel", "excel"],
    ["google-workspace", "google"],
    ["microsoft-365", "microsoft"],
    ["list-checks", "github"],
  ])("maps %s to %s", (input, key) => {
    expect(normalizeProviderKey(input)).toBe(key);
  });
});
