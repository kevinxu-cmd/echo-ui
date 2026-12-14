/**
 * The contract between a docs page and the story it embeds.
 *
 * The page loads `/components/embed/?file=<id>&story=<Export>&theme=<theme>`
 * in an iframe; both sides only accept messages from their own origin.
 */

export type Theme = "light" | "dark";

/** `frame` sizes to the story (component pages); `thumb` scales it into a fixed card. */
export type Mode = "frame" | "thumb";

export type EmbedQuery = { file: string; story: string; theme: Theme; mode: Mode };

/** Harness to page. */
export type ChildMessage =
  | { type: "echo-docs:ready" }
  | { type: "echo-docs:height"; height: number }
  | { type: "echo-docs:error"; message: string };

/** Page to harness. */
export type ParentMessage = { type: "echo-docs:theme"; theme: Theme };

// Lowercase path segments only: no dots, so no traversal, and no leading slash.
const FILE = /^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*$/;
const STORY = /^[A-Za-z_$][\w$]*$/;

export function parseEmbedQuery(search: string): EmbedQuery | { error: string } {
  const params = new URLSearchParams(search);
  const file = params.get("file") ?? "";
  const story = params.get("story") ?? "";
  if (!FILE.test(file)) return { error: `"${file}" is not a story file.` };
  if (!STORY.test(story) || story === "default") return { error: `"${story}" is not a story name.` };
  return {
    file,
    story,
    theme: params.get("theme") === "dark" ? "dark" : "light",
    mode: params.get("mode") === "thumb" ? "thumb" : "frame",
  };
}

/** The key `import.meta.glob` in main.tsx uses for a story file id. */
export function moduleKey(file: string): string {
  return `../../app/components/${file}.stories.tsx`;
}

export function isParentMessage(data: unknown): data is ParentMessage {
  if (typeof data !== "object" || data === null) return false;
  const message = data as Partial<ParentMessage>;
  return message.type === "echo-docs:theme" && (message.theme === "light" || message.theme === "dark");
}
