import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useFetcher, useRevalidator, useRouteLoaderData } from "react-router";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

import type { loader as rootLoader } from "~/root";
import type { ActionResult, AuthOutput, CurrentUser } from "~/lib/auth.types";
import { applyFontPref, DEFAULT_FONT_PREF, defaultFontForLocale, type FontPref } from "~/utils/font";
import {
  DEFAULT_NOTIFICATION_PREFS,
  showsInApp,
  type NotificationKind,
  type NotificationPrefs,
} from "~/utils/notification-prefs";
import {
  applyResolvedTheme,
  DEFAULT_THEME_PREF,
  resolveTheme,
  SYSTEM_DARK_QUERY,
  type ThemePref,
} from "~/utils/theme";
import { DEFAULT_LOCALE, localeFromTimezone, type LocalePref } from "~/utils/locale";
import { cn } from "~/utils/cn";
import { Button } from "~/components/ui/atoms/button";
import { Switch } from "~/components/ui/atoms/switch";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import { Field } from "~/components/ui/molecules/field";
import { SearchInput } from "~/components/ui/molecules/search-input";
import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import { Modal, ModalCloseButton, ModalContent, ModalTitle } from "~/components/ui/organisms/modal";
import {
  estimateAiCost,
  INGESTION_MODES,
  IngestionModeCard,
  RECOMMENDED_INGESTION_MODE,
  useIngestionModeCopy,
  type IngestionMode,
} from "~/components/dataroom/ingestion-mode";
import { resolveUserAvatarSources, UserAvatar } from "~/components/template/user-avatar";
import { MembersSettingsPanel } from "~/components/user-management/members-settings-panel";
import { TeamsSettingsPanel } from "~/components/user-management/teams-settings-panel";
import { toast } from "~/components/ui/organisms/toaster";
import { useUserManagement, type UserManagementController } from "~/components/user-management/use-user-management";
import { RoleBadge } from "~/components/user-management/role-badge";
import {
  KIND_PRESENTATION,
  StatusDot,
} from "~/components/priority/priority-presentation";
import {
  profileAffiliation,
  profileHeaderTitle,
  type ProfileAffiliation,
} from "~/components/user-management/profile";
import { ApiKeysPanel } from "~/components/user-management/api-keys-panel";
import {
  getPasswordRequirements,
  isValidNewPassword,
  passwordsMatch,
} from "~/lib/password";
import { tr } from "~/lib/tr";

export type SettingsModalUser = {
  firstName?: string;
  lastName?: string;
  email?: string;
  avatarUrl?: string;
  avatarFallbackUrl?: string;
};

export type SettingsModalProps = {
  open: boolean;
  onClose: () => void;
  user: SettingsModalUser;
  avatarVersion?: number;
  onAvatarUpdated?: () => void;
};

type SectionKey =
  | "profile"
  | "appearance"
  | "security"
  | "api-keys"
  | "notifications"
  | "general"
  | "dataroom"
  | "members"
  | "teams"
  | "usage";
  // | "plans"
  // | "billing"
  // | "developers"

type NavItem = { key: SectionKey; label: string; icon: Lucide.LucideIcon };
type NavSection = { title: string; items: NavItem[] };

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Personal",
    items: [
      { key: "profile", label: "Profile", icon: Lucide.User },
      { key: "appearance", label: "Appearance", icon: Lucide.SunMoon },
      { key: "security", label: "Security", icon: Lucide.Shield },
      { key: "api-keys", label: "API Keys", icon: Lucide.KeyRound },
      { key: "notifications", label: "Notifications", icon: Lucide.Bell },
    ],
  },
  {
    title: "Workspace",
    items: [
      { key: "general", label: "General", icon: Lucide.SlidersHorizontal },
      { key: "members", label: "Members", icon: Lucide.Users },
      { key: "teams", label: "Teams", icon: Lucide.Boxes },
      { key: "dataroom", label: "Dataroom", icon: Lucide.FolderOpen },
      { key: "usage", label: "Usage", icon: Lucide.BarChart3 },
      // { key: "plans", label: "Plans", icon: Lucide.Layers },
      // { key: "billing", label: "Billing", icon: Lucide.CreditCard },
      // { key: "developers", label: "Developers", icon: Lucide.Code },
      // { key: "security", label: "Security", icon: Lucide.Shield },  // workspace-level security (future)
    ],
  },
];

const ALL_ITEMS = NAV_SECTIONS.flatMap((s) => s.items);

function titleFor(key: SectionKey, t: (key: string) => string): string {
  const i18nKey = NAV_I18N_KEYS[key];
  if (i18nKey) return t(i18nKey);
  return ALL_ITEMS.find((i) => i.key === key)?.label ?? t("settings.title");
}

type MembershipData = {
  org_id: string;
  org_name: string;
  tier: string;
  user_id: string;
  is_org_admin: boolean;
  document_ingestion_mode?: IngestionMode;
  document_ocr_model?: string;
  document_ocr_threshold?: number;
  teams: { team_id: string; name: string; is_team_admin: boolean; added_at: string }[];
};

export function SettingsModal({
  open,
  onClose,
  user,
  avatarVersion = 0,
  onAvatarUpdated,
}: SettingsModalProps) {
  const [active, setActive] = useState<SectionKey>("profile");
  const { t } = useTranslation();
  const um = useUserManagement();
  const revalidator = useRevalidator();
  const [membership, setMembership] = useState<MembershipData | null>(null);

  const loadMembership = useCallback(async () => {
    try {
      const res = await fetch("/api/entity/org", { credentials: "same-origin" });
      const body = await res.json();
      if (body?.ok && body.data) setMembership(body.data);
    } catch { /* ignore */ }
  }, []);

  const { load: loadUserManagement } = um;
  // On open only: the caller passes a fresh onClose on every render.
  useEffect(() => {
    if (!open) return;
    loadUserManagement();
    loadMembership();
  }, [open, loadUserManagement, loadMembership]);

  return (
    <Modal open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <ModalContent
        hideClose
        // The panel itself, not the first field: the sidebar search would open with its ring on.
        initialFocus="content"
        className="h-[85vh] max-h-[820px] min-h-[560px] w-[64.8vw] min-w-[1000px] max-w-[1296px] flex-row"
      >
        <SettingsSidebar active={active} onSelect={setActive} />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-primary)]">
          <header className="flex h-[48px] shrink-0 items-center justify-between gap-[16px] pl-[32px] pr-4">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="truncate text-paragraph font-semibold text-[var(--text-primary)]">
                {titleFor(active, t as (key: string) => string)}
              </h3>
            </div>
            <ModalCloseButton className="-mr-[6px] size-8 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]" />
          </header>
          <div className="min-h-0 flex-1 overflow-auto px-[32px] py-[24px]">
            <SettingsPanel
              section={active}
              user={user}
              avatarVersion={avatarVersion}
              onAvatarUpdated={onAvatarUpdated}
              userManagement={um}
              membership={membership}
              onMembershipChange={loadMembership}
              onNavigate={setActive}
              onTeamsChanged={() => {
                if (revalidator.state === "idle") revalidator.revalidate();
              }}
            />
          </div>
        </main>
      </ModalContent>
    </Modal>
  );
}

const NAV_I18N_KEYS: Record<string, string> = {
  Personal: "settings.personal",
  Workspace: "settings.workspace",
  profile: "settings.profile",
  appearance: "settings.appearance",
  security: "settings.security",
  "api-keys": "settings.apiKeys",
  notifications: "settings.notifications",
  general: "settings.general",
  dataroom: "settings.dataroom",
  members: "settings.members",
  teams: "settings.teams",
  usage: "settings.usage",
};

