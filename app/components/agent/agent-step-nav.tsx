import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/atoms/button";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type StepId = "info" | "prompt" | "alignment" | "mcp" | "evals";

export type StepDef = {
  id: StepId;
  label: string;
  center: ReactNode;
  rightPanel: ReactNode;
  composer?: ReactNode;
  /** Shown as a muted “· publish” hint — required to publish, not to save. */
  publishRequired?: boolean;
};

export interface AgentStepNavProps {
  steps: StepDef[];
  activeStep: StepId;
  onStepChange: (id: StepId) => void;
}

export function AgentStepNav({ steps, activeStep, onStepChange }: AgentStepNavProps) {
  const { t } = useTranslation("common");
  return (
    <nav
      aria-label={t("agent.builderStepsNav", "Agent builder steps")}
      className="flex w-full items-stretch gap-1.5"
    >
      {steps.map((step, index) => {
        const isActive = step.id === activeStep;
        const stepNumber = index + 1;

        return (
          <Tooltip key={step.id} label={step.label}>
            <Button
              variant={isActive ? "primary" : "outline"}
              size="md"
              onClick={() => onStepChange(step.id)}
              aria-current={isActive ? "step" : undefined}
              aria-label={`Step ${stepNumber}: ${step.label}`}
              className={[
                "group relative h-auto min-w-0 flex-1 cursor-pointer justify-start gap-1.5 rounded-full border border-solid p-1.5",
                // Fast color-only transition + subtle press feedback; no movement (clicked often).
                "transition-[background-color,border-color,color] duration-fast ease-standard active:scale-[0.98]",
                isActive
                  ? "border-[var(--text-primary)] hover:bg-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]",
              ].join(" ")}
            >
              {/* Numbered circle badge — a quiet grey chip when inactive, inverse-tinted when filled. */}
              <span
                className={[
                  "flex size-[18px] shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums leading-none",
                  isActive
                    ? "bg-[var(--text-inverse)]/20 text-[var(--text-inverse)]"
                    : "bg-[var(--bg-tertiary)] text-[var(--text-secondary)] group-hover:bg-[var(--bg-primary)]",
                ].join(" ")}
                aria-hidden
              >
                {stepNumber}
              </span>

              <span
                className="min-w-0 truncate text-small font-semibold leading-none"
              >
                {step.label}
                {step.publishRequired ? (
                  <span
                    className={`ml-1 text-caption font-medium ${
                      isActive ? "text-[var(--text-inverse)]/75" : "text-[var(--text-muted)]"
                    }`}
                  >
                    · {t("common.publish")}
                  </span>
                ) : null}
              </span>
            </Button>
          </Tooltip>
        );
      })}
    </nav>
  );
}
