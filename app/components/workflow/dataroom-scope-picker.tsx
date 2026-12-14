import { useCallback, useEffect, useState } from "react";
import { useFetcher } from "react-router";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";

import { DataroomPicker } from "~/components/chat/chat-dataroom-picker";
import { Button } from "~/components/ui/atoms/button";
import {
  folderSelectionState,
  isFileSelected,
  setWhole,
  toggleFile,
  toggleFolder,
  type DataroomSelection,
} from "~/lib/dataroom-selection";
import type { DataroomPickerData } from "~/routes/api.dataroom-picker";

const PICKER_URL = "/api/dataroom-picker";

export function DataroomScopePicker({
  value,
  onChange,
}: {
  value: DataroomSelection;
  onChange: (next: DataroomSelection) => void;
}) {
  const { t } = useTranslation("common");
  const fetcher = useFetcher<DataroomPickerData>({ key: "dataroom-scope-picker" });
  const { load, data, state } = fetcher;
  const [requested, setRequested] = useState(false);
  const reload = useCallback(() => {
    setRequested(true);
    void load(PICKER_URL);
  }, [load]);
  const loaded = data != null;
  useEffect(() => {
    if (!loaded) reload();
  }, [loaded, reload]);

  const folders = data?.folders;
  const files = data?.files;
  const fileSelected = useCallback(
    (id: string) => isFileSelected(value, folders ?? [], files ?? [], id),
    [value, folders, files],
  );
  const folderState = useCallback(
    (id: string) => folderSelectionState(value, folders ?? [], files ?? [], id),
    [value, folders, files],
  );

  if (!data) {
    return requested && state === "idle" ? (
      <div className="flex items-center gap-2 py-2 text-[12px] text-[var(--text-muted)]">
        {t("workflow.run.dataroomLoadFailed", "Couldn't load the Data Room.")}
        <Button size="sm" variant="link" onClick={reload}>
          {t("workflow.run.retry", "Retry")}
        </Button>
      </div>
    ) : (
      <Loader2 className="size-4 animate-spin text-[var(--text-muted)]" aria-hidden />
    );
  }

  return (
    <DataroomPicker
      folders={data.folders}
      files={data.files}
      rootId={data.rootId}
      onSelectAll={() => onChange(setWhole(true))}
      onDeselectAll={() => onChange(setWhole(false))}
      isFileSelected={fileSelected}
      folderState={folderState}
      onToggleFile={(id) => onChange(toggleFile(value, id))}
      onToggleFolder={(id) => onChange(toggleFolder(value, data.folders, data.files, id))}
    />
  );
}