function SettingsSidebar({
  active,
  onSelect,
}: {
  active: SectionKey;
  onSelect: (k: SectionKey) => void;
}) {
  const { t } = useTranslation();

  return (
    <aside className="flex w-[214px] shrink-0 flex-col gap-[16px] border-r border-solid border-border-subtle bg-[var(--bg-secondary)] p-[10px]">
      <div className="flex h-[28px] items-center px-[8px]">
        <ModalTitle className="text-h7">{t("settings.title")}</ModalTitle>
      </div>

      <SearchInput aria-label={t("settings.search")} placeholder={t("settings.search")} />

      <nav className="flex min-h-0 flex-1 flex-col gap-[16px] overflow-auto">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="flex flex-col gap-[4px]">
            <p className="px-[8px] text-[11px] font-semibold uppercase text-[var(--text-muted)]">
              {t(NAV_I18N_KEYS[section.title] ?? section.title)}
            </p>
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelect(item.key)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex h-[32px] w-full items-center gap-[10px] rounded-[8px] px-[8px] text-left text-body transition-colors duration-base ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                    isActive
                      ? "bg-[var(--bg-tertiary)] font-medium text-[var(--text-primary)]"
                      : "text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  }`}                >
                  <Icon
                    className="size-[16px] shrink-0"
                    strokeWidth={item.key === "teams" ? 1.8 : 2}
                    aria-hidden
                  />
                  <span className="truncate">{t(NAV_I18N_KEYS[item.key] ?? item.label)}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

function buildAffiliation(
  membership: MembershipData | null,
  um: UserManagementController,
): ProfileAffiliation | null {
  if (!membership) return null;
  const currentMember = um.members.find((m) => m.id === membership.user_id);
  if (!currentMember) {
    return {
      workspaceName: membership.org_name,
      workspaceRole: membership.is_org_admin ? "admin" : "member",
      jobTitle: null,
      teams: membership.teams.map((t) => ({
        team: { id: t.team_id, name: t.name, createdAt: new Date(t.added_at).getTime() },
        role: t.is_team_admin ? ("admin" as const) : ("member" as const),
      })),
    };
  }
  return profileAffiliation(currentMember, um.teams, membership.org_name);
}

function SettingsPanel({
  section,
  user,
  avatarVersion,
  onAvatarUpdated,
  userManagement,
  membership,
  onMembershipChange,
  onNavigate,
  onTeamsChanged,
}: {
  section: SectionKey;
  user: SettingsModalUser;
  avatarVersion: number;
  onAvatarUpdated?: () => void;
  userManagement: UserManagementController;
  membership: MembershipData | null;
  onMembershipChange: () => void;
  onNavigate: (key: SectionKey) => void;
  onTeamsChanged?: () => void;
}) {
  if (section === "profile") {
    return (
      <ProfilePanel
        user={user}
        avatarVersion={avatarVersion}
        onAvatarUpdated={onAvatarUpdated}
        affiliation={buildAffiliation(membership, userManagement)}
        onManageTeams={() => onNavigate("teams")}
      />
    );
  }
  if (section === "appearance") return <AppearancePanel />;
  if (section === "security") return <SecurityPanel />;
  if (section === "api-keys") return <ApiKeysPanel />;
  if (section === "notifications") return <NotificationsPanel />;
  if (section === "general") {
    return (
      <GeneralPanel
        membership={membership}
        onMembershipChange={onMembershipChange}
      />
    );
  }
  if (section === "dataroom") {
    return <DataroomPanel membership={membership} onMembershipChange={onMembershipChange} />;
  }
  if (section === "members") return <MembersSettingsPanel ctrl={userManagement} />;
  if (section === "teams") {
    return (
      <TeamsSettingsPanel
        ctrl={userManagement}
        onTeamsChanged={onTeamsChanged}
      />
    );
  }
  if (section === "usage") return <UsagePanel membership={membership} />;
  return <PlaceholderPanel label={section} />;
}

function PlaceholderPanel({ label }: { label: string }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={<Lucide.Construction />}
      title={label}
      description={t("settings.placeholder.comingSoon")}
      className="h-full"
    />
  );
}

function ProfilePanel({
  user,
  avatarVersion,
  onAvatarUpdated,
  affiliation,
  onManageTeams,
}: {
  user: SettingsModalUser;
  avatarVersion: number;
  onAvatarUpdated?: () => void;
  affiliation: ProfileAffiliation | null;
  onManageTeams: () => void;
}) {
  const { t } = useTranslation();
  const profileFetcher = useFetcher<ActionResult<CurrentUser>>();
  const revalidator = useRevalidator();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [firstName, setFirstName] = useState(user.firstName ?? "");
  const [lastName, setLastName] = useState(user.lastName ?? "");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const displayName = [firstName, lastName].filter(Boolean).join(" ");
  const fullName = displayName || t("settings.profile.setYourName");
  // Job role rides next to the name in the header, and nowhere else. Skip it while
  // the name is still a placeholder so we never render "Set your name, Engineer".
  const headerTitle = displayName
    ? profileHeaderTitle(displayName, affiliation?.jobTitle ?? null)
    : fullName;
  const isSavingProfile = profileFetcher.state !== "idle";
  const profileError =
    profileFetcher.data && !profileFetcher.data.ok ? profileFetcher.data.error : null;

  const clearPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
  };

  useEffect(() => {
    setFirstName(user.firstName ?? "");
    setLastName(user.lastName ?? "");
  }, [user.firstName, user.lastName]);

  useEffect(() => {
    if (profileFetcher.data?.ok) {
      revalidator.revalidate();
    }
  }, [profileFetcher.data, revalidator]);

  useEffect(() => {
    if (user.avatarUrl && previewUrl) {
      clearPreview();
    }
  }, [user.avatarUrl, previewUrl]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const onPhotoSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    clearPreview();
    const objectUrl = URL.createObjectURL(file);
    previewUrlRef.current = objectUrl;
    setPreviewUrl(objectUrl);
    setUploadError(null);
    setUploadProgress(0);
    setIsUploading(true);

    const result = await uploadAvatar(file, setUploadProgress);
    setUploadProgress(null);
    setIsUploading(false);

    if (result.ok) {
      onAvatarUpdated?.();
      revalidator.revalidate();
      return;
    }

    clearPreview();
    setUploadError(result.error);
  };

  const saveProfile = () => {
    profileFetcher.submit(
      { firstName, lastName },
      { method: "patch", action: "/api/me", encType: "application/json" },
    );
  };

  const avatarSources = resolveUserAvatarSources(user, avatarVersion, previewUrl);

  return (
    <div className="flex flex-col gap-[24px]">
      <p className="text-small text-[var(--text-secondary)]">
        {t("settings.profile.description")}
      </p>

      <Card>
        <Row>
          <div className="flex min-w-0 flex-1 items-center gap-[16px]">
            <ProfileAvatar
              user={user}
              sources={avatarSources}
              isUploading={isUploading}
              uploadProgress={uploadProgress}
            />
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-body font-semibold text-[var(--text-primary)]"              >
                {headerTitle}
              </p>
              <p className="truncate text-small text-[var(--text-secondary)]">
                {user.email ?? "-"}
              </p>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            onChange={onPhotoSelected}
          />
          <SecondaryButton
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading
              ? uploadProgress != null
                ? t("settings.profile.uploadingPercent", { percent: uploadProgress })
                : t("settings.profile.uploading")
              : t("settings.profile.changePhoto")}
          </SecondaryButton>
        </Row>
        {isUploading && (
          <div className="border-t border-solid border-border-subtle px-[16px] pb-[14px] pt-[10px]">
            <div className="h-[4px] overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
              <div
                className={`h-full rounded-full bg-[var(--accent-orange)] transition-[width] duration-150 ease-out ${
                  uploadProgress == null ? "w-[40%] animate-pulse" : ""
                }`}
                style={uploadProgress != null ? { width: `${uploadProgress}%` } : undefined}
              />
            </div>
          </div>
        )}
      </Card>

      {uploadError && (
        <p className="font-body text-small font-medium text-[var(--accent-red)]">
          {uploadError}
        </p>
      )}

      {profileError && (
        <p className="font-body text-small font-medium text-[var(--accent-red)]">
          {profileError}
        </p>
      )}

      <SectionGroup title={t("settings.profile.info")}>
        <EditableProfileField
          label={t("settings.profile.firstName")}
          value={firstName}
          onChange={setFirstName}
          placeholder="Ada"
        />
        <EditableProfileField
          label={t("settings.profile.lastName")}
          value={lastName}
          onChange={setLastName}
          placeholder="Lovelace"
        />
        <Row>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="text-small font-medium text-[var(--text-primary)]">
              {t("settings.profile.displayName")}
            </p>
            <p className="text-small leading-[16px] text-[var(--text-muted)]">
              {t("settings.profile.displayNameHint")}
            </p>
          </div>
          <p className="shrink-0 text-small text-[var(--text-secondary)]">
            {fullName}
          </p>
        </Row>
        <Row>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="text-small font-medium text-[var(--text-primary)]">{t("settings.profile.email")}</p>
            <p className="text-small leading-[16px] text-[var(--text-muted)]">
              {t("settings.profile.emailHint")}
            </p>
          </div>
          <p className="shrink-0 text-small text-[var(--text-secondary)]">
            {user.email ?? "-"}
          </p>
        </Row>
        <Row>
          <div className="min-w-0 flex-1" />
          <SecondaryButton disabled={isSavingProfile} onClick={saveProfile}>
            {isSavingProfile ? t("common.saving") : t("settings.profile.saveProfile")}
          </SecondaryButton>
        </Row>
      </SectionGroup>

      <WorkspaceMembershipSection affiliation={affiliation} onManageTeams={onManageTeams} />

      <SectionGroup title={t("settings.profile.dangerZone")}>
        <Row>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="text-body font-medium text-[var(--text-primary)]">
              {t("settings.profile.deleteAccount")}
            </p>
            <p className="text-small leading-[16px] text-[var(--text-muted)]">
              {t("settings.profile.deleteAccountHint")}
            </p>
          </div>
          <a
            href="mailto:support@example.com"
            className="shrink-0 rounded-[8px] border border-solid border-border-default bg-[var(--bg-primary)] px-[12px] py-[6px] text-small font-medium text-[var(--text-primary)] transition-colors duration-base ease-out hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            {t("settings.profile.contactSupport")}
          </a>
        </Row>
      </SectionGroup>
    </div>
  );
}

