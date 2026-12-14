import type { LucideIcon } from "lucide-react";

import { AppSidebar, type AppSidebarUser } from "~/components/template/app-sidebar";
import { useAppSidebarCollapsed } from "~/hooks/use-app-sidebar-collapsed";
import { PageHeader } from "~/components/ui/molecules/page-header";
import { SIDEBAR_ICON_STROKE } from "~/lib/sidebar-constants";

/**
 * A placeholder page component: the app sidebar and page header, then a page's
 * name, a sentence on what the page is for, and a list of its sections. It
 * says plainly that the page is a mock rather than pretending to work.
 */
export function NavMockPage({
  user,
  icon: Icon,
  title,
  summary,
  sections,
}: {
  user: AppSidebarUser;
  icon: LucideIcon;
  title: string;
  /** One sentence on what the page is for. */
  summary: string;
  /** The page's sections, each with a name and a detail, in the order they appear. */
  sections: { name: string; detail: string }[];
}) {
  const [sidebarCollapsed, toggleSidebarCollapsed] = useAppSidebarCollapsed();

  return (
    <div className="chat-type relative flex h-screen min-h-0 gap-1 overflow-hidden rounded-[var(--radius-xl)] bg-[var(--bg-primary)] p-1">
      <AppSidebar
        sidebarCollapsed={sidebarCollapsed}
        onToggleCollapsed={toggleSidebarCollapsed}
        user={user}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1 self-stretch overflow-hidden rounded-[var(--radius-lg)]">
        <PageHeader
          leading={
            <div className="flex min-w-0 items-center gap-2.5">
              <Icon
                className="size-5 shrink-0 text-[var(--text-muted)]"
                strokeWidth={SIDEBAR_ICON_STROKE}
                aria-hidden
              />
              <h1 className="font-body shrink-0 text-[18px] font-medium leading-[22px] text-[var(--text-primary)]">
                {title}
              </h1>
            </div>
          }
          trailing={<span />}
        />

        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-[var(--bg-tertiary)]">
              <Icon className="size-5 text-[var(--text-disabled)]" strokeWidth={2} aria-hidden />
            </div>
            <p className="text-body font-medium text-[var(--text-primary)]">{title} is a mock</p>
            <p className="max-w-[420px] text-small leading-[1.5] text-[var(--text-secondary)]">
              {summary}
            </p>
          </div>

          <dl className="grid w-full max-w-[420px] gap-2 text-left">
            {sections.map((section) => (
              <div
                key={section.name}
                className="rounded-[var(--radius-md)] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-3 py-2.5"
              >
                <dt className="text-small font-medium text-[var(--text-primary)]">{section.name}</dt>
                <dd className="mt-0.5 text-small leading-[1.5] text-[var(--text-secondary)]">
                  {section.detail}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}
