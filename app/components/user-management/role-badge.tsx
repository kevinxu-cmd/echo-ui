import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Role } from "./types";
import { ROLE_LABEL_KEY } from "./helpers";

export const ROLE_STYLE: Record<Role, { bg: string; fg: string }> = {
  owner: { bg: "var(--accent-purple-tint)", fg: "var(--accent-purple)" },
  admin: { bg: "var(--accent-orange-tint)", fg: "var(--accent-orange)" },
  member: { bg: "var(--accent-blue-tint)", fg: "var(--accent-blue)" },
};

/**
 * A person's role, Owner, Admin, or Member, as a tinted badge with a dot in the
 * role's color. `withChevron` adds a chevron, for a badge that opens a menu to
 * change the role.
 */
export function RoleBadge({
  role,
  withChevron = false,
}: {
  role: Role;
  withChevron?: boolean;
}) {
  const { t } = useTranslation("common");
  const s = ROLE_STYLE[role];
  return (
    <span
      className="inline-flex items-center gap-[5px] rounded-md shadow-elevation-0 px-[8px] py-[4px] text-small font-medium leading-[16px]"
      style={{ background: s.bg, color: s.fg }}
    >
      <span
        className="size-[6px] rounded-full"
        style={{ background: s.fg }}
        aria-hidden
      />
      {t(ROLE_LABEL_KEY[role])}
      {withChevron && <ChevronDown className="size-[13px] opacity-70" strokeWidth={2.4} aria-hidden />}
    </span>
  );
}
