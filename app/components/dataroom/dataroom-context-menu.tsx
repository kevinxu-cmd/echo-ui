/**
 * What the dataroom grid's right-click menu (`ContextMenu`) offers on empty
 * space. Everything in it is also reachable from the add tiles and the page
 * header; a card's own right-click reuses the card kebab's rows (see
 * dataroom-resource-menu.tsx).
 */
import { FolderPlus, FolderUp, Globe, Plug, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { DataroomFolder } from "~/components/dataroom/dataroom-data";
import { MenuItem, MenuSeparator } from "~/components/ui/molecules/menu";

import type { ResourceHandlers } from "./dataroom-cards";

/**
 * What a right-click on empty grid space offers: the open folder's add actions
 * (the same ones as its add tiles), or at the root an upload into the viewer's
 * own folder, then the page header's sources.
 */
export function DataroomBackgroundMenuItems({
  folder,
  uploadFolder,
  onResourceAction,
  onCrawl,
  onConnect,
}: {
  /** The open folder, or null at the root. */
  folder: DataroomFolder | null;
  /** Where an upload from the root goes: the viewer's own folder, when they have one. */
  uploadFolder: DataroomFolder | null;
  onResourceAction: ResourceHandlers["onResourceAction"];
  onCrawl: () => void;
  onConnect: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <>
      {folder ? (
        <>
          <MenuItem icon={<FolderPlus aria-hidden />} onSelect={() => onResourceAction("add-folder", folder)}>
            {t("dataroom.newFolder", "New folder")}
          </MenuItem>
          <MenuItem icon={<Upload aria-hidden />} onSelect={() => onResourceAction("add-file", folder)}>
            {t("dataroom.uploadFiles", "Upload files")}
          </MenuItem>
          <MenuItem icon={<FolderUp aria-hidden />} onSelect={() => onResourceAction("upload-folder", folder)}>
            {t("dataroom.uploadFolder", "Upload folder")}
          </MenuItem>
          <MenuSeparator />
        </>
      ) : uploadFolder ? (
        <>
          <MenuItem icon={<Upload aria-hidden />} onSelect={() => onResourceAction("add-file", uploadFolder)}>
            {t("dataroom.uploadTo", "Upload to {{name}}", { name: uploadFolder.name })}
          </MenuItem>
          <MenuSeparator />
        </>
      ) : null}
      <MenuItem icon={<Globe aria-hidden />} onSelect={onCrawl}>
        {t("dataroom.webCrawl", "Web Crawl")}
      </MenuItem>
      <MenuItem icon={<Plug aria-hidden />} onSelect={onConnect}>
        {t("dataroom.connect", "Connect")}
      </MenuItem>
    </>
  );
}