const THEME_OPTIONS: { value: ThemePref; labelKey: string; descKey: string }[] = [
  { value: "light", labelKey: "settings.appearance.light", descKey: "settings.appearance.lightDesc" },
  { value: "dark", labelKey: "settings.appearance.dark", descKey: "settings.appearance.darkDesc" },
  { value: "system", labelKey: "settings.appearance.system", descKey: "settings.appearance.systemDesc" },
];

type FontOption = {
  value: FontPref;
  label: string;
  descriptionKey: string;
  stack: string;
};

const EN_FONT_OPTIONS: FontOption[] = [
  {
    value: "dm-sans",
    label: "DM Sans",
    descriptionKey: "settings.appearance.dmSansDesc",
    stack: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: "geist",
    label: "Geist",
    descriptionKey: "settings.appearance.geistDesc",
    stack: '"Geist", ui-sans-serif, system-ui, sans-serif',
  },
];

const CJK_FONT_OPTIONS: FontOption[] = [
  {
    value: "noto-sans-cjk",
    label: "Noto Sans",
    descriptionKey: "settings.appearance.notoSansDesc",
    stack: '"Noto Sans TC", system-ui, sans-serif',
  },
  {
    value: "lxgw-wenkai",
    label: "霞鶩文楷",
    descriptionKey: "settings.appearance.lxgwWenkaiDesc",
    stack: '"LXGW WenKai", "Noto Sans TC", system-ui, sans-serif',
  },
];

const LANGUAGE_OPTIONS: { value: LocalePref; labelKey: string; nativeLabel: string }[] = [
  { value: "en", labelKey: "settings.language.english", nativeLabel: "English" },
  { value: "zh-TW", labelKey: "settings.language.traditionalChinese", nativeLabel: "繁體中文" },
];

function languageLabel(value: LocalePref): string {
  return LANGUAGE_OPTIONS.find((o) => o.value === value)?.nativeLabel ?? value;
}

