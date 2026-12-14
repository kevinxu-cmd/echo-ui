import { useEffect, useRef, useState } from "react";
import { Link2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFetcher } from "react-router";

import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import { Callout } from "~/components/ui/molecules/callout";
import { Field } from "~/components/ui/molecules/field";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";

/** Records where a document came from. Render it only while a document is picked. */
export function AttachUrlDialog({
  documentId,
  documentName,
  currentUrl,
  onClose,
}: {
  documentId: string;
  documentName: string;
  currentUrl: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const fetcher = useFetcher<{ ok: true } | { ok: false; error: string }>();
  const [url, setUrl] = useState(currentUrl ?? "");
  const urlRef = useRef<HTMLInputElement>(null);
  const pending = fetcher.state !== "idle";
  const error = fetcher.state === "idle" && fetcher.data && !fetcher.data.ok ? fetcher.data.error : null;

  useEffect(() => {
    if (fetcher.data?.ok) onClose();
  }, [fetcher.data, onClose]);

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <ModalContent size="sm" busy={pending} initialFocus={urlRef}>
        <ModalHeader icon={Link2}>
          <ModalTitle>{t("dataroom.attachSourceUrl", "Attach source URL")}</ModalTitle>
          <ModalDescription className="truncate">{documentName}</ModalDescription>
        </ModalHeader>
        <fetcher.Form method="post" className="contents">
          <input type="hidden" name="intent" value="attach-source-url" />
          <input type="hidden" name="documentId" value={documentId} />
          <ModalBody className="flex flex-col gap-3">
            <Field label={t("dataroom.sourceUrl", "Source URL")}>
              <Input
                ref={urlRef}
                name="url"
                type="url"
                placeholder="https://..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </Field>
            {error ? (
              <Callout variant="inline" tone="danger">
                {error}
              </Callout>
            ) : null}
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" disabled={pending} onClick={onClose}>
              {t("common.cancel", "Cancel")}
            </Button>
            <Button type="submit" isLoading={pending} disabled={!url.trim()}>
              {t("common.save", "Save")}
            </Button>
          </ModalFooter>
        </fetcher.Form>
      </ModalContent>
    </Modal>
  );
}
