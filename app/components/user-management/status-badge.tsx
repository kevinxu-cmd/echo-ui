import { useTranslation } from "react-i18next";
import type { MemberStatus } from "./types";
import { STATUS_LABEL_KEY } from "./helpers";

const STATUS_STYLE: Record<MemberStatus, { bg: string; fg: string }> = {
  active: { bg: "var(--accent-green-tint)", fg: "var(--accent-green)" },
  invited: { bg: "var(--accent-yellow-tint)", fg: "var(--accent-dark-yellow)" },
  deactivated: { bg: "var(--bg-tertiary)", fg: "var(--text-muted)" },
};

export function StatusBadge({ status }: { status: MemberStatus }) {
  const { t } = useTranslation("common");
  const s = STATUS_STYLE[status];
  return (
    <span
      className="inline-flex items-center gap-[5px] rounded-md shadow-elevation-0 px-[8px] py-[4px] text-[11px] font-medium leading-[15px]"
      style={{ background: s.bg, color: s.fg }}
    >
      <span className="size-[5px] rounded-full" style={{ background: s.fg }} aria-hidden />
      {t(STATUS_LABEL_KEY[status])}
    </span>
  );
}
