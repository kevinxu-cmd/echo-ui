import { Check, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  getPasswordRequirements,
  passwordsMatch,
  passwordStrengthScore,
} from "~/lib/password";

const STRENGTH_COLORS = [
  "var(--accent-red)",
  "var(--accent-yellow)",
  "var(--accent-blue)",
  "var(--accent-green)",
];

/**
 * A four-segment strength meter for a new password, as on the sign-up page,
 * filled and colored by how strong the password is, from red to green. It
 * renders nothing until the person starts typing. `PasswordRequirementList`
 * and `PasswordMatchHint` complete the set.
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const strength = passwordStrengthScore(password);
  if (!password) return null;

  return (
    <div className="flex w-full gap-[4px]">
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="h-[4px] flex-1 rounded-full transition-colors duration-base ease-out"
          style={{
            backgroundColor:
              i < strength ? STRENGTH_COLORS[strength - 1] : "var(--bg-tertiary)",
          }}
        />
      ))}
    </div>
  );
}

/** The password requirements the current password does not meet yet, which disappear as each one is met. */
export function PasswordRequirementList({ password }: { password: string }) {
  const { t } = useTranslation();
  if (!password) return null;

  const unmet = getPasswordRequirements(password).filter((requirement) => !requirement.met);
  if (unmet.length === 0) return null;

  return (
    <ul className="flex flex-col gap-[4px]" aria-label="Password requirements">
      {unmet.map((requirement) => (
        <li
          key={requirement.id}
          className="flex items-center gap-[6px] font-body text-small font-medium leading-[1.25] tracking-body text-[var(--accent-red)] transition-colors duration-fast ease-out"
        >
          <X size={12} strokeWidth={2.5} aria-hidden className="shrink-0" />
          {t(requirement.labelKey)}
        </li>
      ))}
    </ul>
  );
}

/** A live hint under the confirmation field that says whether the two passwords match. */
export function PasswordMatchHint({
  password,
  confirm,
}: {
  /** The new password. */
  password: string;
  /** The retyped password. The hint stays hidden while it is empty. */
  confirm: string;
}) {
  const { t } = useTranslation();

  if (!confirm) return null;

  const match = passwordsMatch(password, confirm);

  return (
    <p
      className={`flex items-center gap-[6px] font-body text-small font-medium leading-[1.25] tracking-body transition-colors duration-fast ease-out ${
        match ? "text-[var(--accent-green)]" : "text-[var(--accent-red)]"
      }`}
      aria-live="polite"
    >
      {match ? (
        <>
          <Check size={12} strokeWidth={2.5} aria-hidden className="shrink-0" />
          {t("settings.security.passwordsMatch")}
        </>
      ) : (
        <>
          <X size={12} strokeWidth={2.5} aria-hidden className="shrink-0" />
          {t("settings.security.passwordsDoNotMatch")}
        </>
      )}
    </p>
  );
}
