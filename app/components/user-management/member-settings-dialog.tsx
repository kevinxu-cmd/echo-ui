import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import type { Member } from "./types";
import { ASSIGNABLE_ROLES } from "./types";
import { fullName, initials, isPasswordValid, isProtected, PW_RULES, ROLE_LABEL_KEY } from "./helpers";
import type { UserManagementController } from "./use-user-management";
import { toast } from "~/components/ui/organisms/toaster";
import { RoleBadge } from "./role-badge";
import { StatusBadge } from "./status-badge";
import { Avatar } from "~/components/ui/atoms/avatar";
import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/molecules/select";
import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import { Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "~/components/ui/organisms/modal";

export type MemberSettingsDialogProps = {
  member: Member | null;
  ctrl: UserManagementController;
  onClose: () => void;
};

export function MemberSettingsDialog({ member, ctrl, onClose }: MemberSettingsDialogProps) {
  const { t } = useTranslation("common");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);
  // The last person shown stays rendered while the dialog animates out.
  const [shown, setShown] = useState(member);
  if (member && member !== shown) setShown(member);
  const locked = shown ? isProtected(shown) : false;
  const name = shown ? fullName(shown) : "";
  const passwordInvalid = newPassword.length > 0 && !isPasswordValid(newPassword);

  const handleClose = () => {
    setConfirmRemove(false);
    setNewPassword("");
    onClose();
  };

  return (
    <>
      <Modal open={member !== null} onOpenChange={(next) => { if (!next) handleClose(); }}>
        <ModalContent size="md">
          <ModalHeader icon={Lucide.UserCog}>
            <ModalTitle>{t("userManagement.memberSettingsTitle", "Member settings")}</ModalTitle>
          </ModalHeader>
          {shown && (
            <ModalBody className="flex flex-col gap-5">
              {/* identity */}
              <div className="flex items-center gap-[14px] rounded-[12px] border border-solid border-border-subtle bg-[var(--bg-secondary)] p-[14px]">
                <Avatar
                  name={name || shown.email}
                  initials={initials(shown)}
                  size="lg"
                  className={shown.status === "deactivated" ? "opacity-55" : undefined}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-semibold text-[var(--text-primary)]">{name}</p>
                  <p className="truncate text-small text-[var(--text-muted)]">{shown.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-[6px]">
                  <RoleBadge role={shown.role} />
                  <StatusBadge status={shown.status} />
                </div>
              </div>

              {/* role */}
              <Section
                label={t("userManagement.role", "Role")}
                hint={locked ? t("userManagement.ownerCantChange", "The owner role can't be changed here.") : t("userManagement.roleControls", "Controls what this person can manage.")}
              >
                {locked ? (
                  <div className="flex h-9 items-center"><RoleBadge role="owner" /></div>
                ) : (
                  <Select
                    value={shown.role}
                    onValueChange={async (value) => {
                      const role = value as Member["role"];
                      const err = await ctrl.setRole(shown.id, role);
                      if (err) toast.error(err);
                      else toast(t("userManagement.isNowRole", "{{name}} is now {{role}}", { name, role: t(ROLE_LABEL_KEY[role]) }));
                    }}
                  >
                    <SelectTrigger aria-label={t("userManagement.role", "Role")} className="w-[180px]">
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
                )}
              </Section>

              {/* teams */}
              <Section label={t("userManagement.teamsSection", "Teams")} hint={t("userManagement.assignTeamsHint", "Assign this person to one or more teams.")}>
                {ctrl.teams.length === 0 ? (
                  <p className="text-small text-[var(--text-muted)]">{t("userManagement.noTeamsCreate", "No teams yet. Create one in the Teams tab.")}</p>
                ) : (
                  <div className="flex flex-wrap gap-[8px]">
                    {ctrl.teams.map((team) => {
                      const inTeam = shown.teamIds.includes(team.id);
                      return (
                        <button
                          type="button"
                          key={team.id}
                          aria-pressed={inTeam}
                          onClick={async () => {
                            const err = inTeam
                              ? await ctrl.unassignFromTeam(shown.id, team.id)
                              : await ctrl.assignToTeam(shown.id, team.id);
                            if (err) toast.error(err);
                          }}
                          className={`inline-flex items-center gap-[7px] rounded-[9px] border border-solid px-[10px] py-[7px] text-small font-medium transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                            inTeam
                              ? "border-transparent bg-[var(--text-primary)] text-[var(--text-inverse)]"
                              : "border-border-default bg-[var(--bg-primary)] text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]"
                          }`}
                        >
                          {inTeam ? <Lucide.Check className="size-[14px]" strokeWidth={2.4} aria-hidden /> : <Lucide.Plus className="size-[14px]" strokeWidth={2} aria-hidden />}
                          {team.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </Section>

              {/* reset password */}
              {!locked && (
                <Section label={t("userManagement.resetPassword", "Reset password")} hint={t("userManagement.resetPasswordHint", "Set a new password for this person. They'll be signed out of all sessions.")}>
                  <div className="flex flex-col gap-[6px]">
                    <div className="flex items-start gap-[8px]">
                      <Input
                        type="password"
                        className="min-w-0 flex-1"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={t("userManagement.newPassword", "New password")}
                        aria-label={t("userManagement.newPassword", "New password")}
                        invalid={passwordInvalid}
                      />
                      <Button
                        variant="outline"
                        leftIcon={<Lucide.KeyRound className="size-4" strokeWidth={2} aria-hidden />}
                        disabled={!isPasswordValid(newPassword)}
                        isLoading={resetting}
                        onClick={async () => {
                          setResetting(true);
                          const err = await ctrl.resetPassword(shown.id, newPassword);
                          setResetting(false);
                          if (err) {
                            toast.error(err);
                          } else {
                            toast.success(t("userManagement.passwordResetFor", "Password reset for {{name}}", { name }));
                            setNewPassword("");
                          }
                        }}
                      >
                        {t("userManagement.reset", "Reset")}
                      </Button>
                    </div>
                    {passwordInvalid && (
                      <div className="flex flex-wrap gap-x-[8px] gap-y-[2px]">
                        {PW_RULES.map((rule) => {
                          const pass = rule.test(newPassword);
                          return (
                            <span key={rule.labelKey} className={`inline-flex items-center gap-[3px] text-caption ${pass ? "text-[var(--accent-green)]" : "text-[var(--text-disabled)]"}`}>
                              {pass
                                ? <Lucide.Check className="size-[10px]" strokeWidth={2.5} aria-hidden />
                                : <Lucide.X className="size-[10px]" strokeWidth={2.5} aria-hidden />}
                              {t(rule.labelKey)}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </Section>
              )}

              {/* api keys (admin only) */}
              {!locked && <MemberApiKeysSection memberId={shown.id} />}

              {/* status + danger */}
              {!locked && (
                <Section label={t("userManagement.access", "Access")} hint={t("userManagement.accessHint", "Deactivated people keep their data but lose access.")}>
                  <div className="flex flex-wrap items-center gap-[10px]">
                    {shown.status === "deactivated" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Lucide.UserCheck className="size-4" strokeWidth={2} aria-hidden />}
                        onClick={async () => {
                          const err = await ctrl.reactivate(shown.id);
                          if (err) toast.error(err);
                          else toast.success(t("userManagement.reactivated", "{{name}} reactivated", { name }));
                        }}
                      >
                        {t("userManagement.reactivate", "Reactivate")}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Lucide.UserMinus className="size-4" strokeWidth={2} aria-hidden />}
                        onClick={async () => {
                          const err = await ctrl.deactivate(shown.id);
                          if (err) toast.error(err);
                          else toast(t("userManagement.deactivated", "{{name}} deactivated", { name }));
                        }}
                      >
                        {t("userManagement.deactivate", "Deactivate")}
                      </Button>
                    )}
                    <Button
                      variant="destructive"
                      size="sm"
                      leftIcon={<Lucide.Trash2 className="size-4" strokeWidth={2} aria-hidden />}
                      onClick={() => setConfirmRemove(true)}
                    >
                      {t("userManagement.removeFromOrg", "Remove from organization")}
                    </Button>
                  </div>
                </Section>
              )}
            </ModalBody>
          )}
          <ModalFooter>
            <Button variant="primary" onClick={handleClose}>
              {t("userManagement.done", "Done")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <ConfirmDialog
        open={confirmRemove && member !== null}
        onOpenChange={setConfirmRemove}
        tone="destructive"
        icon={Lucide.UserMinus}
        size="sm"
        onConfirm={async () => {
          if (!shown) return;
          const err = await ctrl.removeMembers(shown.id);
          if (err) {
            toast.error(err);
            // Keeps the confirm open, with its own error line, for a retry.
            throw new Error(err);
          }
          toast.success(t("userManagement.removed", "{{name}} removed", { name }));
          handleClose();
        }}
        title={t("userManagement.removePerson", "Remove person")}
        description={t("userManagement.removePersonDesc", { name })}
        confirmLabel={t("userManagement.remove", "Remove")}
      />
    </>
  );
}

type MemberApiKey = {
  id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
};

function MemberApiKeysSection({
  memberId,
}: {
  memberId: string;
}) {
  const { t } = useTranslation("common");
  const [keys, setKeys] = useState<MemberApiKey[]>([]);
  const [loading, setLoading] = useState(true);

  const loadKeys = useCallback(async () => {
    try {
      const res = await fetch(`/api/api-keys/${memberId}`, { credentials: "same-origin" });
      const body = await res.json();
      if (body?.ok && body.data?.items) setKeys(body.data.items);
      else setKeys([]);
    } catch {
      setKeys([]);
    }
    setLoading(false);
  }, [memberId]);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  const handleRevoke = async (keyId: string) => {
    try {
      const res = await fetch("/api/api-keys", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyId }),
      });
      const body = await res.json();
      if (body?.ok) {
        toast.success(t("userManagement.apiKeyRevoked", "API key revoked"));
        await loadKeys();
        return;
      }
      toast.error(body?.error ?? t("userManagement.failedToRevokeApiKey", "Failed to revoke API key"));
    } catch {
      toast.error(t("userManagement.failedToRevokeApiKey", "Failed to revoke API key"));
    }
  };

  if (loading) {
    return (
      <Section label={t("userManagement.apiKeys", "API Keys")} hint={t("userManagement.manageApiKeysHint", "Manage this person's API keys.")}>
        <p className="text-small text-[var(--text-muted)]">{t("userManagement.loading", "Loading...")}</p>
      </Section>
    );
  }

  return (
    <Section label={t("userManagement.apiKeys", "API Keys")} hint={t("userManagement.revokeApiKeysHint", "Revoke API keys to immediately remove programmatic access.")}>
      {keys.length === 0 ? (
        <p className="text-small text-[var(--text-muted)]">{t("userManagement.noActiveApiKeys", "No active API keys.")}</p>
      ) : (
        <div className="flex flex-col gap-[6px]">
          {keys.map((k) => (
            <div
              key={k.id}
              className="flex items-center gap-[10px] rounded-[8px] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-[10px] py-[8px]"
            >
              <Lucide.KeyRound className="size-[14px] shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-small font-medium text-[var(--text-primary)]">{k.name}</p>
                <p className="font-mono text-[11px] leading-[14px] tracking-mono text-[var(--text-muted)]">{k.key_prefix}...</p>
              </div>
              <Button
                variant="destructive"
                size="sm"
                leftIcon={<Lucide.Trash2 className="size-4" strokeWidth={2} aria-hidden />}
                onClick={() => handleRevoke(k.id)}
              >
                {t("userManagement.revoke", "Revoke")}
              </Button>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

function Section({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-[8px]">
      <div>
        <p className="text-small font-semibold text-[var(--text-primary)]">
          {label}
        </p>
        {hint && <p className="text-small leading-[16px] text-[var(--text-muted)]">{hint}</p>}
      </div>
      {children}
    </section>
  );
}
