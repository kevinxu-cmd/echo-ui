import type { ReactNode } from "react";

import { CellRain } from "./cell-rain";
import { EchoLogo } from "./echo-logo";

/**
 * Split auth surface shared by /login, /signup and /signup/complete: the brand
 * header top-left and the screen's form centred in the left half, the Cell
 * rain panel inset on the right in the theme's secondary background.
 *
 * The left half scrolls on its own (signup's form is far taller than login's)
 * while the panel stays pinned at full height. Below `lg` the panel is hidden
 * with CSS, not a `matchMedia` branch, so the server and client render alike.
 */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <main className="onboarding-type grid min-h-screen w-full bg-[var(--bg-primary)] lg:h-screen lg:grid-cols-2">
      {/* `font-variation-settings` is inherited, so setting the optical size
          once here applies "opsz" 14 to every text descendant. */}
      <div
        className="flex min-w-0 flex-col gap-10 px-6 py-10 lg:grid lg:grid-rows-[1fr_auto_1fr] lg:overflow-y-auto lg:px-14"
        style={{ fontVariationSettings: '"opsz" 14' }}
      >
        {/* On desktop the header sits in the first of three rows and the form
            in the middle one, so the form centres on the page rather than on
            the space under the logo. A taller form collapses the 1fr rows to
            their content and the column scrolls. */}
        <header className="flex flex-col items-start gap-[4px] self-start">
          <EchoLogo />
          <p className="font-body text-small font-medium leading-[18px] tracking-body text-[var(--text-primary)]">
            Reliable AI behavior. Transparent by Design.
          </p>
        </header>
        <div className="mx-auto flex w-full max-w-[400px] flex-col items-start gap-[16px]">
          {children}
        </div>
      </div>
      {/* The canvas paints this box's background, so there is no seam before its first frame. */}
      <div
        aria-hidden
        className="relative m-4 ml-0 hidden min-w-0 overflow-hidden rounded-[20px] bg-[var(--bg-secondary)] lg:block"
      >
        <CellRain className="absolute inset-0" />
      </div>
    </main>
  );
}
