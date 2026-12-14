import type { ComponentPropsWithRef } from "react";

import { cn } from "~/utils/cn";

export type SpinnerProps = ComponentPropsWithRef<"svg"> & {
  /**
   * Announces the wait (`role="status"`) under this name. Leave it out when
   * the spinner sits inside something that already says so, such as a busy
   * Button, and it stays hidden from assistive tech.
   */
  label?: string;
};

/** Indeterminate loading indicator. Under reduced motion it pulses instead of spinning. */
export function Spinner({ className, label, ...props }: SpinnerProps) {
  return (
    <svg
      className={cn("size-3.5 animate-spin motion-reduce:animate-pulse", className)}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      {...(label ? { role: "status", "aria-label": label } : { "aria-hidden": true })}
      {...props}
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}
