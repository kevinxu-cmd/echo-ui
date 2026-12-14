import { useCallback, useEffect, useMemo, useState } from "react";
import { useFetcher } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronRight, Folder, Loader2 } from "lucide-react";

import { buildDataroomIndex } from "~/components/chat/chat-dataroom-picker-core";
import { KIND_ICON } from "~/components/dataroom/dataroom-cards";
import type { DataroomFile, DataroomFolder } from "~/components/dataroom/dataroom-data";
import {
  DataroomPickerBreadcrumb,
  DataroomPickerDivider,
  DataroomPickerEmptyLine,
} from "~/components/dataroom/dataroom-picker-parts";
import { Badge } from "~/components/ui/atoms/badge";
import { Button } from "~/components/ui/atoms/button";
import { SearchInput } from "~/components/ui/molecules/search-input";
import type { DataroomPickerData } from "~/routes/api.dataroom-picker";
import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const ROW_CLASS =
  "flex min-w-0 flex-1 items-center gap-[8px] rounded-[8px] px-[8px] py-[6px] text-left text-small text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:opacity-50";

export function DataroomFilePicker({
  disabled,
  onSelect,
  onSelectFolder,
}: {
  disabled: boolean;
  onSelect?: (file: DataroomFile) => void;
  onSelectFolder?: (folderId: string | null, folderName: string | null) => void;
}) {
  const { t } = useTranslation("common");
  const fetcher = useFetcher<DataroomPickerData>();
  const [drillPath, setDrillPath] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [requested, setRequested] = useState(false);

  const load = fetcher.load;
  const reload = useCallback(() => {
    setRequested(true);
    void load("/api/dataroom-picker");
  }, [load]);
  useEffect(reload, [reload]);

  const data = fetcher.data;
  const index = useMemo(
    () => (data ? buildDataroomIndex(data.folders, data.files, data.rootId) : null),
    [data],
  );

  if (index == null && requested && fetcher.state === "idle") {
    return (
      <div className="flex items-center gap-2 py-2 text-small text-[var(--text-muted)]">
        {t("workflow.run.dataroomLoadFailed", "Couldn't load the Data Room.")}
        <Button size="sm" variant="link" onClick={reload}>
          {t("workflow.run.retry", "Retry")}
        </Button>
      </div>
    );
  }

  if (index == null) {
    return (
      <div className="flex items-center gap-2 py-2 text-small text-[var(--text-muted)]">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {t("workflow.run.dataroomLoading", "Loading Data Room…")}
      </div>
    );
  }

  const path = drillPath.every((id) => index.folderById.has(id)) ? drillPath : [];
  const currentId = path.at(-1) ?? null;
  const trimmed = query.trim();
  const where = (hit: { path: string[]; section: string }) =>
    hit.path.length > 0 ? hit.path : [t(`dataroom.${hit.section}`)];

  const folderRow = (folder: DataroomFolder, location?: string[]) => (
    <button
      key={`folder:${folder.id}`}
      type="button"
      className={ROW_CLASS}
      onClick={() => {
        setDrillPath(index.pathIds(folder.id));
        setQuery("");
      }}
    >
      <Folder className="size-[14px] shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
      <span className="min-w-0 flex-auto truncate">{folder.name}</span>
      <Location location={location} />
      <span className="shrink-0 tabular-nums text-[var(--text-muted)]">{index.fileCount(folder.id)}</span>
      <ChevronRight className="size-[15px] shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
    </button>
  );

  const fileRow = (file: DataroomFile, location?: string[]) => {
    if (onSelectFolder) return null;
    const Icon = KIND_ICON[file.kind] ?? KIND_ICON.pdf;
    return (
      <button
        key={`file:${file.id}`}
        type="button"
        className={ROW_CLASS}
        disabled={disabled}
        onClick={() => onSelect?.(file)}
      >
        <Icon className="size-[14px] shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
        <span className="min-w-0 flex-auto truncate">{file.name}</span>
        <Location location={location} />
        {file.processing === "in_progress" ? (
          <Badge variant="info" size="sm" className="shrink-0">
            {t("dataroom.processing", "Processing")}
          </Badge>
        ) : null}
      </button>
    );
  };

  const visibleFiles = <T,>(files: T[]): T[] => (onSelectFolder ? [] : files);

  const list = (folders: DataroomFolder[], files: DataroomFile[]) => (
    <>
      {folders.map((folder) => folderRow(folder))}
      {folders.length > 0 && files.length > 0 && !onSelectFolder && <DataroomPickerDivider />}
      {files.map((file) => fileRow(file))}
    </>
  );

  const body = (() => {
    if (trimmed) {
      const hits = index.search(trimmed);
      if (hits.folders.length === 0 && visibleFiles(hits.files).length === 0) {
        return <DataroomPickerEmptyLine>{t("chat.noMatches")}</DataroomPickerEmptyLine>;
      }
      return (
        <>
          {hits.folders.map((hit) => folderRow(hit.item, where(hit)))}
          {hits.folders.length > 0 && hits.files.length > 0 && !onSelectFolder && <DataroomPickerDivider />}
          {hits.files.map((hit) => fileRow(hit.item, where(hit)))}
        </>
      );
    }
    if (currentId) {
      const level = index.level(currentId);
      if (level.folders.length === 0 && visibleFiles(level.files).length === 0) {
        return <DataroomPickerEmptyLine>{t("chat.emptyFolder")}</DataroomPickerEmptyLine>;
      }
      return list(level.folders, level.files);
    }
    const sections = index.sections.filter(
      (section) => section.folders.length > 0 || visibleFiles(section.files).length > 0,
    );
    if (sections.length === 0) {
      return <DataroomPickerEmptyLine>{t("chat.noFoldersAvailable")}</DataroomPickerEmptyLine>;
    }
    return sections.map((section, position) => (
      <div key={section.key} role="group" aria-label={t(`dataroom.${section.key}`)}>
        <p
          className={cn(
            "px-[8px] pb-[2px] text-[11px] font-semibold uppercase text-[var(--text-muted)]",
            position === 0 ? "pt-[4px]" : "pt-[10px]",
          )}
        >
          {t(`dataroom.${section.key}`)}
        </p>
        <div className="flex flex-col">{list(section.folders, section.files)}</div>
      </div>
    ));
  })();

  return (
    <div className="flex flex-col">
      <SearchInput
        size="sm"
        className="mb-[4px]"
        value={query}
        onValueChange={setQuery}
        placeholder={t("chat.searchDataroom")}
        aria-label={t("chat.searchDataroom")}
      />
      {!trimmed && path.length > 0 && (
        <DataroomPickerBreadcrumb
          path={path}
          nameOf={(id) => index.folderById.get(id)?.name ?? ""}
          onClimb={(depth) => setDrillPath(path.slice(0, depth))}
        />
      )}
      <div className="flex max-h-[280px] flex-col overflow-y-auto overscroll-contain">{body}</div>
      {onSelectFolder ? (
        <Button size="sm" variant="primary" className="mt-2" disabled={disabled} onClick={() => onSelectFolder(currentId, currentId ? (index.folderById.get(currentId)?.name ?? "") : null)}>
          {currentId
            ? t("workflow.run.saveToFolder", { name: index.folderById.get(currentId)?.name ?? "", defaultValue: "Save to {{name}}" })
            : t("workflow.run.saveToDefaultFolder", "Save to my default folder")}
        </Button>
      ) : null}
    </div>
  );
}

function Location({ location }: { location?: string[] }) {
  if (!location || location.length === 0) return null;
  return (
    <Tooltip label={location.join(" / ")}>
      <span
        className="min-w-0 max-w-[60%] truncate text-left text-[var(--text-muted)] [direction:rtl]"
      >
        <bdi>{location.join(" / ")}</bdi>
      </span>
    </Tooltip>
  );
}