function AppearancePanel() {
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const savedPref = rootData?.themePref ?? DEFAULT_THEME_PREF;
  const savedFontPref = rootData?.fontPref ?? DEFAULT_FONT_PREF;
  const savedLocale = rootData?.locale ?? DEFAULT_LOCALE;
  const fetcher = useFetcher();
  const fontFetcher = useFetcher();
  const localeProfileFetcher = useFetcher();
  const { t, i18n } = useTranslation();
  const [pref, setPref] = useState<ThemePref>(savedPref);
  const [fontPref, setFontPref] = useState<FontPref>(savedFontPref);
  const [locale, setLocale] = useState<LocalePref>(savedLocale);
  const [pendingLocale, setPendingLocale] = useState<LocalePref | null>(null);
  // Separate from pendingLocale, which the confirm keeps showing while it animates out.
  const [localeConfirmOpen, setLocaleConfirmOpen] = useState(false);

  useEffect(() => {
    setPref(savedPref);
  }, [savedPref]);

  useEffect(() => {
    setFontPref(savedFontPref);
  }, [savedFontPref]);

  useEffect(() => {
    setLocale(savedLocale);
  }, [savedLocale]);

  const select = (next: ThemePref) => {
    if (next === pref) return;
    setPref(next);
    applyResolvedTheme(
      document.documentElement,
      resolveTheme(next, window.matchMedia(SYSTEM_DARK_QUERY).matches),
    );
    fetcher.submit(
      { theme: next },
      { method: "post", action: "/api/theme", encType: "application/json" },
    );
  };

  const selectFont = (next: FontPref) => {
    if (next === fontPref) return;
    setFontPref(next);
    applyFontPref(document.documentElement, next);
    fontFetcher.submit(
      { font: next },
      { method: "post", action: "/api/font", encType: "application/json" },
    );
  };

  const resetToTimezone = () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const detected = localeFromTimezone(tz);
    localStorage.removeItem("echo_locale_detected");
    requestLanguageChange(detected);
  };

  const requestLanguageChange = (next: LocalePref) => {
    if (next === locale) return;
    setPendingLocale(next);
    setLocaleConfirmOpen(true);
  };

  const confirmLanguageChange = async () => {
    if (!pendingLocale) return;
    const next = pendingLocale;
    await i18n.changeLanguage(next);
    setLocale(next);
    document.documentElement.lang = next;
    const newFont = defaultFontForLocale(next);
    setFontPref(newFont);
    applyFontPref(document.documentElement, newFont);
    fontFetcher.submit(
      { font: newFont },
      { method: "post", action: "/api/font", encType: "application/json" },
    );
    localeProfileFetcher.submit(
      { locale: next },
      { method: "patch", action: "/api/me", encType: "application/json" },
    );
  };

  return (
    <div className="flex flex-col gap-[24px]">
      <p className="text-small text-[var(--text-secondary)]">
        {t("settings.appearance.description")}
      </p>

      <SectionGroup title={t("settings.appearance.themeTitle")}>
        <fieldset className="grid grid-cols-3 gap-[12px] p-[16px]">
          <legend className="sr-only">{t("settings.appearance.themeTitle")}</legend>
          {THEME_OPTIONS.map((option) => (
            <ThemeOptionCard
              key={option.value}
              option={option}
              selected={pref === option.value}
              onSelect={select}
            />
          ))}
        </fieldset>
      </SectionGroup>

      <SectionGroup title={t("settings.language.sectionTitle")}>
        <fieldset className="grid grid-cols-3 gap-[12px] p-[16px]">
          <legend className="sr-only">{t("settings.language.sectionTitle")}</legend>
          {LANGUAGE_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer flex-col gap-[8px] rounded-[10px] border border-solid bg-[var(--bg-primary)] p-[12px] transition-[border-color,box-shadow] duration-base ease-out has-[:focus-visible]:shadow-[var(--shadow-focus)]",
                locale === option.value
                  ? "border-accent-orange ring-1 ring-accent-orange"
                  : "border-border-default hover:border-border-strong",
              )}
            >
              <input
                type="radio"
                name="display-language"
                value={option.value}
                checked={locale === option.value}
                onChange={() => requestLanguageChange(option.value)}
                className="sr-only"
              />
              <span className="text-h7 font-medium text-[var(--text-primary)]">
                {option.nativeLabel}
              </span>
              <span className="flex items-center justify-between gap-[8px]">
                <span className="text-small text-[var(--text-muted)]">
                  {t(option.labelKey)}
                </span>
                {locale === option.value ? (
                  <Lucide.CircleCheck
                    className="size-[16px] shrink-0 text-[var(--accent-orange)]"
                    strokeWidth={2}
                    aria-hidden
                  />
                ) : (
                  <Lucide.Circle
                    className="size-[16px] shrink-0 text-[var(--border-default)]"
                    strokeWidth={2}
                    aria-hidden
                  />
                )}
              </span>
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          onClick={resetToTimezone}
          className="px-[16px] pb-[12px] text-left text-small text-[var(--text-muted)] underline decoration-dotted underline-offset-2 hover:text-[var(--text-secondary)]"
        >
          {t("settings.language.resetToTimezone", { defaultValue: "Reset to browser timezone" })}
        </button>
      </SectionGroup>

      <SectionGroup title={t("settings.appearance.fontTitle")}>
        <fieldset className="grid grid-cols-2 gap-[12px] p-[16px]">
          <legend className="sr-only">{t("settings.appearance.fontTitle")}</legend>
          {(locale.startsWith("zh") ? CJK_FONT_OPTIONS : EN_FONT_OPTIONS).map((option) => (
            <FontOptionCard
              key={option.value}
              option={option}
              selected={fontPref === option.value}
              onSelect={selectFont}
            />
          ))}
        </fieldset>
      </SectionGroup>

      <ConfirmDialog
        open={localeConfirmOpen}
        onOpenChange={setLocaleConfirmOpen}
        title={t("settings.language.confirmTitle")}
        description={pendingLocale ? t("settings.language.confirmBody", { language: languageLabel(pendingLocale) }) : null}
        confirmLabel={t("settings.language.confirmAction")}
        onConfirm={confirmLanguageChange}
      />
    </div>
  );
}

function FontOptionCard({
  option,
  selected,
  onSelect,
}: {
  option: FontOption;
  selected: boolean;
  onSelect: (value: FontPref) => void;
}) {
  const { t } = useTranslation();
  return (
    <label
      className={cn(
        "flex cursor-pointer flex-col gap-[8px] rounded-[10px] border border-solid bg-[var(--bg-primary)] p-[8px] transition-[border-color,box-shadow] duration-base ease-out has-[:focus-visible]:shadow-[var(--shadow-focus)]",
        selected
          ? "border-accent-orange ring-1 ring-accent-orange"
          : "border-border-default hover:border-border-strong",
      )}
    >
      <input
        type="radio"
        name="interface-font"
        value={option.value}
        checked={selected}
        onChange={() => onSelect(option.value)}
        className="sr-only"
      />
      <FontPreview stack={option.stack} />
      <span className="flex items-center justify-between gap-[8px] px-[4px] pb-[2px]">
        <span className="flex min-w-0 flex-col">
          <span className="text-small font-medium text-[var(--text-primary)]">
            {option.label}
          </span>
          <span className="text-small leading-[16px] text-[var(--text-muted)]">
            {t(option.descriptionKey)}
          </span>
        </span>
        {selected ? (
          <Lucide.CircleCheck
            className="size-[16px] shrink-0 text-[var(--accent-orange)]"
            strokeWidth={2}
            aria-hidden
          />
        ) : (
          <Lucide.Circle
            className="size-[16px] shrink-0 text-[var(--border-default)]"
            strokeWidth={2}
            aria-hidden
          />
        )}
      </span>
    </label>
  );
}

/**
 * Live type specimen rendered in the candidate font itself — the "Ag" shows
 * the 550 semibold cut, the sample lines the 450 regular that body copy uses.
 * The 28px glyph size borrows --text-h6 (size only; heading tracking/weight
 * do not apply to a body-font specimen).
 */
function FontPreview({ stack }: { stack: string }) {
  return (
    <span
      className="flex h-[64px] w-full items-center justify-center gap-[12px] rounded-[6px] border border-solid border-border-subtle bg-[var(--bg-secondary)]"
      style={{ fontFamily: stack }}
      aria-hidden
    >
      <span className="text-[length:var(--text-h6)] leading-none font-semibold text-[var(--text-primary)]">
        Ag
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-small leading-[16px] text-[var(--text-secondary)]">
          The quick brown fox
        </span>
        <span className="text-small leading-[16px] text-[var(--text-muted)]">
          0123456789
        </span>
      </span>
    </span>
  );
}

function ThemeOptionCard({
  option,
  selected,
  onSelect,
}: {
  option: (typeof THEME_OPTIONS)[number];
  selected: boolean;
  onSelect: (value: ThemePref) => void;
}) {
  const { t } = useTranslation();
  return (
    <label
      className={cn(
        "flex cursor-pointer flex-col gap-[8px] rounded-[10px] border border-solid bg-[var(--bg-primary)] p-[8px] transition-[border-color,box-shadow] duration-base ease-out has-[:focus-visible]:shadow-[var(--shadow-focus)]",
        selected
          ? "border-accent-orange ring-1 ring-accent-orange"
          : "border-border-default hover:border-border-strong",
      )}
    >
      <input
        type="radio"
        name="interface-theme"
        value={option.value}
        checked={selected}
        onChange={() => onSelect(option.value)}
        className="sr-only"
      />
      <ThemePreview value={option.value} />
      <span className="flex items-center justify-between gap-[8px] px-[4px] pb-[2px]">
        <span className="flex min-w-0 flex-col">
          <span className="text-small font-medium text-[var(--text-primary)]">
            {t(option.labelKey)}
          </span>
          <span className="text-small leading-[16px] text-[var(--text-muted)]">
            {t(option.descKey)}
          </span>
        </span>
        {selected ? (
          <Lucide.CircleCheck
            className="size-[16px] shrink-0 text-[var(--accent-orange)]"
            strokeWidth={2}
            aria-hidden
          />
        ) : (
          <Lucide.Circle
            className="size-[16px] shrink-0 text-[var(--border-default)]"
            strokeWidth={2}
            aria-hidden
          />
        )}
      </span>
    </label>
  );
}

