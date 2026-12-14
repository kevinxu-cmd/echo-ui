import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Boxes } from "lucide-react";
import type { Member } from "./types";
import { fullName, initials } from "./helpers";
import { Avatar } from "~/components/ui/atoms/avatar";
import { Button } from "~/components/ui/atoms/button";
import { CheckboxMark } from "~/components/ui/atoms/checkbox";
import { Input } from "~/components/ui/atoms/input";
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

export type NewTeamDialogProps = {
  open: boolean;
  onClose: () => void;
  members: Member[];
  onCreate: (input: { name: string; memberIds: string[] }) => void | Promise<void>;
  onResult: (name: string) => void;
};

export function NewTeamDialog({ open, onClose, members, onCreate, onResult }: NewTeamDialogProps) {
  const { t } = useTranslation("common");
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const nameRef = useRef<HTMLInputElement>(null);
  const membersLabelId = useId();

  useEffect(() => {
    if (open) {
      setName("");
      setSelected(new Set());
    }
  }, [open]);

  const assignable = useMemo(
    () =>
      members
        .filter((m) => m.status !== "deactivated" && m.role === "member")
        .sort((a, b) => fullName(a).localeCompare(fullName(b))),
    [members],
  );

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const canCreate = name.trim().length > 0;

  const create = () => {
    if (!canCreate) return;
    onCreate({ name: name.trim(), memberIds: [...selected] });
    onResult(name.trim());
    onClose();
  };

  return (
    <Modal open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <ModalContent className="max-w-[540px]" initialFocus={nameRef}>
        <ModalHeader icon={Boxes}>
          <ModalTitle>{t("userManagement.createTeam", "Create a team")}</ModalTitle>
          <ModalDescription>
            {t("userManagement.createTeamDesc", "Group members into a team. You can change membership any time.")}
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-[18px] pb-3">
          <Field label={t("userManagement.teamName", "Team name")}>
            <Input
              ref={nameRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("userManagement.teamNamePlaceholder")}
            />
          </Field>
          <div>
            <div className="mb-[6px] flex items-center justify-between">
              <p id={membersLabelId} className="text-small font-medium text-[var(--text-primary)]">
                {t("userManagement.addMembers", "Add members")}
              </p>
              <span className="text-small text-[var(--text-muted)]">
                {t("userManagement.nSelected", "{{count}} selected", { count: selected.size })}
              </span>
            </div>
            <div
              role="group"
              aria-labelledby={membersLabelId}
              className="max-h-[208px] overflow-auto rounded-[12px] border border-solid border-border-subtle"
            >
              {assignable.length === 0 ? (
                <p className="px-[12px] py-[14px] text-small text-[var(--text-muted)]">{t("userManagement.noMembersAvailable", "No members available to add.")}</p>
              ) : (
                assignable.map((m, i) => {
                  const checked = selected.has(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggle(m.id)}
                      className={`flex w-full cursor-pointer items-center gap-[12px] px-[12px] py-[9px] text-left transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                        i !== 0 ? "border-t border-solid border-border-subtle" : ""
                      }`}
                    >
                      <CheckboxMark checked={checked} />
                      <Avatar name={fullName(m) || m.email} initials={initials(m)} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-small font-medium text-[var(--text-primary)]">
                          {fullName(m)}
                        </span>
                        <span className="block truncate text-small leading-[16px] text-[var(--text-muted)]">{m.email}</span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Button
            variant="primary"
            leftIcon={<Boxes className="size-4" strokeWidth={2} aria-hidden />}
            disabled={!canCreate}
            onClick={create}
          >
            {t("userManagement.createTeamBtn", "Create team")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
