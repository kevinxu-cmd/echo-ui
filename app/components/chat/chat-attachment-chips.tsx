/**
 * Staged and uploaded composer attachments (design §7), rendered above the
 * textarea so files sit next to the text they belong to. There is no clear-all:
 * with the chips visible and individually removable, a bulk control was solving
 * a problem the collapsed tray item had and this row does not.
 */
import { Paperclip, X } from "lucide-react";
import { useTranslation } from "react-i18next";

export type AttachmentChipFile = { id: string; filename: string };

export type ChatAttachmentChipsProps = {
  files: AttachmentChipFile[];
  onRemove: (id: string) => void;
};

export function ChatAttachmentChips({ files, onRemove }: ChatAttachmentChipsProps) {
  const { t } = useTranslation("common");
  if (files.length === 0) return null;
  return (
    <div className="flex w-full flex-wrap items-center gap-[6px] pb-[10px]">
      {files.map((file) => (
        <span
          key={file.id}
          className="inline-flex h-[26px] max-w-full items-center gap-[6px] rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] pl-[8px] pr-[4px] text-small text-[var(--text-secondary)]"
        >
          <Paperclip className="size-[13px] shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
          <span className="max-w-[180px] truncate">{file.filename}</span>
          <button
            type="button"
            onClick={() => onRemove(file.id)}
            aria-label={t("chat.attachments.remove", { name: file.filename })}
            className="flex size-[18px] shrink-0 items-center justify-center rounded-[5px] text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <X className="size-[12px]" strokeWidth={2.4} aria-hidden />
          </button>
        </span>
      ))}
    </div>
  );
}