/**
 * Miniature app frames depicting each theme. These intentionally hardcode the
 * palette values they illustrate — a light preview must stay light while the
 * app is dark — so they are swatches, exempt from the no-hardcoded-hex rule.
 */
type PreviewPalette = { bg: string; sidebar: string; line: string; title: string };
const LIGHT_PREVIEW: PreviewPalette = {
  bg: "#ffffff",
  sidebar: "#f3f3ef",
  line: "#d8d9d9",
  title: "#0b0f1a",
};
const DARK_PREVIEW: PreviewPalette = {
  bg: "#111314",
  sidebar: "#202020",
  line: "#2d2d2d",
  title: "#fbfbfa",
};

function ThemePreview({ value }: { value: ThemePref }) {
  return (
    <span
      className="relative block overflow-hidden rounded-[6px] border border-solid border-border-subtle"
      aria-hidden
    >
      <ThemePreviewFrame palette={value === "dark" ? DARK_PREVIEW : LIGHT_PREVIEW} />
      {value === "system" && (
        <span className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
          <ThemePreviewFrame palette={DARK_PREVIEW} />
        </span>
      )}
    </span>
  );
}

function ThemePreviewFrame({ palette }: { palette: PreviewPalette }) {
  return (
    <span className="flex h-[64px] w-full" style={{ background: palette.bg }}>
      <span
        className="flex h-full w-[26%] shrink-0 flex-col gap-[3px] p-[5px]"
        style={{ background: palette.sidebar }}
      >
        <span className="h-[3px] w-full rounded-full" style={{ background: palette.line }} />
        <span className="h-[3px] w-[80%] rounded-full" style={{ background: palette.line }} />
        <span className="h-[3px] w-[90%] rounded-full" style={{ background: palette.line }} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[4px] p-[6px]">
        <span className="h-[4px] w-[55%] rounded-full" style={{ background: palette.title }} />
        <span className="h-[3px] w-[85%] rounded-full" style={{ background: palette.line }} />
        <span className="h-[3px] w-[70%] rounded-full" style={{ background: palette.line }} />
        <span
          className="mt-auto h-[8px] w-[28px] rounded-[3px]"
          style={{ background: "var(--accent-orange)" }}
        />
      </span>
    </span>
  );
}

/**
 * Read-only affiliation: the workspace and the user's role in it, then every team
 * they belong to with its own team-role badge. The only control is the link out to
 * Team settings — all management happens there.
 */
function WorkspaceMembershipSection({
  affiliation,
  onManageTeams,
}: {
  affiliation: ProfileAffiliation | null;
  onManageTeams: () => void;
}) {
  const { t } = useTranslation();
  return (
    <SectionGroup title={t("settings.profile.workspaceMembership")}>
      {affiliation ? (
        <>
          <Row>
            <div className="flex min-w-0 flex-1 items-center gap-[12px]">
              <RowIcon icon={Lucide.Building2} />
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="truncate text-small font-medium text-[var(--text-primary)]">
                  {affiliation.workspaceName}
                </p>
                <p className="text-small leading-[16px] text-[var(--text-muted)]">{t("settings.profile.workspace")}</p>
              </div>
            </div>
            <RoleBadge role={affiliation.workspaceRole} />
          </Row>

          {affiliation.teams.map(({ team, role }) => (
            <Row key={team.id}>
              <div className="flex min-w-0 flex-1 items-center gap-[12px]">
                <RowIcon icon={Lucide.Boxes} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="truncate text-small font-medium text-[var(--text-primary)]">
                    {team.name}
                  </p>
                </div>
              </div>
              <RoleBadge role={role} />
            </Row>
          ))}

          {affiliation.teams.length === 0 ? (
            <Row>
              <p className="text-small text-[var(--text-muted)]">
                {t("settings.profile.noTeams")}
              </p>
            </Row>
          ) : null}

          <button
            type="button"
            onClick={onManageTeams}
            className="flex w-full items-center justify-between gap-[16px] px-[16px] py-[12px] text-left transition-colors duration-base ease-out hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <span className="text-small text-[var(--text-muted)]">
              {t("settings.profile.teamSettingsHint")}
            </span>
            <span className="flex shrink-0 items-center gap-[4px] text-small font-medium text-[var(--text-primary)]">
              {t("settings.profile.manageTeamSettings")}
              <Lucide.ArrowUpRight className="size-[15px]" strokeWidth={2} aria-hidden />
            </span>
          </button>
        </>
      ) : (
        <Row>
          <p className="text-small text-[var(--text-muted)]">
            {t("settings.profile.membershipUnavailable")}
          </p>
        </Row>
      )}
    </SectionGroup>
  );
}

/** Small leading glyph for a membership row — matches the contained-icon treatment. */
function RowIcon({ icon: Icon }: { icon: Lucide.LucideIcon }) {
  return (
    <span className="flex size-[32px] shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-secondary)] text-[var(--text-secondary)] ring-1 ring-inset ring-[var(--bg-tertiary)]">
      <Icon className="size-[16px]" strokeWidth={1.8} aria-hidden />
    </span>
  );
}

function ProfileAvatar({
  user,
  sources,
  isUploading,
  uploadProgress,
}: {
  user: SettingsModalUser;
  sources: string[];
  isUploading: boolean;
  uploadProgress: number | null;
}) {
  const size = 56;
  const stroke = 3;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    uploadProgress != null
      ? circumference * (1 - uploadProgress / 100)
      : circumference * 0.65;

  return (
    <div className="relative size-[56px] shrink-0">
      <UserAvatar user={user} sources={sources} size={56} />
      {isUploading && (
        <>
          <div className="absolute inset-0 rounded-full bg-[rgba(11,15,26,0.45)]" aria-hidden />
          <svg
            className="absolute inset-0 -rotate-90"
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            aria-hidden
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.25)"
              strokeWidth={stroke}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="var(--accent-orange)"
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className={uploadProgress == null ? "origin-center animate-spin" : "transition-[stroke-dashoffset] duration-150 ease-out"}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold leading-none text-white">
            {uploadProgress != null ? `${uploadProgress}%` : "…"}
          </span>
        </>
      )}
    </div>
  );
}

function uploadAvatar(
  file: File,
  onProgress: (percent: number | null) => void,
): Promise<ActionResult<AuthOutput>> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/me/avatar");
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      onProgress(
        event.lengthComputable ? Math.round((event.loaded / event.total) * 100) : null,
      );
    };

    xhr.onload = () => {
      let body: ActionResult<AuthOutput> | null = null;
      try {
        body = JSON.parse(xhr.responseText) as ActionResult<AuthOutput>;
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.ok) {
        resolve(body);
        return;
      }
      resolve({ ok: false, error: body && !body.ok ? body.error : tr("settings.profile.uploadFailed") });
    };

    xhr.onerror = () => resolve({ ok: false, error: tr("settings.profile.uploadFailed") });

    const formData = new FormData();
    formData.set("file", file);
    xhr.send(formData);
  });
}

/**
 * Mirrors the Priority bell, one row per qualifying state. Every row is a
 * plain in-app toggle: it chooses whether that state reaches the list at all.
 *
 * Dots and labels come from `KIND_PRESENTATION`, the same source the sidebar
 * rows read, so this panel cannot drift from the surface it configures.
 */
