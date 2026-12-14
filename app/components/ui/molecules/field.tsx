import {
  cloneElement,
  isValidElement,
  useId,
  type ComponentPropsWithRef,
  type ReactElement,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import { cn } from "~/utils/cn";
import { Input } from "../atoms/input";
import { Textarea } from "../atoms/textarea";

// The danger ink Callout uses: 4.5:1 on plain surfaces in both themes, where
// the raw --accent-red sits just under it on white.
const ERROR_INK = "text-[color:color-mix(in_srgb,var(--accent-red)_80%,var(--text-primary))]";

const LABEL_TONE = {
  // Forms and settings: the label leads.
  default: "text-[var(--text-primary)]",
  // Dense property panels (the workflow inspectors), where the value leads
  // and the label steps back.
  muted: "text-[var(--text-muted)]",
};

export type FieldLabelTone = keyof typeof LABEL_TONE;

export type FieldLabelProps = ComponentPropsWithRef<"label"> & {
  /** Shows a decorative asterisk; the control carries `aria-required`. */
  required?: boolean;
  /** Shows a muted "Optional" after the label. */
  optional?: boolean;
  tone?: FieldLabelTone;
};

/** The form label on its own, for a control that lays itself out. */
export function FieldLabel({ required, optional, tone = "default", className, children, ...props }: FieldLabelProps) {
  const { t } = useTranslation();
  return (
    <label {...props} className={cn("text-small font-medium", LABEL_TONE[tone], className)}>
      {children}
      {required ? (
        <span aria-hidden className={cn("ml-0.5", ERROR_INK)}>
          *
        </span>
      ) : null}
      {optional ? (
        // The space keeps the accessible name "Prefix Optional", not "PrefixOptional".
        <>
          {" "}
          <span className="ml-1 font-normal text-[var(--text-muted)]">{t("common.optional", "Optional")}</span>
        </>
      ) : null}
    </label>
  );
}

/** What Field hands its control: spread it onto the element that takes focus. */
export type FieldControlProps = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
};

type ControlElement = ReactElement<{ id?: string; "aria-describedby"?: string }>;

export type FieldProps = Omit<ComponentPropsWithRef<"div">, "children"> & {
  label: ReactNode;
  /** Help text, read after the label when the control takes focus. */
  description?: ReactNode;
  /** Set when the value is invalid: shown, announced on focus, and marks the control invalid. */
  error?: ReactNode;
  required?: boolean;
  optional?: boolean;
  /** `muted` for a dense property panel, where the value leads. */
  labelTone?: FieldLabelTone;
  /** `stacked`: label above the control. `inline`: label and help on the left, control on the right (a settings row). */
  layout?: "stacked" | "inline";
  /** The control's id. Defaults to the child's own `id`, else a generated one. */
  htmlFor?: string;
  /**
   * The control. A single element gets `id`, `aria-describedby`,
   * `aria-invalid` and `aria-required` merged in (and `invalid` too when it
   * is the house Input or Textarea). For a compound control such as
   * Select, pass a function and spread its argument onto the trigger.
   */
  children: ControlElement | ((control: FieldControlProps) => ReactNode);
};

/**
 * A labelled form control: label, optional help, the control, and an error.
 *
 * Checkbox and Switch take the same wiring as Input: the label names them and
 * clicking it toggles them, so inside Field they need no `ariaLabel` (one
 * would replace the label as their name).
 */
export function Field({
  label,
  description,
  error,
  required,
  optional,
  labelTone,
  layout = "stacked",
  htmlFor,
  className,
  children,
  ...props
}: FieldProps) {
  const generated = useId();
  const element = typeof children === "function" ? null : children;
  const id = htmlFor ?? element?.props.id ?? `${generated}-control`;
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const invalid = Boolean(error);

  const control: FieldControlProps = {
    id,
    "aria-describedby": [descriptionId, errorId].filter(Boolean).join(" ") || undefined,
    "aria-invalid": invalid || undefined,
    "aria-required": required || undefined,
  };

  let rendered: ReactNode;
  if (typeof children === "function") {
    rendered = children(control);
  } else if (isValidElement(children)) {
    const describedBy = [children.props["aria-describedby"], control["aria-describedby"]].filter(Boolean).join(" ");
    const houseField = children.type === Input || children.type === Textarea;
    rendered = cloneElement(children, {
      ...control,
      "aria-describedby": describedBy || undefined,
      ...(houseField && invalid ? { invalid: true } : null),
    } as Partial<typeof children.props>);
  }

  const labelEl = (
    <FieldLabel htmlFor={id} required={required} optional={optional} tone={labelTone}>
      {label}
    </FieldLabel>
  );
  const descriptionEl = description ? (
    <p id={descriptionId} className="text-small text-[var(--text-muted)]">
      {description}
    </p>
  ) : null;
  const errorEl = error ? (
    <p id={errorId} className={cn("text-small", ERROR_INK)}>
      {error}
    </p>
  ) : null;

  if (layout === "inline") {
    return (
      <div {...props} className={cn("flex items-center justify-between gap-4", className)}>
        <div className="flex min-w-0 flex-1 flex-col">
          {labelEl}
          {descriptionEl}
          {errorEl}
        </div>
        <div className="shrink-0">{rendered}</div>
      </div>
    );
  }

  return (
    <div {...props} className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex flex-col">
        {labelEl}
        {descriptionEl}
      </div>
      {rendered}
      {errorEl}
    </div>
  );
}
