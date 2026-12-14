import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Check, Eye, EyeOff } from "lucide-react";

import { Input } from "~/components/ui/atoms/input";

/** Neutral (non-orange) keyboard focus ring, shared by every auth control. */
export const FOCUS_RING = "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

/** Field label — DM Sans bold (550 per spec), 14px, matching the Figma form labels. */
export const FIELD_LABEL_CLASS =
  "font-body text-body font-bold leading-[21px] text-[var(--text-primary)]";

const INPUT_TEXT_CLASS =
  "font-body text-body font-medium leading-[1.4] tracking-body text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]";

const INPUT_BOX_CLASS =
  "h-[44px] w-full rounded-[12px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-[13px] py-[5px] transition-colors duration-base ease-out hover:border-[var(--border-strong)]";

/**
 * Form controls for the sign-in and sign-up pages. `Field` is the labeled
 * wrapper: a bold label stacked above the control inside it.
 *
 * Put a `TextInput` or `PasswordInput` inside a `Field`, with the input's `id`
 * as the field's `htmlFor`. Consent rows use `CheckboxField`.
 */
export function Field({
  label,
  htmlFor,
  labelClassName = FIELD_LABEL_CLASS,
  children,
}: {
  label: ReactNode;
  /** The `id` of the control inside, so clicking the label focuses it. */
  htmlFor: string;
  /** Replaces the label's default text style. */
  labelClassName?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full flex-col gap-[4px]">
      <label htmlFor={htmlFor} className={labelClassName}>
        {label}
      </label>
      {children}
    </div>
  );
}

/** A single-line text input for the sign-in forms: the design system's `Input` at 44px tall, with a 12px radius. */
export function TextInput({
  className = "",
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "size">) {
  return (
    <Input
      {...rest}
      className={`h-[44px] rounded-[12px] px-[13px] py-[5px] font-body text-body font-medium leading-[1.4] tracking-body placeholder:text-[var(--text-secondary)] hover:border-[var(--border-strong)] focus:border-[var(--border-strong)] ${className}`}
    />
  );
}

/** A password field with an inline show and hide toggle. The toggle only changes what the field displays. */
export function PasswordInput({
  value,
  onChange,
  placeholder,
  name,
  id,
}: {
  value: string;
  /** Called with the new value, not the change event. */
  onChange: (next: string) => void;
  placeholder?: string;
  name?: string;
  id?: string;
}) {
  const { t } = useTranslation("common");
  const [show, setShow] = useState(false);
  return (
    <div
      className={`flex items-center gap-[8px] ${INPUT_BOX_CLASS} focus-within:border-[var(--border-strong)]`}
    >
      <input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`min-w-0 flex-1 bg-transparent outline-none ${INPUT_TEXT_CLASS}`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? t("auth.hidePassword") : t("auth.showPassword")}
        className={`flex shrink-0 items-center justify-center rounded-[4px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] ${FOCUS_RING}`}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

/** The sign-in forms' checkbox: a styled box over a real checkbox input, so
 *  its value is submitted with the form. The input itself is visually hidden
 *  but still focusable, and the box shows its focus ring. Pair it with a label,
 *  or use `CheckboxField`. */
export function Checkbox({
  checked,
  onChange,
  id,
  name,
}: {
  checked: boolean;
  /** Called with the new checked state, not the change event. */
  onChange: (next: boolean) => void;
  id?: string;
  name?: string;
}) {
  return (
    <label className="mt-[2px] inline-flex shrink-0 cursor-pointer">
      <input
        id={id}
        name={name}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={
          "flex size-[16px] items-center justify-center rounded-[4px] border border-solid transition-colors duration-fast ease-out peer-focus-visible:shadow-[var(--shadow-focus)] " +
          (checked
            ? "border-[var(--accent-blue)] bg-[var(--accent-blue)] shadow-[0_1px_1px_rgba(0,0,0,0.05)]"
            : "border-[var(--border-default)] bg-[var(--bg-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.05)]")
        }
      >
        {checked && (
          <Check size={12} strokeWidth={3} className="text-[var(--text-inverse)]" />
        )}
      </span>
    </label>
  );
}

/** A checkbox with its label beside it; clicking the label toggles the box.
 *  `name` defaults to `id`, so the value is always submitted with the form. */
export function CheckboxField({
  checked,
  onChange,
  id,
  name = id,
  labelClassName,
  children,
}: {
  checked: boolean;
  /** Called with the new checked state, not the change event. */
  onChange: (next: boolean) => void;
  id: string;
  /** The form field name. Defaults to `id`. */
  name?: string;
  /** Replaces the label's default size and color. */
  labelClassName?: string;
  /** The label text. */
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-[12px]">
      <Checkbox id={id} name={name} checked={checked} onChange={onChange} />
      <label
        htmlFor={id}
        className={`font-body font-medium ${
          labelClassName ?? "text-small text-[var(--text-primary)]"
        }`}
      >
        {children}
      </label>
    </div>
  );
}
