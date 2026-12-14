import { useTranslation } from "react-i18next";

import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";

/** Mounted while there is something to delist; Cancel, Escape and the X all call `onCancel`. */
export function DelistConfirmDialog({
  name,
  noun,
  onConfirm,
  onCancel,
}: {
  name: string;
  noun: "agent" | "workflow";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      open
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
      // Starts on Cancel, as its old shell started on the panel: a stray Enter must not delist.
      startOnCancel
      title={t("marketplace.delist.title")}
      description={t("marketplace.delist.description", { name, noun: t(`marketplace.noun.${noun}`) })}
      confirmLabel={t("marketplace.delist.confirm")}
      onConfirm={onConfirm}
    />
  );
}
