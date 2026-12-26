import React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface Step {
  label: string;
  description?: string;
}

interface StepperProps {
  steps: Step[];
  currentStep: number; // 0-indexed
  activeSteps?: number[]; // opsional: daftar tahap yang memiliki item aktif (0-indexed)
  completeCurrentStep?: boolean;
  stepBadges?: Array<React.ReactNode | null | undefined>; // balon/indikator tepat di atas masing-masing tahap
  className?: string;
}

export function Stepper({
  steps,
  currentStep,
  activeSteps,
  completeCurrentStep = false,
  stepBadges,
  className,
}: StepperProps) {
  const hasAnyActiveList = Boolean(activeSteps && activeSteps.length > 0);
  const minActiveStep = hasAnyActiveList
    ? Math.min(...(activeSteps as number[]))
    : currentStep;
  const hasAnyBadges = Boolean(stepBadges?.some(Boolean));

  return (
    <div
      className={cn(
        "flex flex-col md:flex-row items-start md:items-end justify-between gap-4 md:gap-3 lg:gap-4 w-full px-5 sm:px-6 pb-5 sm:pb-6 border border-border bg-card rounded-2xl",
        hasAnyBadges ? "pt-6 md:pt-7" : "pt-5 sm:pt-6",
        className,
      )}
    >
      {steps.map((step, idx) => {
        const isActive = hasAnyActiveList
          ? !completeCurrentStep && (activeSteps as number[]).includes(idx)
          : idx === currentStep && !completeCurrentStep;
        const isCompleted = hasAnyActiveList
          ? completeCurrentStep
            ? idx <= currentStep
            : idx < minActiveStep
          : idx < currentStep || (completeCurrentStep && idx === currentStep);
        const badge = stepBadges?.[idx];
        const connectorCompleted = hasAnyActiveList
          ? completeCurrentStep || idx < minActiveStep
          : idx < currentStep;

        return (
          <div
            key={step.label}
            className={cn(
              "flex flex-col justify-end items-start gap-2.5 w-full relative min-w-0",
              idx < steps.length - 1 ? "md:flex-1" : "md:w-auto md:flex-none",
            )}
          >
            {/* Slot balon indikator tepat di atas lingkaran tahap */}
            {badge && (
              <div className="relative z-10 flex flex-col items-start gap-2 w-full md:w-auto">
                {badge}
              </div>
            )}

            {/* Baris lingkaran tahap + label + garis penghubung */}
            <div className="flex items-center gap-2.5 sm:gap-3 w-full relative min-h-8">
              {/* Step icon/number */}
              <div
                className={cn(
                  "w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 transition-all border relative z-10",
                  isCompleted && "bg-success border-success text-white",
                  isActive &&
                    "bg-primary border-primary text-white shadow-sm ring-4 ring-primary/20",
                  !isCompleted &&
                    !isActive &&
                    "bg-muted border-border text-muted-foreground",
                )}
              >
                {isCompleted ? <Check className="w-4 h-4" /> : idx + 1}
              </div>

              {/* Step Label */}
              <div className="text-xs shrink-0">
                <p
                  className={cn(
                    "font-bold text-foreground whitespace-nowrap",
                    !isCompleted && !isActive && "text-muted-foreground",
                  )}
                >
                  {step.label}
                </p>
                {step.description && (
                  <p className="text-[10px] text-muted-foreground font-semibold mt-0.5">
                    {step.description}
                  </p>
                )}
              </div>

              {/* Divider line for desktop — tetap sejajar vertikal dengan lingkaran tahap */}
              {idx < steps.length - 1 && (
                <div
                  className={cn(
                    "hidden xl:block flex-1 h-[1.5px] min-w-3 ml-1",
                    connectorCompleted ? "bg-success" : "bg-border",
                  )}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
