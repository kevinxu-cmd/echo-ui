import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Globe, X } from "lucide-react";
import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import { Field } from "~/components/ui/molecules/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/molecules/select";
import type { DataroomFolder } from "~/components/dataroom/dataroom-data";
import { dataroomOrgRootId } from "~/components/dataroom/dataroom-data";
import { useScrollFade } from "~/lib/use-scroll-fade";
import { isImeComposing } from "~/lib/keyboard";

const PANEL_WIDTH = 360;
const PANEL_GAP = 4;

type FolderOption = { id: string; label: string };

function buildFolderOptions(folders: DataroomFolder[]): FolderOption[] {
  const rootId = dataroomOrgRootId(folders);
  if (!rootId) return folders.map((f) => ({ id: f.id, label: f.name }));

  const childrenOf = new Map<string, DataroomFolder[]>();
  for (const f of folders) {
    const pid = f.parentId ?? "";
    const siblings = childrenOf.get(pid) ?? [];
    siblings.push(f);
    childrenOf.set(pid, siblings);
  }

  const root = folders.find((f) => f.id === rootId);
  const result: FolderOption[] = [];
  if (root) {
    result.push({ id: root.id, label: root.name });
  }
  function walk(parentId: string, depth: number) {
    const children = childrenOf.get(parentId) ?? [];
    for (const f of children) {
      if (f.systemRole === "org_root") {
        walk(f.id, depth);
        continue;
      }
      const indent = "  ".repeat(depth);
      result.push({ id: f.id, label: `${indent}${f.name}` });
      walk(f.id, depth + 1);
    }
  }
  walk(rootId, 0);
  return result;
}

export function DataroomCrawlPanel({
  open,
  onClose,
  folders,
  maxDepth = 4,
  onCrawl,
  crawling = false,
}: {
  open: boolean;
  onClose: () => void;
  folders: DataroomFolder[];
  maxDepth?: number;
  onCrawl: (fields: { url: string; depth: number; folderId: string | null; separatePages: boolean }) => void;
  crawling?: boolean;
}) {
  const { t } = useTranslation("common");
  const [url, setUrl] = useState("");
  const [depth, setDepth] = useState(1);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [separatePages, setSeparatePages] = useState(true);
  const scrollFade = useScrollFade<HTMLDivElement>();
  const depthLabelId = useId();
  const selectableFolders = buildFolderOptions(folders);
  const personalFolder = folders.find((f) => f.systemRole === "user_personal_org");
  const defaultFolderId = personalFolder?.id ?? selectableFolders[0]?.id ?? null;

  const canSubmit = url.trim().length > 0 && !crawling;

  const submit = () => {
    if (!canSubmit) return;
    onCrawl({ url: url.trim(), depth, folderId: folderId ?? defaultFolderId, separatePages });
  };

  const reset = () => {
    setUrl("");
    setDepth(1);
    setFolderId(null);
    setSeparatePages(true);
  };

  return (
    <aside
      aria-label={t("dataroom.webCrawlPanel", "Web crawl panel")}
      aria-hidden={!open}
      className="h-full shrink-0 overflow-hidden transition-[width] duration-slow ease-standard"
      style={{ width: open ? PANEL_WIDTH + PANEL_GAP : 0 }}
    >
      <div
        className="flex h-full flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--bg-tertiary)] bg-[var(--bg-primary)]"
        style={{ width: PANEL_WIDTH, marginLeft: PANEL_GAP }}
      >
        <div className="box-border flex h-[48px] shrink-0 items-center justify-between gap-2 border-b border-solid border-[var(--bg-tertiary)] px-4">
          <p className="flex items-center gap-2 text-small font-medium text-[var(--text-primary)]">
            <Globe className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
            {t("dataroom.webCrawl", "Web Crawl")}
          </p>
          <button
            type="button"
            aria-label={t("dataroom.closeWebCrawlPanel", "Close web crawl panel")}
            onClick={() => { onClose(); reset(); }}
            className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] active:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <X className="size-4" strokeWidth={2} aria-hidden />
          </button>
        </div>

        <div
          ref={scrollFade.ref}
          style={scrollFade.style}
          className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4"
        >
          <p className="text-small leading-4 text-[var(--text-muted)]">
            {t("dataroom.crawlDesc", "Crawl a website and save pages as documents in the dataroom for RAG retrieval.")}
          </p>

          <div className="flex flex-col gap-3">
            <Field label={t("dataroom.url", "URL")}>
              <Input
                value={url}
                placeholder="https://example.com/docs"
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !isImeComposing(e)) submit(); }}
              />
            </Field>

            {/* A row of buttons, not one control, so the label names the group. */}
            <div role="group" aria-labelledby={depthLabelId} className="flex flex-col gap-1.5">
              <p id={depthLabelId} className="text-small font-medium text-[var(--text-primary)]">
                {t("dataroom.crawlDepth", "Crawl depth")}
              </p>
              <div className="flex items-center gap-2">
                {Array.from({ length: maxDepth }, (_, i) => i + 1).map((level) => (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={depth === level}
                    onClick={() => setDepth(level)}
                    className={`flex h-[32px] min-w-[40px] cursor-pointer items-center justify-center rounded-[8px] border border-solid px-2.5 text-small font-medium transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                      depth === level
                        ? "border-[var(--accent-blue)] bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]"
                        : "border-[var(--bg-tertiary)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {level}
                  </button>
                ))}
                <span className="text-small text-[var(--text-muted)]">
                  {depth === 1 ? t("dataroom.thisPageOnly", "This page only") : depth === 2 ? t("dataroom.linkedPages", "+ linked pages") : depth === 3 ? t("dataroom.twoLevelsDeep", "+ 2 levels deep") : t("dataroom.threeLevelsDeep", "+ 3 levels deep")}
                </span>
              </div>
            </div>

            <Field label={t("dataroom.saveToFolder", "Save to folder")}>
              {(control) => (
                <Select value={folderId ?? defaultFolderId ?? ""} onValueChange={setFolderId}>
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableFolders.map((f) => (
                      // whitespace-pre keeps the leading spaces that indent a subfolder.
                      <SelectItem key={f.id} value={f.id} className="whitespace-pre">
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>

            {depth > 1 && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-solid border-[var(--bg-tertiary)] bg-[var(--bg-secondary)] px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={separatePages}
                  onChange={(e) => setSeparatePages(e.target.checked)}
                  className="size-4 shrink-0 accent-[var(--accent-blue)]"
                />
                <div>
                  <p className="text-small font-medium text-[var(--text-primary)]">
                    {t("dataroom.separatePages", "Separate each page as one file")}
                  </p>
                  <p className="text-small leading-4 text-[var(--text-muted)]">
                    {separatePages
                      ? t("dataroom.eachPageOwnDoc", "Each crawled page becomes its own document.")
                      : t("dataroom.allPagesMerged", "All pages merged into a single document.")}
                  </p>
                </div>
              </label>
            )}

            <Button
              variant="primary"
              size="sm"
              isLoading={crawling}
              leftIcon={<Globe className="size-4" strokeWidth={2} aria-hidden />}
              disabled={!canSubmit}
              onClick={submit}
              className="self-end"
            >
              {crawling ? t("dataroom.crawling", "Crawling…") : t("dataroom.startCrawl", "Start Crawl")}
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}