export function NotificationsPanel() {
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const saved = rootData?.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFS;
  const fetcher = useFetcher();
  const [prefs, setPrefs] = useState<NotificationPrefs>(saved);

  useEffect(() => {
    setPrefs(saved);
  }, [saved]);

  const update = (next: NotificationPrefs) => {
    // Optimistic, like the theme and font pickers: the control answers now and
    // the cookie write plus root revalidation converge behind it.
    setPrefs(next);
    fetcher.submit(next, {
      method: "post",
      action: "/api/notification-prefs",
      encType: "application/json",
    });
  };

  return <NotificationsPanelView prefs={prefs} onChange={update} />;
}

/** The notification rows alone, driven by `prefs` and `onChange`, for a host that loads and saves the preferences itself. */
export function NotificationsPanelView({
  prefs,
  onChange,
}: {
  prefs: NotificationPrefs;
  onChange: (next: NotificationPrefs) => void;
}) {
  const { t } = useTranslation();
  const setChannel = (kind: NotificationKind, on: boolean) =>
    onChange({ ...prefs, channels: { ...prefs.channels, [kind]: on ? "in-app" : "off" } });

  return (
    <div className="flex flex-col gap-[24px]">
      <p className="text-small text-[var(--text-secondary)]">
        {t("settings.notifications.description")}
      </p>

      <Card>
        <ToggleRow
          title={t("settings.notifications.toastWorkflow")}
          description={t("settings.notifications.toastWorkflowDesc")}
          on={prefs.toastWorkflow}
          onChange={(on) => onChange({ ...prefs, toastWorkflow: on })}
        />
      </Card>

      <SectionGroup title={t("settings.notifications.workflowRuns")}>
        <ToggleRow
          leading={<StatusDot token={KIND_PRESENTATION.waiting.token} />}
          title={t(KIND_PRESENTATION.waiting.labelKey)}
          description={t("settings.notifications.waitingDesc")}
          on={showsInApp(prefs, "waiting")}
          onChange={(on) => setChannel("waiting", on)}
        />
        <ToggleRow
          leading={<StatusDot token={KIND_PRESENTATION.failed.token} />}
          title={t(KIND_PRESENTATION.failed.labelKey)}
          description={t("settings.notifications.failedDesc")}
          on={showsInApp(prefs, "failed")}
          onChange={(on) => setChannel("failed", on)}
        />
      </SectionGroup>

      <SectionGroup title={t("settings.notifications.chats")}>
        <ToggleRow
          leading={<StatusDot token={KIND_PRESENTATION.severeDrift.token} />}
          title={t(KIND_PRESENTATION.severeDrift.labelKey)}
          description={t("settings.notifications.severeDriftDesc")}
          on={showsInApp(prefs, "severeDrift")}
          onChange={(on) => setChannel("severeDrift", on)}
        />
        <ToggleRow
          leading={<StatusDot token={KIND_PRESENTATION.assistantRefusal.token} />}
          title={t(KIND_PRESENTATION.assistantRefusal.labelKey)}
          description={t("settings.notifications.assistantRefusalDesc")}
          on={showsInApp(prefs, "assistantRefusal")}
          onChange={(on) => setChannel("assistantRefusal", on)}
        />
      </SectionGroup>
    </div>
  );
}

