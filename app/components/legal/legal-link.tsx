import type { MouseEvent, ReactNode } from "react";

import { AUTH_LINK_CLASS } from "~/components/auth/auth-primitives";

/**
 * A link to one of Echo's legal pages, in the orange link style of the
 * sign-in pages. It is deliberately inert: it renders as a button that does
 * nothing when clicked.
 */
export function LegalLink({
  children,
}: {
  /** The link text, such as Terms of Service. */
  children: ReactNode;
}) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <button
      type="button"
      className={`inline border-0 bg-transparent p-0 font-inherit ${AUTH_LINK_CLASS}`}
      onClick={handleClick}
    >
      {children}
    </button>
  );
}
