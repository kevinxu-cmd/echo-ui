import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import { describeResourceSelection, type DataroomResource } from "./dataroom-data";

/**
 * The one confirm in front of every dataroom delete, single or bulk. `onConfirm`
 * may return the delete's promise: the dialog stays busy until it settles.
 */
export function DataroomDeleteConfirm({
  resources,
  onClose,
  onConfirm,
}: {
  /** What is about to be deleted; null while nothing is. */
  resources: DataroomResource[] | null;
  /** Cancelled, dismissed, or done deleting. */
  onClose: () => void;
  onConfirm: () => void | Promise<unknown>;
}) {
  const { t, i18n } = useTranslation("common");
  // The copy stays put while the dialog plays its exit after `resources` clears.
  const [shown, setShown] = useState(resources);
  if (resources && resources !== shown) setShown(resources);
  const items = resources ?? shown ?? [];

  const single = items.length === 1 ? items[0] : null;
  const what = describeResourceSelection(items, t, i18n.language);
  const title = single
    ? t("dataroom.deleteConfirm.titleOne", 'Delete "{{name}}"?', { name: single.name })
    : t("dataroom.deleteConfirm.titleMany", "Delete {{what}}?", { what });
  const description = single
    ? single.type === "folder"
      ? t("dataroom.deleteConfirm.folder", "This folder and everything in it is deleted. You can't undo this.")
      : t("dataroom.deleteConfirm.file", "This file is removed from the dataroom. You can't undo this.")
    : items.some((item) => item.type === "folder")
      ? t("dataroom.deleteConfirm.withFolders", "Folders are deleted with everything in them. You can't undo this.")
      : t("dataroom.deleteConfirm.files", "These files are removed from the dataroom. You can't undo this.");

  return (
    <ConfirmDialog
      open={resources != null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      tone="destructive"
      icon={Trash2}
      size="sm"
      title={title}
      description={description}
      // Same noun as the title: "Delete 2 files?" / "Delete 2 files".
      confirmLabel={single ? t("common.delete", "Delete") : t("dataroom.deleteSelection", "Delete {{what}}", { what })}
      onConfirm={onConfirm}
    />
  );
}