function GeneralPanel({
  membership,
  onMembershipChange,
}: {
  membership: MembershipData | null;
  onMembershipChange: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(membership?.org_name ?? "");
  const [saving, setSaving] = useState(false);
  const isAdmin = membership?.is_org_admin ?? false;

  useEffect(() => {
    if (membership?.org_name) setName(membership.org_name);
  }, [membership?.org_name]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || !isAdmin) return;
    setSaving(true);
    try {
      const res = await fetch("/api/entity/org", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const body = await res.json();
      if (body?.ok) {
        toast.success(t("settings.general.workspaceRenamed"));
        onMembershipChange();
      } else {
        toast.error(body?.error ?? t("settings.general.renameFailed"));
      }
    } catch {
      toast.error(t("settings.general.renameFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-[24px]">
      <p className="text-small text-[var(--text-secondary)]">
        {t("settings.general.description")}
      </p>

      <SectionGroup title={t("settings.general.workspaceName")}>
        {isAdmin ? (
          <Field
            layout="inline"
            label={t("settings.general.name")}
            description={t("settings.general.nameHint")}
            className="px-[16px] py-[12px]"
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("settings.general.workspaceName")}
              className="h-[36px] w-[220px] shrink-0 rounded-[8px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-[10px] text-right text-small text-[var(--text-primary)] outline-none hover:border-[var(--border-strong)] focus:border-[var(--border-strong)] focus-visible:shadow-[var(--shadow-focus)]"
            />
          </Field>
        ) : (
          <Row>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-small font-medium text-[var(--text-primary)]">{t("settings.general.name")}</p>
              <p className="text-small leading-[16px] text-[var(--text-muted)]">
                {t("settings.general.nameHint")}
              </p>
            </div>
            <p className="shrink-0 text-small text-[var(--text-secondary)]">
              {membership?.org_name ?? "-"}
            </p>
          </Row>
        )}
        {isAdmin && (
          <Row>
            <div className="min-w-0 flex-1" />
            <SecondaryButton disabled={saving || !name.trim()} onClick={save}>
              {saving ? t("common.saving") : t("common.save")}
            </SecondaryButton>
          </Row>
        )}
      </SectionGroup>
    </div>
  );
}

function DataroomPanel({
  membership,
  onMembershipChange,
}: {
  membership: MembershipData | null;
  onMembershipChange: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-[24px]">
      <p className="text-small text-[var(--text-secondary)]">
        {t("settings.dataroom.description", "How documents added to datarooms are processed.")}
      </p>
      {membership ? (
        <DocumentIngestionSection membership={membership} onSaved={onMembershipChange} />
      ) : null}
    </div>
  );
}

function DocumentIngestionSection({
  membership,
  onSaved,
}: {
  membership: MembershipData;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const isAdmin = membership.is_org_admin;
  const saved = membership.document_ingestion_mode ?? RECOMMENDED_INGESTION_MODE;
  const [mode, setMode] = useState<IngestionMode>(saved);
  const [saving, setSaving] = useState(false);
  const [pendingMode, setPendingMode] = useState<IngestionMode | null>(null);
  // Separate from pendingMode, which the confirm keeps showing while it animates out.
  const [modeConfirmOpen, setModeConfirmOpen] = useState(false);
  const copy =useIngestionModeCopy({ threshold: membership.document_ocr_threshold });
  const reader = membership.document_ocr_model || t("settings.ingestionMode.aiModel", "an AI model");

  useEffect(() => {
    setMode(saved);
  }, [saved]);

  const requestModeChange = (next: IngestionMode) => {
    if (!isAdmin || saving || next === mode) return;
    setPendingMode(next);
    setModeConfirmOpen(true);
  };

  const confirmModeChange = async () => {
    if (!pendingMode) return;
    const next = pendingMode;
    const previous = mode;
    setMode(next);
    setSaving(true);
    try {
      const res = await fetch("/api/entity/org", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document_ingestion_mode: next }),
      });
      const body = await res.json();
      if (!body?.ok) throw new Error(body?.error);
      toast.success(
        t("settings.ingestionMode.saved", "Saved. New PDFs will be read with “{{mode}}”.", {
          mode: copy[next].title,
        }),
      );
      onSaved();
    } catch {
      setMode(previous);
      toast.error(t("settings.ingestionMode.saveFailed", "Couldn't save the reading mode. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionGroup title={t("settings.ingestionMode.sectionTitle", "Document ingestion")}>
      <fieldset className="flex flex-col gap-4 p-[16px]" aria-busy={saving}>
        <legend className="sr-only">
          {t("settings.ingestionMode.sectionTitle", "Document ingestion")}
        </legend>
        <p className="text-small text-[var(--text-secondary)]">
          {t("settings.ingestionMode.intro", "How text is read from scanned pages and images in PDFs.")}
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {INGESTION_MODES.map((option) => (
            <IngestionModeCard
              key={option}
              mode={option}
              name="document-ingestion-mode"
              copy={copy[option]}
              selected={mode === option}
              recommended={option === RECOMMENDED_INGESTION_MODE}
              disabled={!isAdmin || saving}
              onSelect={requestModeChange}
            />
          ))}
        </div>
        <div className="flex items-start gap-2 text-small leading-[18px] text-[var(--text-muted)]">
          <Lucide.Info className="mt-[2px] size-3.5 shrink-0" strokeWidth={2} aria-hidden />
          <div className="flex flex-col gap-0.5">
            <p>
              {t(
                "settings.ingestionMode.noteDigital",
                "Digital text in a PDF is always extracted directly and never sent to AI.",
              )}
            </p>
            <p>
              {t(
                "settings.ingestionMode.noteCost",
                "AI reads use {{reader}}, cost about {{cost}} per image and count toward the uploader's AI limit.",
                { reader, cost: estimateAiCost(1) },
              )}
            </p>
            <p>
              {t(
                "settings.ingestionMode.noteApplies",
                "Applies to new uploads. To improve a page of an existing PDF, open the PDF, choose “Extracted text” and use “Read this page with AI”.",
              )}
            </p>
          </div>
        </div>
        {!isAdmin ? (
          <p className="text-small text-[var(--text-muted)]">
            {t("settings.ingestionMode.adminOnly", "Only workspace admins can change this.")}
          </p>
        ) : null}
      </fieldset>

      <ConfirmDialog
        open={modeConfirmOpen}
        onOpenChange={setModeConfirmOpen}
        title={t("settings.ingestionMode.confirmTitle", "Change reading mode?")}
        description={
          pendingMode
            ? t(
                "settings.ingestionMode.confirmBody",
                "New PDFs will be read with “{{mode}}”. PDFs already uploaded keep their current text.",
                { mode: copy[pendingMode].title },
              )
            : null
        }
        confirmLabel={t("settings.ingestionMode.confirmAction", "Change mode")}
        onConfirm={confirmModeChange}
      />
    </SectionGroup>
  );
}

function SecurityPanel() {
  const { t } = useTranslation();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const requirements = getPasswordRequirements(newPassword);
  const valid = isValidNewPassword(newPassword) && passwordsMatch(newPassword, confirmPassword) && currentPassword.length > 0;

  const submit = async () => {
    if (!valid) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const body = await res.json();
      if (body?.ok) {
        toast.success(t("settings.security.passwordChanged"));
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setError(body?.error ?? t("settings.security.changeFailed"));
      }
    } catch {
      setError(t("settings.security.changeFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-[24px]">
      <p className="text-small text-[var(--text-secondary)]">
        {t("settings.security.description")}
      </p>

      <SectionGroup title={t("settings.security.changePassword")}>
        <PasswordRow
          label={t("settings.security.currentPassword")}
          value={currentPassword}
          onChange={setCurrentPassword}
          shown={showCurrent}
          onToggleShown={() => setShowCurrent((v) => !v)}
          autoComplete="current-password"
        />
        <PasswordRow
          label={t("settings.security.newPassword")}
          value={newPassword}
          onChange={(next) => { setNewPassword(next); setError(null); }}
          shown={showNew}
          onToggleShown={() => setShowNew((v) => !v)}
          autoComplete="new-password"
        />
        <PasswordRow
          label={t("settings.security.confirmNewPassword")}
          value={confirmPassword}
          onChange={setConfirmPassword}
          shown={showConfirm}
          onToggleShown={() => setShowConfirm((v) => !v)}
          autoComplete="new-password"
          error={
            confirmPassword.length > 0 && !passwordsMatch(newPassword, confirmPassword)
              ? t("settings.security.passwordsDoNotMatch")
              : undefined
          }
        />

        {newPassword.length > 0 && (
          <div className="px-[16px] py-[10px]">
            <ul className="flex flex-col gap-[4px]">
              {requirements.map((req) => (
                <li key={req.id} className="flex items-center gap-[6px]">
                  {req.met ? (
                    <Lucide.Check className="size-[12px] text-[var(--accent-green)]" strokeWidth={2.5} />
                  ) : (
                    <Lucide.X className="size-[12px] text-[var(--text-muted)]" strokeWidth={2.5} />
                  )}
                  <span className={`text-small leading-[16px] ${req.met ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]"}`}>
                    {t(req.labelKey)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <div className="px-[16px] py-[8px]">
            <p className="text-small font-medium text-[var(--accent-red)]">{error}</p>
          </div>
        )}

        <Row>
          <div className="min-w-0 flex-1" />
          <SecondaryButton disabled={saving || !valid} onClick={submit}>
            {saving ? t("settings.security.changing") : t("settings.security.changePassword")}
          </SecondaryButton>
        </Row>
      </SectionGroup>
    </div>
  );
}

function PasswordRow({
  label,
  value,
  onChange,
  shown,
  onToggleShown,
  autoComplete,
  error,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  shown: boolean;
  onToggleShown: () => void;
  autoComplete: string;
  error?: string;
}) {
  const { t } = useTranslation();
  return (
    <Field layout="inline" label={label} error={error} className="px-[16px] py-[12px]">
      {(control) => (
        <div className="relative w-[220px] shrink-0">
          <input
            {...control}
            type={shown ? "text" : "password"}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete={autoComplete}
            className="h-[36px] w-full rounded-[8px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-[10px] pr-[34px] text-right text-small text-[var(--text-primary)] outline-none focus:border-[var(--text-secondary)] focus-visible:shadow-[var(--shadow-focus)]"
          />
          <button
            type="button"
            tabIndex={-1}
            aria-label={shown ? t("auth.hidePassword") : t("auth.showPassword")}
            onClick={onToggleShown}
            className="absolute right-[8px] top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
          >
            {shown ? (
              <Lucide.EyeOff className="size-[14px]" strokeWidth={2} aria-hidden />
            ) : (
              <Lucide.Eye className="size-[14px]" strokeWidth={2} aria-hidden />
            )}
          </button>
        </div>
      )}
    </Field>
  );
}

type UsageData = {
  tier: string;
  member_count: number;
  member_limit: number;
  total_pages: number;
  page_limit: number;
  inference_limit_usd: number;
  per_user_inference: {
    user_id: string;
    input_tokens: number;
    completion_tokens: number;
    cost_usd: number;
  }[];
  crawl_count?: number;
  crawl_limit?: number;
};

const TIER_I18N_KEYS: Record<string, string> = { free: "settings.usage.tierFree", pro: "settings.usage.tierPro", max: "settings.usage.tierMax" };

function UsagePanel({ membership }: { membership: MembershipData | null }) {
  const { t } = useTranslation();
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/limits", { credentials: "same-origin" });
        const body = await res.json();
        if (!cancelled && body?.ok) setUsage(body.data);
      } catch { /* ignore */ }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <div className="flex h-[200px] items-center justify-center">
        <p className="text-small text-[var(--text-muted)]">{t("settings.usage.loading")}</p>
      </div>
    );
  }

  if (!usage) {
    return (
      <div className="flex h-[200px] items-center justify-center">
        <p className="text-small text-[var(--text-muted)]">{t("settings.usage.loadFailed")}</p>
      </div>
    );
  }

  const myUserId = membership?.user_id;
  const myInference = myUserId
    ? usage.per_user_inference.find((u) => u.user_id === myUserId)
    : null;
  const myCost = myInference?.cost_usd ?? 0;

  const tierKey = TIER_I18N_KEYS[usage.tier];
  const tierLabel = tierKey ? t(tierKey) : usage.tier;

  return (
    <div className="flex flex-col gap-[24px]">
      <div>
        <p className="text-small text-[var(--text-secondary)]">
          {t("settings.usage.planDescription", { tier: tierLabel }).split("<bold>").map((part, i) => {
            if (i === 0) return part;
            const [bold, rest] = part.split("</bold>");
            return <span key={i}><span className="font-semibold text-[var(--text-primary)]">{bold}</span>{rest}</span>;
          })}
        </p>
      </div>

      <SectionGroup title={t("settings.usage.orgUsage")}>
        <UsageMeter
          label={t("settings.usage.members")}
          icon={Lucide.Users}
          current={usage.member_count}
          limit={usage.member_limit}
          format="count"
        />
        <UsageMeter
          label={t("settings.usage.dataStorage")}
          icon={Lucide.FileText}
          current={usage.total_pages}
          limit={usage.page_limit}
          format="pages"
        />
      </SectionGroup>

      <SectionGroup title={t("settings.usage.yourUsage")}>
        <UsageMeter
          label={t("settings.usage.inference")}
          icon={Lucide.Zap}
          current={myCost}
          limit={usage.inference_limit_usd}
          format="currency"
        />
        {usage.crawl_limit != null && (
          <UsageMeter
            label={t("settings.usage.webCrawls")}
            icon={Lucide.Globe}
            current={usage.crawl_count ?? 0}
            limit={usage.crawl_limit}
            format="count"
          />
        )}
        <Row>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="text-small leading-[16px] text-[var(--text-muted)]">
              {usage.crawl_limit != null
                ? t("settings.usage.creditWithCrawls", { amount: usage.inference_limit_usd.toFixed(2), crawlLimit: usage.crawl_limit })
                : t("settings.usage.creditDescription", { amount: usage.inference_limit_usd.toFixed(2) })}
            </p>
          </div>
        </Row>
      </SectionGroup>

      <SectionGroup title={t("settings.usage.planLimits", { tier: tierLabel })}>
        <Row>
          <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
            <LimitRow icon={Lucide.Users} label={t("settings.usage.members")} value={t("settings.usage.usersPerOrg", { limit: usage.member_limit })} />
            <LimitRow icon={Lucide.FileText} label={t("settings.usage.dataStorage")} value={t("settings.usage.pagesPerOrg", { limit: usage.page_limit })} />
            <LimitRow icon={Lucide.Zap} label={t("settings.usage.inference")} value={t("settings.usage.perUser", { amount: usage.inference_limit_usd.toFixed(2) })} />
            {usage.crawl_limit != null && (
              <LimitRow icon={Lucide.Globe} label={t("settings.usage.webCrawls")} value={t("settings.usage.crawlsPerUser", { limit: usage.crawl_limit })} />
            )}
          </div>
        </Row>
      </SectionGroup>
    </div>
  );
}

function UsageMeter({
  label,
  icon: Icon,
  current,
  limit,
  format,
}: {
  label: string;
  icon: Lucide.LucideIcon;
  current: number;
  limit: number;
  format: "count" | "pages" | "currency";
}) {
  const pct = limit > 0 ? Math.min((current / limit) * 100, 100) : 0;
  const isHigh = pct >= 80;
  const isFull = pct >= 100;
  const barColor = isFull
    ? "bg-[var(--accent-red)]"
    : isHigh
      ? "bg-[var(--accent-yellow)]"
      : "bg-[var(--accent-orange)]";

  let currentStr: string;
  let limitStr: string;
  if (format === "currency") {
    currentStr = `$${current.toFixed(2)}`;
    limitStr = `$${limit.toFixed(2)}`;
  } else if (format === "pages") {
    currentStr = `${current}`;
    limitStr = `${limit}`;
  } else {
    currentStr = `${current}`;
    limitStr = `${limit}`;
  }

  return (
    <Row>
      <div className="flex min-w-0 flex-1 items-center gap-[12px]">
        <span className="flex size-[32px] shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-secondary)] text-[var(--text-secondary)] ring-1 ring-inset ring-[var(--bg-tertiary)]">
          <Icon className="size-[16px]" strokeWidth={1.8} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-[8px]">
            <p className="text-small font-medium text-[var(--text-primary)]">{label}</p>
            <p className="shrink-0 text-small leading-[16px] text-[var(--text-muted)]">
              {currentStr} / {limitStr}
            </p>
          </div>
          <div className="mt-[6px] h-[6px] overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
            <div
              className={`h-full rounded-full ${barColor} transition-[width] duration-300 ease-out`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>
    </Row>
  );
}

function LimitRow({ icon: Icon, label, value }: { icon: Lucide.LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center gap-[10px]">
      <Icon className="size-[14px] shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
      <span className="text-small text-[var(--text-primary)]">
        <span className="font-medium">{label}:</span>{" "}
        <span className="text-[var(--text-secondary)]">{value}</span>
      </span>
    </div>
  );
}

function SectionGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-[10px]">
      <h4
        className="text-body font-semibold text-[var(--text-primary)]"      >
        {title}
      </h4>
      <Card>{children}</Card>
    </section>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[12px] border border-solid border-border-subtle bg-[var(--bg-primary)] shadow-elevation-0 [&>*:not(:last-child)]:border-b [&>*:not(:last-child)]:border-solid [&>*:not(:last-child)]:border-border-subtle">
      {children}
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-[16px] px-[16px] py-[12px]">
      {children}
    </div>
  );
}

function EditableProfileField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}) {
  return (
    <Field layout="inline" label={label} className="px-[16px] py-[12px]">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-[36px] w-[180px] shrink-0 rounded-[8px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-[10px] text-right text-small text-[var(--text-primary)] outline-none hover:border-[var(--border-strong)] focus:border-[var(--border-strong)] focus-visible:shadow-[var(--shadow-focus)]"
      />
    </Field>
  );
}

function SecondaryButton({
  children,
  onClick,
  disabled = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      className="h-auto shrink-0 rounded-[8px] px-[12px] py-[6px] text-small disabled:opacity-50"
    >
      {children}
    </Button>
  );
}

type RowLabelProps = {
  title: string;
  description?: string;
  /** Rendered against the title's first line. Decorative only: callers keep the
   *  meaning in `title`, so nothing here is the sole carrier of a fact. */
  leading?: ReactNode;
};

/** The label half of a settings row, shared so a toggle row and a channel row
 *  cannot drift apart on spacing or type. */
function RowLabel({ title, description, leading }: RowLabelProps) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <p className="flex items-center gap-[8px] text-body font-medium text-[var(--text-primary)]">
        {leading}
        {title}
      </p>
      {description && (
        <p className="text-small leading-[16px] text-[var(--text-muted)]">{description}</p>
      )}
    </div>
  );
}

/** Controlled: the value belongs to the stored preferences, not to the row. */
function ToggleRow({
  on,
  onChange,
  ...label
}: RowLabelProps & { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Row>
      <RowLabel {...label} />
      <Switch on={on} onChange={onChange} ariaLabel={label.title} />
    </Row>
  );
}

