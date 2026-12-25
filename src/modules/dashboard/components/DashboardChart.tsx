"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SafeChartContainer } from "@/components/ui/safe-chart-container";
import type { DashboardChartData } from "../dashboard.types";

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const formatJuta = (value: number) =>
  `Rp ${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value)} jt`;

export function DashboardChart({ chart }: { chart: DashboardChartData }) {
  const maxPaguJuta = chart.summary
    ? Math.max(1, Number((chart.summary.pagu / 1_000_000).toFixed(2)))
    : undefined;

  const common = (
    <>
      <CartesianGrid strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
      <YAxis
        allowDecimals={false}
        tick={{ fontSize: 11 }}
        width={52}
        domain={
          chart.type === "area" && maxPaguJuta ? [0, maxPaguJuta] : undefined
        }
      />
      <Tooltip
        formatter={(value) =>
          chart.summary ? formatJuta(Number(value ?? 0)) : String(value ?? 0)
        }
        contentStyle={{
          background: "var(--card)",
          border: "1px solid var(--border)",
          borderRadius: "12px",
          fontSize: "12px",
        }}
      />
      <Legend wrapperStyle={{ fontSize: "11px" }} />
    </>
  );

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div>
        <h2 className="text-base font-bold text-foreground">{chart.title}</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {chart.description}
        </p>
      </div>

      {/* Ringkasan Progress Serapan DIPA */}
      {chart.summary && (
        <div className="mt-4 mb-5 rounded-xl border border-border/80 bg-muted/25 p-3.5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Pagu DIPA
              </span>
              <p className="font-extrabold text-foreground text-sm">
                {formatRupiah(chart.summary.pagu)}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Realisasi ({chart.summary.percent.toFixed(1).replace(".", ",")}%)
              </span>
              <p className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                {formatRupiah(chart.summary.realisasi)}
              </p>
            </div>
            <div className="sm:text-right">
              <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Sisa Pagu
              </span>
              <p className="font-extrabold text-primary text-sm">
                {formatRupiah(chart.summary.sisa)}
              </p>
            </div>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-border/60">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
              style={{
                width: `${Math.min(
                  100,
                  chart.summary.realisasi > 0
                    ? Math.max(2, chart.summary.percent)
                    : 0,
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      <SafeChartContainer height={320} className="w-full">
        {(width, height) =>
          chart.type === "bar" ? (
            <BarChart width={width} height={height} data={chart.points}>
              {common}
              <Bar
                dataKey="primary"
                name={chart.primaryLabel}
                fill="var(--primary)"
                radius={[4, 4, 0, 0]}
              />
              {chart.secondaryLabel && (
                <Bar
                  dataKey="secondary"
                  name={chart.secondaryLabel}
                  fill="var(--accent)"
                  radius={[4, 4, 0, 0]}
                />
              )}
            </BarChart>
          ) : chart.type === "line" ? (
            <LineChart width={width} height={height} data={chart.points}>
              {common}
              <Line
                type="monotone"
                dataKey="primary"
                name={chart.primaryLabel}
                stroke="var(--primary)"
                strokeWidth={3}
                dot={{ r: 4, fill: "var(--primary)" }}
              />
            </LineChart>
          ) : (
            <AreaChart width={width} height={height} data={chart.points}>
              {common}
              <Area
                type="monotone"
                dataKey="primary"
                name={chart.primaryLabel}
                stroke="var(--primary)"
                fill="var(--primary)"
                fillOpacity={0.12}
              />
              {chart.secondaryLabel && (
                <Area
                  type="monotone"
                  dataKey="secondary"
                  name={chart.secondaryLabel}
                  stroke="var(--accent)"
                  fill="var(--accent)"
                  fillOpacity={0.18}
                />
              )}
            </AreaChart>
          )
        }
      </SafeChartContainer>
    </section>
  );
}
