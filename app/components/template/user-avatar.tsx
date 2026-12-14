import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Avatar } from "~/components/ui/atoms/avatar";
import { cn } from "~/utils/cn";

export type UserAvatarIdentity = {
  firstName?: string;
  lastName?: string;
  email?: string;
};

export type UserAvatarSources = {
  avatarUrl?: string;
  avatarFallbackUrl?: string;
};

export function userInitials(user: UserAvatarIdentity): string {
  const first = user.firstName?.trim();
  const last = user.lastName?.trim();
  if (first && last) return `${first[0]!}${last[0]!}`.toUpperCase();
  if (first) return first[0]!.toUpperCase();
  if (last) return last[0]!.toUpperCase();
  if (user.email?.trim()) return user.email.trim()[0]!.toUpperCase();
  return "U";
}

export function avatarSrcWithVersion(
  avatarUrl: string | undefined,
  version = 0,
): string | undefined {
  if (!avatarUrl) return undefined;
  return `${avatarUrl}${avatarUrl.includes("?") ? "&" : "?"}v=${version}`;
}

/** Uploaded/stored avatar first, then SSO provider URL, then initials in ``UserAvatar``. */
export function resolveUserAvatarSources(
  user: UserAvatarSources,
  version = 0,
  previewUrl?: string | null,
): string[] {
  const sources: string[] = [];
  if (previewUrl) sources.push(previewUrl);
  const stored = avatarSrcWithVersion(user.avatarUrl, version);
  if (stored) sources.push(stored);
  if (user.avatarFallbackUrl) sources.push(user.avatarFallbackUrl);
  return sources;
}

// The `Avatar` atom's named sizes (sm/md/lg) don't line up with the two pixel
// sizes this component has always exposed, so each maps to the atom size with
// the closest geometry, with an explicit box/text override where they diverge.
const SIZE_CLASS = {
  32: { avatarSize: "md", override: undefined },
  56: { avatarSize: "lg", override: "size-[56px] text-[20px]" },
} as const;

const NO_FAILURES: ReadonlySet<string> = new Set();

/**
 * The signed-in person's avatar: their photo, or their initials on an orange
 * tint when there is none. It appears in the account menu at the foot of the
 * sidebar and, at 56 pixels, in the Profile section of Settings.
 *
 * Pass `sources` in the order to try them, which `resolveUserAvatarSources`
 * builds from the photo the person uploaded and the one from their sign-in
 * provider. A photo that fails to load gives way to the next, and when none
 * loads, the initials show.
 */
export function UserAvatar({
  user,
  sources,
  size = 32,
  className = "",
}: {
  /** The person's name and email address, which the initials come from. */
  user: UserAvatarIdentity;
  /** Photo URLs, in the order to try them. Without one that loads, the avatar shows the initials. */
  sources?: string[];
  /** The avatar's size in pixels: 32, the default, or 56. */
  size?: keyof typeof SIZE_CLASS;
  className?: string;
}) {
  const { t } = useTranslation("common");
  const initials = userInitials(user);
  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || t("common.user");
  const candidateSources = useMemo(
    () => (sources ?? []).filter((source): source is string => Boolean(source)),
    [sources],
  );
  const candidateSourcesKey = candidateSources.join("|");
  // Failures belong to the list they happened in, and a new list starts clean.
  // That is derived here rather than reset from an effect: a photo that fails
  // fast (a malformed upload preview) reports its error before effects run,
  // and a reset effect would then erase the failure while the broken image,
  // which never fires again, stayed on screen.
  const [failures, setFailures] = useState<{ key: string; sources: ReadonlySet<string> }>(() => ({
    key: candidateSourcesKey,
    sources: NO_FAILURES,
  }));
  const failedSources = failures.key === candidateSourcesKey ? failures.sources : NO_FAILURES;

  const activeSource = candidateSources.find((source) => !failedSources.has(source));

  const { avatarSize, override } = SIZE_CLASS[size];

  return (
    <Avatar
      src={activeSource ?? null}
      name={displayName}
      alt=""
      initials={initials}
      size={avatarSize}
      className={cn("bg-[var(--accent-orange-tint)] font-semibold text-[var(--accent-orange)]", override, className)}
      onImageError={() => {
        if (!activeSource) return;
        setFailures((current) => {
          const next = new Set(current.key === candidateSourcesKey ? current.sources : NO_FAILURES);
          next.add(activeSource);
          return { key: candidateSourcesKey, sources: next };
        });
      }}
    />
  );
}
