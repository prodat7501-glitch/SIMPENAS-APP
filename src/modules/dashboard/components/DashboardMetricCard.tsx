import {
  CheckSquare,
  Clock,
  FileSpreadsheet,
  FileText,
  Map,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  DashboardMetric,
  DashboardMetricKey,
} from "../dashboard.types";

const iconByKey: Record<DashboardMetricKey, typeof Users> = {
  pegawai: Users,
  perjalanan: FileText,
  anggaran: Wallet,
  pembayaran: Wallet,
  approval: ShieldCheck,
  aktif: Map,
  hari: Clock,
  status: CheckSquare,
  laporan: FileSpreadsheet,
  spj: ShieldCheck,
  spby: FileSpreadsheet,
};

const toneClass = {
  primary: "bg-primary/10 text-primary",
  accent: "bg-accent/10 text-accent",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
};

const progressClass = {
  primary: "bg-primary",
  accent: "bg-accent",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
};

export function DashboardMetricCard({ metric }: { metric: DashboardMetric }) {
  const Icon = iconByKey[metric.key];

  return (
    <article className="rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {metric.label}
        </span>
        <div className={cn("rounded-xl p-2 shrink-0", toneClass[metric.tone])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className="flex flex-wrap items-baseline gap-2">
        <p className="break-words text-2xl font-black tracking-tight text-foreground sm:text-3xl">
          {metric.value}
        </p>
        {metric.badge && (
          <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
            {metric.badge}
          </span>
        )}
      </div>
      {typeof metric.progressPercent === "number" && (
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-500",
              progressClass[metric.tone],
            )}
            style={{
              width: `${Math.min(100, Math.max(metric.progressPercent > 0 ? 2 : 0, metric.progressPercent))}%`,
            }}
          />
        </div>
      )}
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {metric.description}
      </p>
    </article>
  );
}
