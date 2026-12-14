import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Plus, Trash2, UserPlus, X } from "lucide-react";
import { ASSIGNABLE_ROLES } from "./types";
import type { InviteDraft, Role, Team, TeamRole } from "./types";
import { isPasswordValid, PW_RULES, ROLE_LABEL_KEY } from "./helpers";
import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/molecules/select";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Radix Select treats "" as no selection, so "no team" needs a value of its own. */
const NO_TEAM = "none";

const TEAM_ROLES: TeamRole[] = ["member", "admin"];

const COLUMNS = "sm:grid-cols-[1fr_1fr_120px_140px_120px_32px]";

type Row = { key: string; email: string; password: string; role: Role; teamId: string; teamRole: TeamRole };

let rowSeq = 0;
const blankRow = (): Row => {
  rowSeq += 1;
  return { key: `r-${rowSeq}`, email: "", password: "", role: "member", teamId: "", teamRole: "member" };
};

export type InviteDialogProps = {
  open: boolean;
  onClose: () => void;
  teams: Team[];
  onInvite: (drafts: InviteDraft[]) => Promise<{ added: number; error?: string }>;
  onResult: (added: number, error?: string) => void;
};

export function InviteDialog({ open, onClose, teams, onInvite, onResult }: InviteDialogProps) {
  const { t } = useTranslation("common");
  const [rows, setRows] = useState<Row[]>(() => [blankRow()]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) setRows([blankRow()]);
  }, [open]);

  const update = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => setRows((prev) => [...prev, blankRow()]);
  const removeRow = (key: string) =>
    setRows((prev) => (prev.length === 1 ? prev : prev.filter((r) => r.key !== key)));

  const validCount = rows.filter(
    (r) => EMAIL_RE.test(r.email.trim()) && isPasswordValid(r.password),
  ).length;

  const send = async () => {
    const drafts: InviteDraft[] = rows
      .filter((r) => EMAIL_RE.test(r.email.trim()) && isPasswordValid(r.password))
      .map((r) => ({
        email: r.email.trim(),
        password: r.password,
        role: r.role,
        teamId: r.role === "admin" ? null : r.teamId || null,
        teamRole: r.role === "admin" ? "member" as TeamRole : r.teamRole,
      }));
    setSending(true);
    const result = await onInvite(drafts);
    setSending(false);
    onResult(result.added, result.error);
    onClose();
  };

  const columnLabel = "text-small font-medium uppercase text-[var(--text-muted)]";

  return (
    <Modal open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <ModalContent size="lg" busy={sending}>
        <ModalHeader icon={UserPlus}>
          <ModalTitle>{t("userManagement.invitePeople", "Invite people")}</ModalTitle>
          <ModalDescription>
            {t("userManagement.inviteDescription", "Invite teammates by email. Set a temporary password they can change after first sign-in.")}
          </ModalDescription>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-[10px] pb-3">
          <div className={`hidden gap-[10px] px-[2px] sm:grid ${COLUMNS}`}>
            <span className={columnLabel}>{t("userManagement.email")}</span>
            <span className={columnLabel}>{t("userManagement.password")}</span>
            <span className={columnLabel}>{t("userManagement.orgRole", "Org role")}</span>
            <span className={columnLabel}>{t("userManagement.team")}</span>
            <span className={columnLabel}>{t("userManagement.teamRole")}</span>
            <span />
          </div>

          {rows.map((r) => {
            const emailInvalid = r.email.trim() !== "" && !EMAIL_RE.test(r.email.trim());
            const pwTouched = r.password.length > 0;
            const pwValid = isPasswordValid(r.password);
            const isAdmin = r.role === "admin";
            return (
              <div key={r.key} className={`grid grid-cols-1 gap-[10px] sm:items-start ${COLUMNS}`}>
                <Input
                  type="email"
                  value={r.email}
                  onChange={(e) => update(r.key, { email: e.target.value })}
                  placeholder={t("userManagement.emailPlaceholder")}
                  aria-label={t("userManagement.emailAddress")}
                  invalid={emailInvalid}
                  disabled={sending}
                />
                <div className="flex flex-col gap-[4px]">
                  <Input
                    type="password"
                    value={r.password}
                    onChange={(e) => update(r.key, { password: e.target.value })}
                    placeholder={t("userManagement.tempPasswordPlaceholder")}
                    aria-label={t("userManagement.temporaryPassword")}
                    invalid={pwTouched && !pwValid}
                    disabled={sending}
                  />
                  {pwTouched && !pwValid && (
                    <div className="flex flex-wrap gap-x-[8px] gap-y-[2px]">
                      {PW_RULES.map((rule) => {
                        const pass = rule.test(r.password);
                        return (
                          <span key={rule.labelKey} className={`inline-flex items-center gap-[3px] text-caption ${pass ? "text-[var(--accent-green)]" : "text-[var(--text-disabled)]"}`}>
                            {pass
                              ? <Check className="size-[10px]" strokeWidth={2.5} aria-hidden />
                              : <X className="size-[10px]" strokeWidth={2.5} aria-hidden />}
                            {t(rule.labelKey)}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
                <Select
                  value={r.role}
                  disabled={sending}
                  onValueChange={(value) => {
                    const role = value as Role;
                    if (role === "admin") {
                      update(r.key, { role, teamId: "", teamRole: "member" });
                    } else {
                      update(r.key, { role });
                    }
                  }}
                >
                  <SelectTrigger aria-label={t("userManagement.orgRole", "Org role")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ASSIGNABLE_ROLES.map((role) => (
                      <SelectItem key={role} value={role}>
                        {t(ROLE_LABEL_KEY[role])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={isAdmin || !r.teamId ? NO_TEAM : r.teamId}
                  onValueChange={(value) => update(r.key, { teamId: value === NO_TEAM ? "" : value })}
                  disabled={isAdmin || sending}
                >
                  <SelectTrigger aria-label={t("userManagement.team")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_TEAM}>{t("userManagement.noTeam", "No team")}</SelectItem>
                    {teams.map((team) => (
                      <SelectItem key={team.id} value={team.id}>
                        {team.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={isAdmin ? "member" : r.teamRole}
                  onValueChange={(value) => update(r.key, { teamRole: value as TeamRole })}
                  disabled={isAdmin || !r.teamId || sending}
                >
                  <SelectTrigger aria-label={t("userManagement.teamRole")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TEAM_ROLES.map((role) => (
                      <SelectItem key={role} value={role}>
                        {t(ROLE_LABEL_KEY[role])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <button
                  type="button"
                  aria-label={t("userManagement.removeRow")}
                  onClick={() => removeRow(r.key)}
                  disabled={rows.length === 1 || sending}
                  className="hidden size-[32px] items-center justify-center justify-self-center rounded-[8px] text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--accent-red)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:opacity-30 sm:flex"
                >
                  <Trash2 className="size-[15px]" strokeWidth={2} aria-hidden />
                </button>
              </div>
            );
          })}

          <div>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
              onClick={addRow}
              disabled={sending}
              className="-ml-[6px]"
            >
              {t("userManagement.addAnother", "Add another")}
            </Button>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Button
            variant="primary"
            leftIcon={<UserPlus className="size-4" strokeWidth={2} aria-hidden />}
            disabled={validCount === 0}
            isLoading={sending}
            onClick={() => void send()}
          >
            {validCount > 1 ? t("userManagement.addNUsers", "Add {{count}} users", { count: validCount }) : t("userManagement.addUser", "Add user")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
