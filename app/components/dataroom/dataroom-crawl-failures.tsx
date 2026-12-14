import { useState } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import { Button } from "~/components/ui/atoms/button";
import { Checkbox } from "~/components/ui/atoms/checkbox";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";
import type { FailedUrl } from "./dataroom-jobs";

export function CrawlFailuresDialog({
  failedUrls,
  onClose,
  onRetry,
}: {
  failedUrls: FailedUrl[];
  onClose: () => void;
  onRetry: (urls: string[]) => void;
}) {
  const { t } = useTranslation("common");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(failedUrls.map((f) => f.url)));

  const toggle = (url: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === failedUrls.length) setSelected(new Set());
    else setSelected(new Set(failedUrls.map((f) => f.url)));
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <ModalContent size="md" className="max-w-[560px]">
        {/* Warning, not destructive: nothing here deletes anything. */}
        <ModalHeader icon={Lucide.AlertTriangle} tone="warning">
          <ModalTitle>{t("dataroom.crawlFailuresTitle", "Some pages couldn't be crawled")}</ModalTitle>
          <ModalDescription>
            {t("dataroom.crawlFailuresDesc", "{{count}} {{word}} failed. Select the ones you'd like to retry.", { count: failedUrls.length, word: failedUrls.length === 1 ? t("dataroom.page", "page") : t("dataroom.pages", "pages") })}
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-0.5">
          {/* px-[8px] lines this checkbox up with the row checkboxes below. */}
          <label className="mb-[6px] flex cursor-pointer items-center gap-[8px] px-[8px] text-small text-[var(--text-secondary)]">
            <Checkbox
              ariaLabel={t("common.selectAll", "Select all")}
              checked={selected.size === failedUrls.length}
              onChange={toggleAll}
            />
            {t("common.selectAll", "Select all")}
          </label>
          {failedUrls.map((f) => (
            <label
              key={f.url}
              className="flex cursor-pointer items-center gap-[8px] rounded-[8px] px-[8px] py-[6px] transition-colors duration-base hover:bg-[var(--bg-secondary)]"
            >
              <Checkbox ariaLabel={f.url} checked={selected.has(f.url)} onChange={() => toggle(f.url)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-small font-medium text-[var(--text-primary)]">{f.url}</p>
                <p className="truncate text-caption text-[var(--text-muted)]">{f.error}</p>
              </div>
            </label>
          ))}
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("common.dismiss", "Dismiss")}
          </Button>
          <Button
            disabled={selected.size === 0}
            onClick={() => {
              onRetry(Array.from(selected));
              onClose();
            }}
          >
            {t("dataroom.retry", "Retry")} {selected.size > 0 ? `(${selected.size})` : ""}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
