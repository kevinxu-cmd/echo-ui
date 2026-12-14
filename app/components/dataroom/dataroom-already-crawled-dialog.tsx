import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import { Button } from "~/components/ui/atoms/button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";
import type { ExistingCrawledDoc } from "./dataroom-jobs";

export function AlreadyCrawledDialog({
  info,
  onClose,
  onNavigate,
}: {
  info: ExistingCrawledDoc;
  onClose: () => void;
  onNavigate: (folderId: string) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <ModalContent className="max-w-[480px]">
        <ModalHeader icon={Lucide.Globe}>
          <ModalTitle>{t("dataroom.alreadyCrawledTitle", "URL already crawled")}</ModalTitle>
          <ModalDescription>{t("dataroom.alreadyCrawledDesc", "You've already crawled this URL.")}</ModalDescription>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-3">
          <div className="rounded-[10px] bg-[var(--bg-secondary)] px-[14px] py-[10px]">
            <p className="truncate text-small font-medium text-[var(--text-primary)]">
              {info.url}
            </p>
          </div>

          {info.document_name && (
            <div className="flex items-start gap-[10px] rounded-[10px] border border-solid border-border-subtle px-[14px] py-[10px]">
              <Lucide.FileText
                className="mt-[2px] size-[16px] shrink-0 text-[var(--text-muted)]"
                strokeWidth={2}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="text-small font-medium text-[var(--text-primary)]">
                  {info.document_name}
                </p>
                {info.folder_name && (
                  <p className="mt-[2px] text-caption text-[var(--text-muted)]">
                    {t("dataroom.inFolder", "in {{folder}}", { folder: info.folder_name })}
                  </p>
                )}
              </div>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("common.cancel", "Cancel")}
          </Button>
          {info.folder_id && (
            <Button
              onClick={() => {
                onNavigate(info.folder_id);
                onClose();
              }}
            >
              {t("dataroom.goToFile", "Go to file")}
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
