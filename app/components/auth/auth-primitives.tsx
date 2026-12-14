import type { ReactNode } from "react";
import { Link } from "react-router";

import { Button } from "~/components/ui/atoms/button";
import { FOCUS_RING } from "./auth-controls";

/** Orange link/CTA text style for footer + inline links. */
export const AUTH_LINK_CLASS =
  "text-[var(--accent-orange)] transition-opacity duration-fast ease-out hover:opacity-80 focus:outline-none focus-visible:underline";

/**
 * Dark SSO provider button. With a `label` it renders full-width with text
 * (login screen); without one it renders as an icon-only flex cell for the
 * signup row (give it `ariaLabel`).
 */
export function SsoButton({
  icon,
  label,
  ariaLabel,
  onClick,
  disabled = false,
  type = "button",
}: {
  icon: ReactNode;
  label?: string;
  ariaLabel?: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const base = `rounded-[12px] disabled:opacity-50 ${FOCUS_RING}`;
  if (label) {
    return (
      <Button
        type={type}
        onClick={onClick}
        disabled={disabled}
        className={`${base} h-auto w-full gap-[10px] p-[10px] font-body text-paragraph font-normal leading-[1.5] tracking-body`}
      >
        {icon}
        {label}
      </Button>
    );
  }
  return (
    <Button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`${base} h-[44px] flex-1 px-0`}
    >
      {icon}
    </Button>
  );
}

/**
 * The sign-in pages' primary orange button. The caller supplies the font-weight
 * class, because the pages differ: Continue is regular, Create account medium.
 */
export function PrimaryButton({
  children,
  disabled = false,
  weightClass = "font-medium",
  className = "",
  type = "button",
}: {
  children: ReactNode;
  disabled?: boolean;
  weightClass?: string;
  className?: string;
  type?: "button" | "submit";
}) {
  return (
    <Button
      type={type}
      disabled={disabled}
      className={
        `h-[44px] w-full rounded-[12px] bg-[var(--accent-orange)] px-[16px] font-body text-paragraph leading-[24px] text-[var(--text-inverse)] transition-opacity duration-base ease-out hover:bg-[var(--accent-orange)] disabled:cursor-not-allowed disabled:opacity-50 ${weightClass} ${FOCUS_RING} ${className} ` +
        (disabled ? "" : "hover:opacity-90")
      }
    >
      {children}
    </Button>
  );
}

/** A labeled divider, such as "or": a hairline rule on each side of a centered label. */
export function Divider({
  label,
  labelClassName = "font-body text-body font-normal leading-[21px] text-[var(--text-secondary)]",
}: {
  label: string;
  labelClassName?: string;
}) {
  return (
    <div className="flex w-full items-center gap-[16px]">
      <span className="h-px flex-1 bg-[var(--border-subtle)]" />
      <span className={labelClassName}>{label}</span>
      <span className="h-px flex-1 bg-[var(--border-subtle)]" />
    </div>
  );
}

/** The footer prompt that links between the sign-in and sign-up pages, such as "Already have an account? Login →". */
export function AuthSwitchPrompt({
  text,
  linkText,
  to,
}: {
  text: string;
  linkText: string;
  to: string;
}) {
  return (
    <p className="flex gap-[4px] text-[var(--text-primary)]">
      {text}
      <Link to={to} className={AUTH_LINK_CLASS}>
        {linkText}
      </Link>
    </p>
  );
}
