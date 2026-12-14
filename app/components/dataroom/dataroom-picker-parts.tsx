import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";

import { cn } from "~/utils/cn";

export function DataroomPickerBreadcrumb({
  path,
  nameOf,
  onClimb,
}: {
  path: string[];
  nameOf: (folderId: string) => string;
  onClimb: (depth: number, viaKeyboard: boolean) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <nav
      aria-label={t("chat.dataroom.location")}
      className="flex shrink-0 items-center gap-[2px] px-[4px] pb-[2px] text-small"
    >
      <button
        type="button"
        onClick={(e) => onClimb(path.length - 1, e.detail === 0)}
        aria-label={t("chat.dataroom.back")}
        className="flex size-[24px] shrink-0 items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <ChevronLeft className="size-[15px]" strokeWidth={2} aria-hidden />
      </button>
      <ol className="flex min-w-0 flex-1 items-center gap-[2px]">
        <Crumb onClick={(viaKeyboard) => onClimb(0, viaKeyboard)}>{t("nav.dataroom")}</Crumb>
        {path.map((id, depth) => {
          const last = depth === path.length - 1;
          const name = nameOf(id);
          return (
            <li key={id} className={cn("flex items-center gap-[2px]", last ? "min-w-0" : "min-w-0 shrink-[2]")}>
              <span aria-hidden className="text-[var(--text-disabled)]">
                /
              </span>
              {last ? (
                <span aria-current="location" className="truncate px-[4px] font-medium text-[var(--text-primary)]">
                  {name}
                </span>
              ) : (
                <Crumb bare onClick={(viaKeyboard) => onClimb(depth + 1, viaKeyboard)}>
                  {name}
                </Crumb>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Crumb({
  children,
  onClick,
  bare = false,
}: {
  children: ReactNode;
  onClick: (viaKeyboard: boolean) => void;
  bare?: boolean;
}) {
  const button = (
    <button
      type="button"
      onClick={(e) => onClick(e.detail === 0)}
      className="min-w-0 truncate rounded-[6px] px-[4px] py-[2px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
    >
      {children}
    </button>
  );
  return bare ? button : <li className="flex min-w-0 shrink-[3] items-center">{button}</li>;
}

export function DataroomPickerDivider() {
  return <div className="my-[4px] h-px bg-[var(--border-subtle)]" />;
}

export function DataroomPickerEmptyLine({ children }: { children: ReactNode }) {
  return <p className="px-[8px] py-[6px] text-small text-[var(--text-muted)]">{children}</p>;
}
