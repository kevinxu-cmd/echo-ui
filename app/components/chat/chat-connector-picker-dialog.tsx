import { useTranslation } from "react-i18next";

import { Modal, ModalContent } from "~/components/ui/organisms/modal";
import {
  ConnectorFilePicker,
  type BrowseEntry,
  type ConnectorConnection,
} from "~/components/workflow/run/connector-file-picker";

/** "Cloud storage" from the composer's + menu: attach a file from a connected drive. */
export function ChatConnectorPickerDialog({
  open,
  connections,
  onBrowse,
  onSelectFile,
  onClose,
}: {
  open: boolean;
  connections: ConnectorConnection[];
  onBrowse: (connectionId: string, path: string) => Promise<BrowseEntry[]>;
  onSelectFile: (connectionId: string, fileId: string, fileName: string, mimeType: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onOpenChange={(next) => !next && onClose()}>
      {/* The picker draws its own heading and Cancel, so the panel takes neither a header nor an X;
          it is named for what it asks instead of pointing at a title it does not render. Focus
          starts on the panel, not on the picker's Cancel link, so Tab walks into the list. */}
      <ModalContent
        hideClose
        initialFocus="content"
        aria-label={t("workflow.chooseConnection", "Choose a connection")}
        aria-labelledby={undefined}
      >
        <div className="p-4">
          <ConnectorFilePicker connections={connections} onBrowse={onBrowse} onSelectFile={onSelectFile} onClose={onClose} />
        </div>
      </ModalContent>
    </Modal>
  );
}
