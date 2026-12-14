import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import { Button } from "~/components/ui/atoms/button";
import { Modal, ModalBody, ModalContent, ModalFooter, ModalTitle } from "~/components/ui/organisms/modal";

export function CrawlLimitDialog({
  onClose,
  remaining = 0,
}: {
  onClose: () => void;
  remaining?: number;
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
        {/* A centred upsell, so no ModalHeader: the title sits under the icon. */}
        <ModalBody className="flex flex-col items-center gap-4 pt-8 text-center">
          <div className="flex size-[56px] items-center justify-center rounded-full bg-[var(--accent-orange-tint)]">
            <Lucide.Zap className="size-[28px] text-[var(--accent-orange)]" strokeWidth={2} aria-hidden />
          </div>

          <div>
            <ModalTitle className="font-heading text-h7">
              {t("dataroom.weeklyCrawlLimit", "Weekly crawl limit reached")}
            </ModalTitle>
            <p className="mx-auto mt-[8px] max-w-[360px] text-paragraph text-[var(--text-secondary)]">
              {t("dataroom.crawlLimitDesc", "You've used all your crawled pages for this week. Your limit resets every Monday.")}
            </p>
            {remaining > 0 ? (
              <p className="mx-auto mt-[8px] max-w-[360px] text-small font-medium text-[var(--accent-orange)]">
                {t("dataroom.uncrawledLinks", "{{count}} discovered {{word}} left uncrawled. They'll continue when you crawl again.", { count: remaining, word: remaining === 1 ? t("dataroom.linkWas", "link was") : t("dataroom.linksWere", "links were") })}
              </p>
            ) : null}
          </div>

          <div className="w-full rounded-[12px] bg-[var(--bg-secondary)] px-[16px] py-[12px] text-left">
            <p className="text-small font-semibold text-[var(--text-primary)]">
              {t("dataroom.needMoreCrawls", "Need more crawls?")}
            </p>
            <p className="mt-[4px] text-small text-[var(--text-secondary)]">
              {t("dataroom.upgradeCrawls", "Upgrade your plan for higher crawl limits, deeper crawl depth, and priority processing.")}
            </p>
          </div>
        </ModalBody>
        <ModalFooter divider={false}>
          <Button className="w-full" onClick={onClose}>
            {t("common.gotIt", "Got it")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
