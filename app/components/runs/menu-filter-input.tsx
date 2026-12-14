import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { isImeComposing } from "~/lib/keyboard";

const MENU_NAV_KEYS = ["Escape", "ArrowDown", "ArrowUp", "Enter"];

export function MenuFilterInput({
  value,
  onChange,
  ref,
}: {
  value: string;
  onChange: (value: string) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  const { t } = useTranslation("common");
  const label = t("runs.launcherFilter", "Find a workflow");
  return (
    <div className="px-1 pb-1 pt-0.5">
      <input
        ref={ref}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (MENU_NAV_KEYS.includes(event.key) && !isImeComposing(event)) return;
          event.stopPropagation();
        }}
        aria-label={label}
        placeholder={label}
        className="h-8 w-full rounded-[8px] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-2.5 text-small text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      />
    </div>
  );
}
